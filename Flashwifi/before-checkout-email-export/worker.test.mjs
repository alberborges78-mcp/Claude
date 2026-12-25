import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import test, { mock, afterEach } from 'node:test';
afterEach(() => mock.restoreAll());

const relayUrl = 'https://webhook-flashwifi-hml.sevenservicos-ap.com.br/api/bb-pix';



const source = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const orderId = '123e4567-e89b-42d3-a456-426614174000';
const providerId = 'ORD01M28P44G5FG8RJPM579EH56FV';
const now = '2026-11-09 13:00:00';

function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./schema-preview.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('./plan-admin.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('./checkout-windows.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL("./payment-reconciliation.sql", import.meta.url), "utf8"));
  db.exec(`INSERT INTO orders (id, plan_id, amount_cents, duration_seconds, client_id) VALUES ('${orderId}', '1h', 500, 3600, 'AA:BB:CC:DD:EE:FF');
  INSERT INTO payments (order_id, amount_cents, provider_payment_id) VALUES ('${orderId}', 500, '${providerId}');`);
  const DB = {
    prepare(sql) {
      return { bind(...args) {
        const query = db.prepare(sql);
        return {
          first: async () => query.get(...args),
          run: async () => query.run(...args),
          all: async () => ({ results: query.all(...args) })
        };
      } };
    },
    async batch(queries) {
      db.exec('BEGIN');
      try {
        const results = [];
        for (const query of queries) results.push(await query.run());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return { db, env: { DB, MP_ACCESS_TOKEN: 'test-only', MP_WEBHOOK_SECRET: 'test-only', PAYMENT_PORTAL_ORIGIN: 'https://portal.invalid', FLASH_DEVICE_TOKEN: 'device-test' } };
}

function webhook() {
  const ts = String(Date.now());
  const requestId = 'test-webhook';
  const signature = createHmac('sha256', 'test-only')
    .update(`id:${providerId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest('hex');
  return new Request(`https://portal.invalid/webhooks/mercadopago?type=order&data.id=${providerId}`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${signature}`, 'x-request-id': requestId },
    body: JSON.stringify({ action: 'order.processed', type: 'order', data: { id: providerId } })
  });
}

test('webhook sem id externo confirma somente o valor pago e enfileira uma vez', async (t) => {
  const { db, env } = fixture();
  let paidAmount = '4.00';
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    id: providerId, external_reference: orderId, currency_id: 'BRL', total_amount: '5.00',
    total_paid_amount: paidAmount, status: 'processed', status_detail: 'accredited',
    transactions: { payments: [{ id: 'PAY01', status: 'processed', status_detail: 'accredited', paid_amount: paidAmount, payment_method: { id: 'pix' } }] }
  }));
  assert.equal((await worker.fetch(webhook(), env)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
  paidAmount = '5.00';
  assert.equal((await worker.fetch(webhook(), env)).status, 200);
  assert.equal((await worker.fetch(webhook(), env)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
  assert.equal(db.prepare('SELECT status FROM payments').get().status, 'confirmed');
});

test('acesso expirado não aparece ativo e o comprovante continua disponível', async () => {
  const { db, env } = fixture();
  db.exec(`UPDATE payments SET status='confirmed', confirmed_at='${now}';
    UPDATE orders SET status='access_active';
    INSERT INTO access_grants VALUES ('a', '${orderId}', 'AA:BB:CC:DD:EE:FF', datetime('now','-2 hours'), datetime('now','-1 hour'), 'active');`);
  const res = await worker.fetch(new Request(`https://portal.invalid/payments/status?order_id=${orderId}`, {
    headers: { Origin: 'https://portal.invalid' }
  }), env);
  const body = await res.json();
  assert.equal(body.access_active, false);
  assert.equal(body.status, 'access_expired');
  assert.equal(body.receipt.amount_cents, 500);
});

test('a janela de compra não é reiniciada para o mesmo aparelho ao recarregar o portal', async () => {
  const { db, env } = fixture();
  const mac = 'AA:BB:CC:DD:EE:00';
  const open = () => worker.fetch(new Request('https://portal.invalid/payments/session', {
    method: 'POST', headers: { Origin: 'https://portal.invalid' },
    body: JSON.stringify({ client_id: mac, session_id: orderId })
  }), env);
  assert.equal((await open()).status, 200);
  db.prepare("UPDATE checkout_windows SET expires_at = datetime('now','-1 second') WHERE client_id = ?").run(mac);
  assert.equal((await open()).status, 410);
});

test('ACK repetido mantém o vencimento reportado pelo roteador', async () => {
  const { db, env } = fixture();
  db.exec(`UPDATE payments SET status='confirmed', confirmed_at=CURRENT_TIMESTAMP;
    UPDATE orders SET status='paid_access_pending';
    INSERT INTO device_queue (id, order_id, client_id, duration_seconds) VALUES ('q', '${orderId}', 'AA:BB:CC:DD:EE:FF', 3600);`);
  const headers = { Authorization: 'Bearer device-test' };
  const queue = await worker.fetch(new Request('https://portal.invalid/device/queue', { headers }), env);
  const { item } = await queue.json();
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ack = () => worker.fetch(new Request('https://portal.invalid/device/ack', {
    method: 'POST', headers, body: JSON.stringify({
      id: item.id, claim_token: item.claim_token, success: true, access_expires_at: expires
    })
  }), env);
  assert.equal((await ack()).status, 200);
  assert.equal((await ack()).status, 200);
  const grant = db.prepare('SELECT ends_at FROM access_grants').get();
  assert.equal(grant.ends_at, new Date(expires * 1000).toISOString().slice(0, 19).replace('T', ' '));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM access_grants').get().n, 1);
});

test('criação do Pix usa preço do servidor e a mesma cobrança em uma retomada', async (t) => {
  const { db, env } = fixture();
  const id = '123e4567-e89b-42d3-a456-426614174001';
  const mac = 'AA:BB:CC:DD:EE:01';
  const payload = { id: 'ORD01TEST', external_reference: id, total_amount: '13.00',
    status: 'action_required', transactions: { payments: [{ payment_method: { qr_code: 'pix-test' } }] } };
  let creates = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (init.method === 'POST') {
      creates++;
      assert.equal(url, 'https://api.mercadopago.com/v1/orders');
      assert.equal(init.headers['X-Idempotency-Key'], id);
      assert.equal(JSON.parse(init.body).total_amount, '13.00');
    } else {
      assert.equal(url, 'https://api.mercadopago.com/v1/orders/ORD01TEST');
    }
    return Response.json(payload);
  });
  const submit = (path, body) => worker.fetch(new Request('https://portal.invalid' + path, {
    method: 'POST', headers: { 'Idempotency-Key': id }, body: JSON.stringify(body)
  }), env);
  assert.equal((await submit('/payments/session', { client_id: mac, session_id: id })).status, 200);
  const body = { client_id: mac, session_id: id, plan_id: '2h', payer_email: 'teste@example.com', privacy_notice_acknowledged: true, amount_cents: 1 };
  const rejected = await submit('/payments/orders', { ...body, privacy_notice_acknowledged: false });
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error, 'privacy_notice_required');
  assert.equal(creates, 0);
  assert.equal((await (await submit('/payments/orders', body)).json()).qr_code, 'pix-test');
  db.exec("UPDATE plans SET price_cents = 1500, active = 0 WHERE id = '2h'");
  assert.equal((await (await submit('/payments/orders', body)).json()).qr_code, 'pix-test');
  assert.equal(creates, 1);
  assert.equal(db.prepare('SELECT amount_cents FROM orders WHERE id = ?').get(id).amount_cents, 1300);
});

test('webhook sem assinatura válida não consulta o Mercado Pago', async (t) => {
  const { env } = fixture();
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const response = await worker.fetch(new Request(
    `https://portal.invalid/webhooks/mercadopago?type=order&data.id=${providerId}`, { method: 'POST' }
  ), env);
  assert.equal(response.status, 401);
  assert.equal(provider.mock.callCount(), 0);
});


function reconciliationRequest() {
  return new Request('https://portal.invalid/payments/reconcile', {
    method: 'POST', headers: { Origin: 'https://portal.invalid', 'Content-Type': 'application/json' },
    body: JSON.stringify({ order_id: orderId })
  });
}

function approvedOrder(overrides = {}) {
  return {
    id: providerId, external_reference: orderId, currency_id: 'BRL', total_amount: '5.00',
    total_paid_amount: '5.00', status: 'processed', status_detail: 'accredited',
    transactions: { payments: [{ status: 'processed', status_detail: 'accredited',
      paid_amount: '5.00', payment_method: { id: 'pix' } }] },
    ...overrides
  };
}

test('reconciliação confirma Pix sem webhook e mantém uma única tarefa se o webhook chegar depois', async (t) => {
  const { db, env } = fixture();
  const request = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, 'https://api.mercadopago.com/v1/orders/' + providerId);
    return Response.json(approvedOrder());
  });
  const response = await worker.fetch(reconciliationRequest(), env);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'paid_access_pending');
  assert.equal(result.receipt.amount_cents, 500);
  assert.equal(result.queue_status, 'pending');
  assert.equal((await worker.fetch(reconciliationRequest(), env)).status, 200);
  assert.equal(request.mock.callCount(), 1);
  assert.equal((await worker.fetch(webhook(), env)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
});

test('consulta concorrente ou repetida não chama o provedor dentro do intervalo', async (t) => {
  const { db, env } = fixture();
  let allowResponse;
  const wait = new Promise(resolve => { allowResponse = resolve; });
  let markStarted;
  const started = new Promise(resolve => { markStarted = resolve; });
  const request = t.mock.method(globalThis, 'fetch', async () => {
    markStarted();
    await wait;
    return Response.json(approvedOrder({ status: 'action_required', status_detail: 'waiting_transfer' }));
  });
  const first = worker.fetch(reconciliationRequest(), env);
  const initial = await Promise.race([started.then(() => null), first]);
  assert.equal(initial, null, 'A primeira chamada deve alcançar o provedor');
  try {
    const second = await worker.fetch(reconciliationRequest(), env);
    assert.equal((await second.json()).payment_status, 'pending');
  } finally {
    allowResponse();
  }
  assert.equal((await (await first).json()).payment_status, 'pending');
  assert.equal(request.mock.callCount(), 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('pedido divergente e indisponibilidade do provedor preservam o pagamento pendente', async (t) => {
  const { db, env } = fixture();
  let payload = approvedOrder({ external_reference: 'outro-pedido' });
  const request = t.mock.method(globalThis, 'fetch', async () => {
    if (!payload) throw Error('network unavailable');
    return Response.json(payload);
  });
  const result = async () => (await (await worker.fetch(reconciliationRequest(), env)).json()).payment_status;
  assert.equal(await result(), 'pending');
  db.exec("UPDATE payments SET provider_checked_at = unixepoch('now') - 31");
  payload = approvedOrder({ total_paid_amount: '4.00' });
  assert.equal(await result(), 'pending');
  db.exec("UPDATE payments SET provider_checked_at = unixepoch('now') - 31");
  payload = null;
  assert.equal(await result(), 'pending');
  assert.equal(request.mock.callCount(), 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('admin protects the editor and updates the public plan without rewriting an existing order', async () => {
  const { db, env } = fixture();

  const origin = 'https://portal.invalid';
  const password = 'example-long-random-password-only-for-tests';
  const auth = 'Basic ' + Buffer.from('admin:' + password).toString('base64');
  const request = (path, options) => new Request(origin + path, options);
  assert.equal((await worker.fetch(request('/admin'), env)).status, 404);

  env.FLASH_ADMIN_PASSWORD = password;
  const redirect = await worker.fetch(request('/admin'), env);
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), '/admin/');
  const denied = await worker.fetch(request('/admin/api/plans'), env);
  assert.equal(denied.status, 401);
  assert.match(denied.headers.get('www-authenticate'), /^Basic /);
  const page = await worker.fetch(request('/admin/', { headers: { Authorization: auth } }), env);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await page.text(), /Editar planos/);

  const send = (body, headers = {}) => worker.fetch(request('/admin/api/plans/1h', {
    method: 'PATCH',
    headers: { Authorization: auth, Origin: origin, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  }), env);
  const update = { name: 'Plano rápido', description: 'Para uma conexão curta', price_cents: 700, duration_seconds: 5400, active: true };
  assert.equal((await send(update, { Authorization: 'Basic YmFk' })).status, 401);
  assert.equal((await send(update, { Origin: 'https://other.invalid' })).status, 403);
  assert.equal((await send(update, { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await send({ ...update, price_cents: -1 })).status, 400);
  assert.equal((await send(update)).status, 200);

  const publicPlans = await (await worker.fetch(request('/plans'), env)).json();
  assert.deepEqual(publicPlans.plans.find(plan => plan.id === '1h'), {
    id: '1h', name: 'Plano rápido', description: 'Para uma conexão curta', price_cents: 700, duration_seconds: 5400
  });
  const oldOrder = db.prepare('SELECT amount_cents, duration_seconds FROM orders WHERE id = ?').get(orderId);
  assert.equal(oldOrder.amount_cents, 500);
  assert.equal(oldOrder.duration_seconds, 3600);

  assert.equal((await send({ ...update, active: false })).status, 200);
  const remaining = await (await worker.fetch(request('/plans'), env)).json();
  assert.ok(remaining.plans.every(plan => plan.id !== '1h'));
});

test('envia APRO somente ao aparelho configurado no Worker de homologação', async (t) => {
  const testOrigin = 'https://flashwifi-api-homologacao.alberborges78.workers.dev';
  const testMac = '82:91:57:42:B8:87';
  const scenarios = [
    { origin: testOrigin, mac: testMac, enabled: true, expected: 'APRO' },
    { origin: testOrigin, mac: '82:91:57:42:B8:88', enabled: true },
    { origin: 'https://portal.invalid', mac: testMac, enabled: true },
    { origin: testOrigin, mac: testMac, enabled: false }
  ];
  let receivedPayer;
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    const body = JSON.parse(init.body);
    receivedPayer = body.payer;
    return Response.json({ id: 'ORD-TEST', external_reference: body.external_reference,
      total_amount: body.total_amount, status: 'action_required' });
  });
  for (const { origin, mac, enabled, expected } of scenarios) {
    const { env } = fixture();
    env.PAYMENT_PORTAL_ORIGIN = origin;
    if (enabled) env.MP_PIX_TEST_CLIENT_ID = testMac;
    const id = '123e4567-e89b-42d3-a456-426614174099';
    const post = (path, body) => worker.fetch(new Request(origin + path, {
      method: 'POST', headers: { 'Idempotency-Key': id }, body: JSON.stringify(body)
    }), env);
    assert.equal((await post('/payments/session', { client_id: mac, session_id: id })).status, 200);
    assert.ok((await post('/payments/orders', {
      client_id: mac, session_id: id, plan_id: '1h', payer_email: 'teste@example.com', privacy_notice_acknowledged: true
    })).ok);
    assert.equal(receivedPayer.first_name, expected);
  }
});

test('a sessão nova do iPhone de bancada reabre o checkout antes do intervalo normal', async () => {
  const { env } = fixture();
  const origin = 'https://flashwifi-api-homologacao.alberborges78.workers.dev';
  const phone = '82:91:57:42:B8:87';
  env.PAYMENT_PORTAL_ORIGIN = origin;
  env.MP_PIX_TEST_CLIENT_ID = phone;
  const open = (client_id, session_id) => worker.fetch(new Request(origin + '/payments/session', {
    method: 'POST', body: JSON.stringify({ client_id, session_id })
  }), env);
  const first = '123e4567-e89b-42d3-a456-426614174098';
  const second = '123e4567-e89b-42d3-a456-426614174099';
  assert.equal((await open(phone, first)).status, 200);
  const reopened = await open(phone, second);
  assert.equal(reopened.status, 200);
  const { expires_at } = await reopened.json();
  assert.ok(Date.parse(expires_at.replace(' ', 'T') + 'Z') - Date.now() >= 14 * 60 * 1000);
  const other = '82:91:57:42:B8:88';
  assert.equal((await open(other, first)).status, 200);
  assert.equal((await open(other, second)).status, 410);
});

test('conciliação agendada confirma o Pix e enfileira uma vez sem chamada do portal', async (t) => {
  const { db, env } = fixture();
  let checks = 0;
  let currency = "USD";
  t.mock.method(globalThis, 'fetch', async (url) => {
    checks++;
    assert.equal(url, 'https://api.mercadopago.com/v1/orders/' + providerId);
    return Response.json({
      id: providerId, external_reference: orderId, total_amount: '5.00', total_paid_amount: '5.00',
      status: 'processed', status_detail: 'accredited', currency,
      transactions: { payments: [{ status: 'processed', status_detail: 'accredited',
        paid_amount: '5.00', payment_method: { id: 'pix' } }] }
    });
  });
  await worker.scheduled({}, env);
  assert.equal(db.prepare('SELECT status FROM payments').get().status, 'pending');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
  currency = "BRL";
  db.exec('UPDATE payments SET provider_checked_at = NULL');
  await worker.scheduled({}, env);
  await worker.scheduled({}, env);
  assert.equal(checks, 2);
  assert.equal(db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
});

function bbFixture(id = orderId) {
  const state = fixture();
  const runBatch = state.env.DB.batch;
  let batchQueue = Promise.resolve();
  state.env.DB.batch = (queries) => {
    const operation = batchQueue.then(() => runBatch(queries));
    batchQueue = operation.catch(() => {});
    return operation;
  };
  const charges = new Map();
  const calls = [];
  let creations = 0;
  let loseCreationReply = false;
  mock.method(globalThis, 'fetch', async (url, init = {}) => {
    assert.equal(String(url), 'https://oauth.hm.bb.com.br/oauth/token');
    assert.equal(init.redirect, 'manual');
    assert.equal(init.method, 'POST');
    assert.equal(new URLSearchParams(init.body).get('scope'), 'cob.write cob.read');
    calls.push({ url: String(url), method: init.method, headers: init.headers, transport: 'https' });
    return Response.json({ access_token: 'fixture-oauth', expires_in: 3600 });
  });
  const txid = 'FW' + id.toLowerCase().replaceAll('-', '');
  state.db.exec('DELETE FROM payments; DELETE FROM orders;');
  const env = {
    ...state.env, MP_ACCESS_TOKEN: undefined, PAYMENT_PROVIDER: 'bb',
    BB_PIX_ENV: 'sandbox', BB_CLIENT_ID: 'fixture-id', BB_CLIENT_SECRET: 'fixture-secret',
    BB_APP_KEY: 'fixture-app', BB_PIX_KEY: 'fixture-pix-key',
    BB_MTLS: { async fetch(url, init = {}) {
      if (init.redirect === "error") {
        throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');
      }
      calls.push({ url: String(url), method: init.method, headers: init.headers });
      assert.notEqual(String(url), 'https://oauth.hm.bb.com.br/oauth/token', 'OAuth usa HTTPS e Pix continua via mTLS');
      const target = new URL(url);
      assert.equal(target.origin, 'https://api-pix.hm.bb.com.br');
      assert.equal(target.searchParams.get('gw-dev-app-key'), 'fixture-app');
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer fixture-oauth');
      assert.equal(init.redirect, 'manual');
      const id = target.pathname.split('/').at(-1);
      if (init.method === 'GET') {
        return charges.has(id) ? Response.json(charges.get(id)) : Response.json({}, {status: 404});
      }
      assert.equal(init.method, 'PUT');
      if (charges.has(id)) return Response.json({}, {status: 409});
      const body = JSON.parse(init.body);
      assert.equal(body.calendario.expiracao, 300);
      assert.equal(body.valor.original, '5.00');
      assert.equal(body.chave, env.BB_PIX_KEY);
      assert.equal(id, txid);
      const charge = {
        ...body, txid: id, status: 'ATIVA', pixCopiaECola: '000201-fixture-pix',
        calendario: { criacao: new Date().toISOString(), expiracao: 300 }
      };
      charges.set(id, charge);
      creations++;
      if (loseCreationReply) { loseCreationReply = false; throw new TypeError('network unavailable'); }
      return Response.json(charge, {status: 201});
    } }
  };
  const request = (path, body) => worker.fetch(new Request('https://portal.invalid' + path, {
    method: 'POST', headers: {'Idempotency-Key': id, Origin: 'https://portal.invalid'},
    body: JSON.stringify(body)
  }), env);
  const start = () => request('/payments/session', { client_id: 'AA:BB:CC:DD:EE:FF', session_id: id });
  const create = () => request('/payments/orders', {
    client_id: 'AA:BB:CC:DD:EE:FF', session_id: id, plan_id: '1h',
    payer_email: 'fixture@example.com', privacy_notice_acknowledged: true
  });
  return {
    ...state, env, charges, calls, txid, start, create,
    creations: () => creations, loseCreationReply: () => { loseCreationReply = true; }
  };
}

test('BB cria Pix de 300 segundos e retoma o mesmo txid sem ampliar o prazo', async () => {
  const f = bbFixture();
  assert.equal((await f.start()).status, 200);
  const first = await f.create();
  assert.equal(first.status, 200);
  const payload = await first.json();
  assert.equal(payload.qr_code, '000201-fixture-pix');
  assert.ok(payload.payment_expires_at);
  const second = await f.create();
  assert.equal(second.status, 200);
  assert.equal((await second.json()).payment_expires_at, payload.payment_expires_at);
  assert.equal(f.creations(), 1);
  const payment = f.db.prepare('SELECT provider_payment_id FROM payments WHERE order_id=?').get(orderId);
  assert.equal(payment.provider_payment_id, 'BB:sandbox:' + f.txid);
  const remaining = f.db.prepare("SELECT unixepoch(expires_at)-unixepoch('now') AS seconds FROM orders WHERE id=?").get(orderId);
  assert.ok(remaining.seconds > 290 && remaining.seconds <= 300);
});

test('BB recupera cobrança após perda da resposta sem criar uma segunda cobrança', async () => {
  const f = bbFixture();
  await f.start();
  f.loseCreationReply();
  assert.equal((await f.create()).status, 502);
  const second = await f.create();
  assert.equal(second.status, 200);
  assert.equal((await second.json()).qr_code, '000201-fixture-pix');
  assert.equal(f.creations(), 1);
});

test('BB confirma pelo banco somente txid, chave e valor correspondentes e enfileira uma vez', async () => {
  const f = bbFixture();
  await f.start();
  await f.create();
  const charge = f.charges.get(f.txid);
  const paid = {
    ...charge, status: 'CONCLUIDA',
    pix: [{ txid: f.txid, valor: '5.00', endToEndId: 'E-fixture' }]
  };
  const mismatches = [
    { txid: 'FW' + '0'.repeat(32) },
    { chave: 'another-key' },
    { valor: { original: '4.00' } },
    { pix: [{ txid: f.txid, valor: '4.00', endToEndId: 'E-fixture' }] },
    { pix: [{ txid: 'wrong', valor: '5.00', endToEndId: 'E-fixture' }] },
    { pix: [] },
    { status: 'ATIVA' },
    { pix: [{ txid: f.txid, valor: '6.00', endToEndId: 'E-fixture' }] },
    { pix: [
      { txid: f.txid, valor: '2.50', endToEndId: 'E-fixture' },
      { txid: f.txid, valor: '2.50', endToEndId: 'E-fixture' }
    ] }
  ];
  for (const patch of mismatches) {
    f.charges.set(f.txid, {...paid, ...patch});
    f.db.exec("UPDATE payments SET provider_checked_at=NULL");
    await worker.scheduled({}, f.env);
    assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'pending');
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
  }
  f.charges.set(f.txid, {
    ...paid, pix: [
      { txid: f.txid, valor: '2.00', endToEndId: 'E-fixture-1' },
      { txid: f.txid, valor: '3.00', endToEndId: 'E-fixture-2' }
    ]
  });
  f.db.exec("UPDATE payments SET provider_checked_at=NULL");
  await worker.scheduled({}, f.env);
  await worker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
  const status = await worker.fetch(new Request('https://portal.invalid/payments/status?order_id=' + orderId), f.env);
  const result = await status.json();
  assert.equal(result.receipt.provider_name, 'Banco do Brasil');
  assert.equal(result.receipt.provider_reference, f.txid);
});

test('BB exige ambiente explícito e certificado antes de reservar uma cobrança', async () => {
  const f = bbFixture();
  await f.start();
  f.env.BB_PIX_ENV = 'invalid';
  assert.equal((await f.create()).status, 503);
  assert.equal(f.calls.length, 0);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);
});

test('BB não consulta referências sandbox usando ambiente de produção', async () => {
  const f = bbFixture();
  await f.start();
  await f.create();
  f.calls.length = 0;
  f.env.BB_PIX_ENV = 'production';
  await worker.scheduled({}, f.env);
  assert.equal(f.calls.length, 0);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'pending');
});

test('BB não recria cobrança quando pedidos iguais são recebidos ao mesmo tempo', async () => {
  const f = bbFixture();
  await f.start();
  const results = await Promise.all([f.create(), f.create()]);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  assert.equal(f.creations(), 1);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1);
});

test('BB não cria Pix depois de encerrar o prazo de um pedido sem cobrança no banco', async () => {
  const f = bbFixture();
  await f.start();
  await f.create();
  f.charges.clear();
  f.db.exec("UPDATE orders SET expires_at=datetime('now','-1 second')");
  assert.equal((await f.create()).status, 502);
  assert.equal(f.creations(), 1);
});

test('BB não usa Mercado Pago para criar cobrança antiga sem vínculo ao trocar o provedor', async (t) => {
  const legacyCalls = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected provider call'); });
  const f = bbFixture();
  f.env.MP_ACCESS_TOKEN = 'legacy-token';
  f.db.prepare("INSERT INTO orders (id,plan_id,amount_cents,duration_seconds,client_id) VALUES (?,'1h',500,3600,'AA:BB:CC:DD:EE:FF')").run(orderId);
  f.db.prepare('INSERT INTO payments (order_id,amount_cents) VALUES (?,500)').run(orderId);
  assert.equal((await f.create()).status, 503);
  assert.equal(f.calls.length, 0);
  assert.equal(f.creations(), 0);
  assert.equal(legacyCalls.mock.callCount(), 0);
});

test('BB aceita UUID em maiúsculas usando o mesmo txid canônico', async () => {
  const id = orderId.toUpperCase();
  const f = bbFixture(id);
  await f.start();
  const response = await f.create();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).order_id, id.toLowerCase());
  const charge = f.charges.get(f.txid);
  f.charges.set(f.txid, {...charge, status:'CONCLUIDA',
    pix:[{txid:f.txid, valor:'5.00', endToEndId:'E-uppercase'}]});
  await worker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments WHERE order_id=?').get(id.toLowerCase()).status, 'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
});

test('BB rejeita cobrança recuperada com prazo diferente de 300 segundos', async () => {
  const f = bbFixture();
  await f.start();
  await f.create();
  const before = f.db.prepare('SELECT expires_at FROM orders').get().expires_at;
  const charge = f.charges.get(f.txid);
  f.charges.set(f.txid, {...charge, calendario:{...charge.calendario, expiracao:600}});
  assert.equal((await f.create()).status, 502);
  assert.equal(f.db.prepare('SELECT expires_at FROM orders').get().expires_at, before);
});

test('BB trata UUIDs com caixas diferentes como um único pedido entre aparelhos', async () => {
  const f = bbFixture();
  await f.start();
  assert.equal((await f.create()).status, 200);
  const uppercase = orderId.toUpperCase();
  const otherMac = 'AA:BB:CC:DD:EE:01';
  await worker.fetch(new Request('https://portal.invalid/payments/session', {
    method:'POST',body:JSON.stringify({client_id:otherMac,session_id:uppercase})
  }),f.env);
  const response = await worker.fetch(new Request('https://portal.invalid/payments/orders', {
    method:'POST',headers:{'Idempotency-Key':uppercase},
    body:JSON.stringify({client_id:otherMac,session_id:uppercase,plan_id:'1h',
      payer_email:'fixture@example.com',privacy_notice_acknowledged:true})
  }),f.env);
  assert.equal(response.status,409);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
  const charge=f.charges.get(f.txid);
  f.charges.set(f.txid,{...charge,status:'CONCLUIDA',
    pix:[{txid:f.txid,valor:'5.00',endToEndId:'E-canonical'}]});
  await worker.scheduled({},f.env);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n,1);
  assert.equal(f.creations(),1);
});

test('BB recusa redirecionamento do OAuth sem confirmar pagamento', async () => {
  const f = bbFixture();
  mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'https://untrusted.invalid/' } });
  });
  await f.start();
  const response = await f.create();
  assert.equal(response.status, 502);
  assert.equal((await response.json()).support_code, 'bb_oauth_http_302');
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'pending');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('BB recusa redirecionamento da API Pix sem liberar acesso', async () => {
  const f = bbFixture();
  f.env.BB_MTLS.fetch = async (url, init) => {
    assert.equal(init.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'https://untrusted.invalid/' } });
  };
  await f.start();
  const response = await f.create();
  assert.equal(response.status, 502);
  assert.equal((await response.json()).support_code, 'bb_charge_http_302');
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'pending');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

function relayFixture() {
  const f = bbFixture();
  Object.assign(f.env, { BB_TRANSPORT: 'relay', BB_RELAY_URL: relayUrl, BB_RELAY_SECRET: 'r'.repeat(48), BB_MTLS: undefined, BB_CLIENT_ID: undefined, BB_CLIENT_SECRET: undefined, BB_APP_KEY: undefined });
  let creations = 0;
  mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(String(url), relayUrl);
    assert.equal(init.redirect, 'manual');
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + 'r'.repeat(48));
    const input = JSON.parse(init.body);
    if (input.method === 'GET') return f.charges.has(input.txid) ? Response.json(f.charges.get(input.txid)) : Response.json({}, { status: 404 });
    assert.equal(input.method, 'PUT');
    assert.equal(input.amount, '5.00');
    creations++;
    const charge = { txid: input.txid, chave: f.env.BB_PIX_KEY, valor: { original: input.amount }, status: 'ATIVA', pixCopiaECola: 'relay-qr', calendario: { criacao: new Date().toISOString(), expiracao: 300 } };
    f.charges.set(input.txid, charge);
    return Response.json(charge, { status: 201 });
  });
  return { ...f, relayCreations: () => creations };
}

test('BB relay creates and resumes the same txid without direct certificate or credentials', async () => {
  const f = relayFixture(); await f.start();
  const a = await f.create(); assert.equal(a.status, 200); const body = await a.json();
  assert.equal(body.qr_code, 'relay-qr');
  const b = await f.create(); assert.equal(b.status, 200);
  assert.equal((await b.json()).payment_expires_at, body.payment_expires_at);
  assert.equal(f.relayCreations(), 1);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('BB relay rejects missing secret, arbitrary hosts and production before reservation', async () => {
  for (const change of [{ BB_RELAY_SECRET: '' }, { BB_RELAY_URL: 'https://evil.invalid/api/bb-pix' }, { BB_RELAY_URL: relayUrl + '?redirect=1' }, { BB_PIX_ENV: 'production' }, { BB_TRANSPORT: 'typo' }]) {
    const f = relayFixture(); Object.assign(f.env, change); await f.start();
    assert.equal((await f.create()).status, 503);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 0);
  }
});

test('BB relay failure never falls back or confirms payment', async () => {
  const f = relayFixture(); await f.start(); let calls = 0;
  mock.method(globalThis, 'fetch', async () => { calls++; return Response.json({}, { status: 502 }); });
  assert.equal((await f.create()).status, 502); assert.equal(calls, 1);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'pending');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('BB relay confirms a bank payment and enqueues exactly once', async () => {
  const f = relayFixture(); await f.start(); assert.equal((await f.create()).status, 200);
  const charge = f.charges.get(f.txid); charge.status = 'CONCLUIDA';
  charge.pix = [{ txid: f.txid, valor: '5.00', endToEndId: 'bank-receipt' }];
  await worker.scheduled({}, f.env);
  await worker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
});

test('legacy Mercado Pago creation failure keeps the documented 502 response', async (t) => {
  const { env } = fixture(); const id = '123e4567-e89b-42d3-a456-426614174009'; const mac = 'AA:BB:CC:DD:EE:09';
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'provider_failure' }, { status: 400 }));
  const submit = (path, body) => worker.fetch(new Request('https://portal.invalid' + path, { method: 'POST', headers: { 'Idempotency-Key': id }, body: JSON.stringify(body) }), env);
  await submit('/payments/session', { client_id: mac, session_id: id });
  const response = await submit('/payments/orders', { client_id: mac, session_id: id, plan_id: '2h', payer_email: 'test@example.com', privacy_notice_acknowledged: true });
  assert.equal(response.status, 502);
  assert.equal((await response.json()).error, 'payment_order_creation_failed');
});



test('production delegates only the bank token and app key to the isolated relay', async () => {
  const f = relayFixture();
  Object.assign(f.env, { BB_PIX_ENV: 'production', BB_CLIENT_ID: 'client', BB_CLIENT_SECRET: 'private-client-secret', BB_APP_KEY: 'a'.repeat(32) });
  await f.start();
  assert.equal((await f.create()).status, 503);
  f.env.BB_RELAY_URL = 'https://flashwifi-webhook-prod.vercel.app/api/bb-pix';
  const calls = [];
  mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(url);
    if (url === 'https://oauth.bb.com.br/oauth/token') return Response.json({ access_token: 'fixture-token' });
    assert.equal(init.headers['X-FlashWiFi-BB-Token'], 'fixture-token');
    assert.equal(init.headers['X-FlashWiFi-BB-App-Key'], f.env.BB_APP_KEY);
    assert.equal(JSON.parse(init.body).method, 'GET');
    assert.ok(!JSON.stringify(init).includes(f.env.BB_CLIENT_SECRET));
    return Response.json({}, { status: 502 });
  });
  assert.equal((await f.create()).status, 502);
  assert.deepEqual(calls, ['https://oauth.bb.com.br/oauth/token', f.env.BB_RELAY_URL]);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
});

test('BB sem recebimento libera outro checkout apos vencer e mantem historico', async () => {
  const f=bbFixture();
  assert.equal((await f.start()).status,200);
  assert.equal((await f.create()).status,200);
  const charge=f.charges.get(f.txid);
  const reconcile=()=>worker.fetch(new Request('https://portal.invalid/payments/reconcile',{
    method:'POST',body:JSON.stringify({order_id:orderId})
  }),f.env);
  assert.equal((await (await reconcile()).json()).status,'pending');
  charge.calendario.criacao=new Date(Date.now()-301000).toISOString();
  f.db.exec("UPDATE orders SET expires_at=datetime('now','-1 second'); UPDATE payments SET provider_checked_at=NULL; UPDATE checkout_windows SET expires_at=datetime('now','-3 minutes'),retry_at=datetime('now','+4 minutes');");
  const start=id=>worker.fetch(new Request('https://portal.invalid/payments/session',{
    method:'POST',body:JSON.stringify({client_id:'AA:BB:CC:DD:EE:FF',session_id:id})
  }),f.env);
  const id='123e4567-e89b-42d3-a456-426614174010';
  assert.equal((await start(id)).status,410);
  const originalGet=f.env.BB_MTLS.fetch;
  f.env.BB_MTLS.fetch=async()=>Response.json({}, {status:502});
  assert.equal((await (await reconcile()).json()).status,'pending');
  f.env.BB_MTLS.fetch=originalGet;
  f.db.exec("UPDATE payments SET provider_checked_at=NULL;");
  assert.equal((await (await reconcile()).json()).status,'payment_expired');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,1);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status,'pending');
  assert.equal((await start(id)).status,200);
  assert.equal((await start('123e4567-e89b-42d3-a456-426614174011')).status,410);
  charge.status='CONCLUIDA';
  charge.pix=[{txid:f.txid,valor:'5.00',endToEndId:'E-late'}];
  f.db.exec("UPDATE payments SET provider_checked_at=NULL;");
  const confirmed=await (await reconcile()).json();
  assert.equal(confirmed.payment_status,'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n,1);
});

test('cron prioriza Pix atual pago quando existem cinco cobran?as antigas sem consulta', async () => {
  const f=bbFixture();
  assert.equal((await f.start()).status,200);
  assert.equal((await f.create()).status,200);
  const charge=f.charges.get(f.txid);
  charge.status='CONCLUIDA';
  charge.pix=[{txid:f.txid,valor:'5.00',endToEndId:'E-current'}];
  for(let i=1;i<=5;i++){
    const old='123e4567-e89b-42d3-a456-42661417400'+i;
    f.db.prepare("INSERT INTO orders(id,plan_id,amount_cents,duration_seconds,client_id,status,created_at,expires_at) VALUES(?, '1h',500,3600,'AA:BB:CC:DD:EE:01','payment_expired',datetime('now','-1 hour'),datetime('now','-55 minutes'))").run(old);
    f.db.prepare('INSERT INTO payments(order_id,amount_cents,provider_payment_id) VALUES (?,500,?)').run(old,'BB:sandbox:FW'+old.replaceAll('-',''));
  }
  await worker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments WHERE order_id=?').get(orderId).status,'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n,1);
});
