import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { mock, afterEach } from 'node:test';
import { createEvent, enqueueVerified, updateEvent } from './event-preview/nuvem/fila.mjs';
import { sharedEdge } from './event-preview/nuvem/shared-edge.mjs';
afterEach(() => mock.restoreAll());

const relayUrl = 'https://webhook-flashwifi-hml.sevenservicos-ap.com.br/api/bb-pix';



const source = readFileSync(new URL('./worker.js', import.meta.url), 'utf8')
  .replace('"./modalidade-hml.mjs"', JSON.stringify(new URL('./modalidade-hml.mjs', import.meta.url).href))
  .replace('"./recuperacao-pago.mjs"', JSON.stringify(new URL('./recuperacao-pago.mjs', import.meta.url).href))
  .replace('"./dashboard.mjs"', JSON.stringify(new URL('./dashboard.mjs', import.meta.url).href))
  .replace('"./manual-access.mjs"', JSON.stringify(new URL('./manual-access.mjs', import.meta.url).href))
  .replace('"./starlink-costs.mjs"', JSON.stringify(new URL('./starlink-costs.mjs', import.meta.url).href))
  .replace('"./event-preview/nuvem/worker.mjs"', JSON.stringify(new URL('./event-preview/nuvem/worker.mjs', import.meta.url).href));
const workerModule = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');
const { default: worker } = await import(workerModule);
const hmlSource = readFileSync(new URL('./worker-hml.mjs', import.meta.url), 'utf8')
  .replace("'./worker.js'", JSON.stringify(workerModule));
const { default: hmlWorker } = await import('data:text/javascript;base64,' + Buffer.from(hmlSource).toString('base64'));
const orderId = '123e4567-e89b-42d3-a456-426614174000';
const providerId = 'ORD01M28P44G5FG8RJPM579EH56FV';
const now = '2026-11-09 13:00:00';

function fixture(db = new DatabaseSync(':memory:')) {
  db.exec(readFileSync(new URL('./schema-preview.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('./plan-admin.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('./checkout-windows.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL("./payment-reconciliation.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./order-contacts.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./dashboard-telemetry.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./manual-access.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./dashboard-asset-names.sql", import.meta.url), "utf8"));
  db.exec(`INSERT INTO orders (id, plan_id, amount_cents, duration_seconds, client_id) VALUES ('${orderId}', '1h', 500, 3600, 'AA:BB:CC:DD:EE:FF');
  INSERT INTO payments (order_id, amount_cents, provider_payment_id) VALUES ('${orderId}', 500, '${providerId}');`);
  return { db, env: { DB: sqliteBinding(db), MP_ACCESS_TOKEN: 'test-only', MP_WEBHOOK_SECRET: 'test-only', PAYMENT_PORTAL_ORIGIN: 'https://portal.invalid', FLASH_DEVICE_TOKEN: 'device-test' } };
}

function sqliteBinding(db) {
  return {
    prepare(sql) {
      return { bind(...args) {
        const query = db.prepare(sql);
        if (/\?\d/.test(sql)) args = [Object.fromEntries(args.map((value, index) => [String(index + 1), value]))];
        return {
          first: async () => query.get(...args),
          run: async () => query.run(...args),
          execute: () => /^\s*(SELECT|WITH)\b|\bRETURNING\b/i.test(sql) ? { results: query.all(...args) } : query.run(...args),
          all: async () => ({ results: query.all(...args) })
        };
      } };
    },
    async batch(queries) {
      db.exec('BEGIN');
      try {
        const results = queries.map(query => query.execute());
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }
  };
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
  const html = await page.text();
  assert.match(html, /Editar planos/);
  assert.match(html, /Ativos da rede/);
  const { Script } = await import('node:vm');
  const script = html.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)[1];
  assert.doesNotThrow(() => new Script(script));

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

test('checkout email is recorded once and the CSV is private and filterable', async () => {
  const f = bbFixture();
  const password = 'fixture-admin-password-12345';
  f.env.FLASH_ADMIN_PASSWORD = password;
  const auth = { Authorization: 'Basic ' + btoa('admin:' + password) };
  const url = 'https://portal.invalid/admin/exports/checkout-emails.csv';
  const exportCsv = (filter, headers = auth) => worker.fetch(new Request(url + '?status=' + filter, {headers}), f.env);
  assert.equal((await exportCsv('all', {})).status, 401);
  assert.equal((await f.start()).status, 200);
  assert.equal((await f.create()).status, 200);
  assert.equal((await f.create()).status, 200);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM order_contacts').get().n, 1);
  assert.match(await (await exportCsv('all')).text(), /fixture@example\.com.*Pendente/);
  assert.doesNotMatch(await (await exportCsv('paid')).text(), /fixture@example/);
  f.db.exec("UPDATE payments SET status='confirmed'; UPDATE order_contacts SET plan_name='=1+1';");
  const csv = await exportCsv('paid');
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('Cache-Control'), /no-store/);
  assert.match(await csv.text(), /fixture@example\.com.*"'\=1\+1";"Pago"/);
});

test("dashboard protege telemetria, calcula deltas e ignora reinício da RB", async () => {
  const { env } = fixture();
  env.FLASH_ADMIN_PASSWORD = "dashboard-admin-password-for-tests";
  const auth = "Basic " + Buffer.from("admin:" + env.FLASH_ADMIN_PASSWORD).toString("base64");
  const send = (path, options = {}) => worker.fetch(new Request("https://portal.invalid" + path, options), env);
  const base = Math.floor(Date.now() / 30000) * 30 - 90;
  const sample = (offset, uptime, download, upload) => ({
    sequence: base + offset, uptime_seconds: uptime, download_bytes: download, upload_bytes: upload,
    router: { name: "FLASH-WIFI" }, access_points: [{ name: "Grandstream" }],
    interfaces: [{ name: "ether3", running: true }],
    clients: [{ name: "Teste", ip: "192.0.2.2", mac: "11:22:33:44:55:66", access: "trial" }]
  });
  const post = (value, authorization) => send("/device/telemetry", {
    method: "POST", headers: authorization ? { Authorization: authorization } : {},
    body: JSON.stringify(value)
  });
  assert.equal((await send("/admin/api/overview")).status, 401);
  assert.equal((await post(sample(0, 100, 100, 50))).status, 401);
  assert.equal((await post({}, "Bearer device-test")).status, 400);
  for (const row of [sample(0, 100, 100, 50), sample(30, 130, 400, 80),
    sample(30, 130, 500, 90), sample(60, 10, 900, 200)]) {
    assert.equal((await post(row, "Bearer device-test")).status, 200);
  }
  const response = await send("/admin/api/overview", { headers: { Authorization: auth } });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.points.map(({ seconds, download, upload }) => [seconds, download, upload]), [[30, 300, 30]]);
  assert.equal(data.sample.interfaces[0].name, "ether3");
  assert.equal(data.sample.clients[0].mac, undefined);
});

test("dashboard soma Pix confirmados e protege a exportação", async () => {
  const { db, env } = fixture();
  env.FLASH_ADMIN_PASSWORD = "dashboard-admin-password-for-tests";
  const auth = "Basic " + Buffer.from("admin:" + env.FLASH_ADMIN_PASSWORD).toString("base64");
  const send = (path, authorization) => worker.fetch(new Request("https://portal.invalid" + path, {
    headers: authorization ? { Authorization: authorization } : {}
  }), env);
  const path = "/admin/api/sales?period=today";
  const csv = "/admin/exports/sales.csv?period=today";
  assert.equal((await send(csv)).status, 401);
  assert.equal((await send("/admin/api/sales?period=invalid", auth)).status, 400);
  assert.equal((await (await send(path, auth)).json()).totals.count, 0);
  db.exec("UPDATE payments SET status = 'confirmed', confirmed_at = CURRENT_TIMESTAMP");
  const sales = await (await send(path, auth)).json();
  assert.equal(sales.totals.count, 1);
  assert.equal(sales.totals.revenue, 500);
  assert.equal(sales.latest[0].id, orderId);
  assert.equal(sales.plans[0].count, 1);
  assert.match(await (await send(csv, auth)).text(), /5,00/);
});

test("acesso manual exige administrador, confirma pela RB, encerra e libera prioridade ao Pix", async () => {
  const { db, env } = fixture();
  env.FLASH_ADMIN_PASSWORD = "dashboard-admin-password-for-tests";
  const origin = "https://portal.invalid";
  const admin = "Basic " + Buffer.from("admin:" + env.FLASH_ADMIN_PASSWORD).toString("base64");
  const device = "Bearer device-test";
  const route = "/admin/api/manual-access";
  const send = (path, authorization, payload, from = origin) => worker.fetch(new Request(origin + path, {
    method: payload ? "POST" : "GET",
    headers: { ...(authorization ? { Authorization: authorization } : {}),
      ...(payload ? { Origin: from, "Content-Type": "application/json" } : {}) },
    body: payload ? JSON.stringify(payload) : undefined
  }), env);
  const mac = "AA:BB:CC:DD:EE:FF";
  const sample = {
    sequence: Math.floor(Date.now() / 1000), uptime_seconds: 120, download_bytes: 0, upload_bytes: 0,
    router: {}, access_points: [], clients: [{ mac, ip: "192.0.2.10", access: "portal", name: "Teste" }]
  };
  assert.equal((await send("/device/telemetry", device, sample)).status, 200);
  const overview = await (await send("/admin/api/overview", admin)).json();
  const { client_key, ...client } = overview.sample.clients[0];
  assert.equal(client.mac, undefined);
  const payload = { id: crypto.randomUUID(), client_key, action: "grant", duration: 600, reason: "Cortesia" };
  assert.equal((await send(route, null, payload)).status, 401);
  assert.equal((await send(route, admin, payload, "https://foreign.invalid")).status, 403);
  assert.equal((await send(route, admin, { ...payload, duration: 1 })).status, 400);
  assert.equal((await send(route, admin, payload)).status, 202);
  assert.equal((await send(route, admin, payload)).status, 202);
  assert.equal((await send(route, admin, { ...payload, id: crypto.randomUUID() })).status, 409);
  assert.equal((await send("/device/manual-queue")).status, 401);
  const { item } = await (await send("/device/manual-queue", device)).json();
  assert.equal(item.status, "granting");
  assert.equal(item.mac, mac);
  assert.equal((await send("/device/manual-ack", device, { id: item.id, claim: item.claim, result: "applied" })).status, 400);
  const ack = { id: item.id, claim: item.claim, result: "applied", expires_at: item.expires_at - 30 };
  const missingClaim = { ...ack, claim: crypto.randomUUID() };
  assert.equal((await send("/device/manual-ack", device, missingClaim)).status, 409);
  assert.equal((await (await send("/device/manual-ack", device, ack)).json()).status, "active");
  assert.equal((await (await send("/device/manual-ack", device, ack)).json()).status, "active");
  db.prepare(`INSERT INTO device_queue (id, order_id, client_id, duration_seconds) VALUES (?, ?, ?, 3600)`)
    .run(crypto.randomUUID(), orderId, mac);
  assert.equal((await (await send("/device/queue", device)).json()).item, null);
  const { item: revoke } = await (await send("/device/manual-queue", device)).json();
  assert.equal(revoke.status, "revoking");
  assert.equal((await (await send("/device/manual-ack", device, { id: revoke.id, claim: revoke.claim, result: "removed" })).json()).status, "ended");
  const { items } = await (await send(route, admin)).json();
  assert.equal(items[0].status, "ended");
  assert.equal(items[0].operator, "admin");
  assert.equal(items[0].end_operator, "sistema");
  assert.equal(items[0].mac, undefined);
  assert.equal((await (await send("/device/queue", device)).json()).item.client_id, mac);
  assert.equal(db.prepare("SELECT status FROM payments").get().status, "pending");
});

test("cancelamento administrativo de acesso pendente não chega ao roteador", async () => {
  const { db, env } = fixture();
  env.FLASH_ADMIN_PASSWORD = "dashboard-admin-password-for-tests";
  const origin = "https://portal.invalid";
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO manual_access (id, device, client_key, mac, ip, name, reason, duration, operator, created_at, status)
    VALUES (?, 'FLASH-WIFI', ?, 'AA:BB:CC:DD:EE:FF', '192.0.2.10', '', '', 600, 'admin', ?, 'pending')`)
    .run(id, crypto.randomUUID(), Math.floor(Date.now() / 1000));
  const response = await worker.fetch(new Request(origin + "/admin/api/manual-access", {
    method: "POST", headers: { Origin: origin, Authorization: "Basic " + Buffer.from("admin:" + env.FLASH_ADMIN_PASSWORD).toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify({ id, action: "end" })
  }), env);
  assert.equal(response.status, 202);
  assert.equal((await response.json()).status, "ended");
  const queue = await worker.fetch(new Request(origin + "/device/manual-queue", { headers: { Authorization: "Bearer device-test" } }), env);
  assert.equal((await queue.json()).item, null);
});

test("Visão geral salva nome do ativo com autenticação e preserva a telemetria", async () => {
  const { env } = fixture();
  env.FLASH_ADMIN_PASSWORD = "dashboard-admin-password-for-tests";
  const host = "https://portal.invalid";
  const auth = "Basic " + Buffer.from("admin:" + env.FLASH_ADMIN_PASSWORD).toString("base64");
  const get = path => worker.fetch(new Request(host + path, { headers: { Authorization: auth } }), env);
  const save = (key, name, origin = host, authorization = auth) => worker.fetch(
    new Request(host + "/admin/api/asset-names", {
      method: "PATCH", headers: { Origin: origin, Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ key, name })
    }), env);
  assert.equal((await save("router", "RB principal", host, "")).status, 401);
  assert.equal((await save("router", "RB principal", "https://externo.invalid")).status, 403);
  assert.equal((await save("port:desconhecida", "Nome")).status, 404);
  assert.equal((await save("router", "x".repeat(81))).status, 400);
  assert.equal((await save("router", "  RB principal  ")).status, 200);
  assert.equal((await save("ap:10.88.50.250", "AP da recepção")).status, 200);
  const overview = await (await get("/admin/api/overview")).json();
  assert.equal(overview.sample, null);
  assert.deepEqual(overview.asset_names, [
    { key: "ap:10.88.50.250", name: "AP da recepção" },
    { key: "router", name: "RB principal" }
  ]);
  assert.equal((await (await save("router", "")).json()).name, "");
  const html = await (await get("/admin/")).text();
  assert.ok(html.indexOf('id="device-count"') < html.indexOf("Uso da conexão"));
  assert.ok(html.indexOf("Uso da conexão") < html.indexOf("Ativos da rede"));
});

test('carrossel: autenticacao, publicacao atomica, capa e intervalo de video', async () => {
  const { db, env } = fixture();
  db.exec(readFileSync(new URL('./portal-carousel.sql', import.meta.url), 'utf8'));
  const original = env.DB.prepare.bind(env.DB);
  env.DB.prepare = sql => Object.assign(original(sql), original(sql).bind());
  env.FLASH_ADMIN_PASSWORD = 'test-only-admin-password-123';
  const origin = 'https://portal.invalid';
  const auth = 'Basic ' + btoa('admin:' + env.FLASH_ADMIN_PASSWORD);
  const request = (url, options) => worker.fetch(new Request(origin + url, options), env);
  const cover = btoa('RIFF1234WEBPfixture');
  const video = btoa('1234ftypfixture');
  const slide = { type: 'video/mp4', media: video, cover, seconds: 6, alt: 'Oferta' };
  const publish = (slides, requestOrigin = origin) => request('/admin/api/carousel', {
    method: 'PUT', headers: { Authorization: auth, Origin: requestOrigin },
    body: JSON.stringify({ slides })
  });

  assert.equal((await request('/admin/api/carousel')).status, 401);
  const page = await request('/admin/plans', { headers: { Authorization: auth } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /carousel-admin\.js/);
  assert.equal((await publish([slide], 'https://other.invalid')).status, 403);
  assert.equal((await publish([slide, slide, slide, slide])).status, 200);
  const { slides } = await (await request('/portal-carousel')).json();
  assert.equal(slides.length, 4);
  assert.equal(slides[0].seconds, 6);
  assert.equal('media' in slides[0], false);
  const url = '/portal-carousel/' + slides[0].id;
  const range = await request(url, { headers: { Range: 'bytes=0-3' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-type'), 'video/mp4');
  assert.equal(await range.text(), '1234');
  assert.equal(await (await request(url + '/cover')).text(), atob(cover));
  assert.equal((await publish([{ ...slide, cover: null }])).status, 400);
  assert.equal((await (await request('/portal-carousel')).json()).slides.length, 4);
  assert.equal((await publish([])).status, 200);
  assert.equal((await (await request('/portal-carousel')).json()).slides.length, 0);
});

test('host institucional Flash Wi-Fi entrega a LP na raiz e mantém assets relativos', async () => {
  const { env } = fixture();
  const requested = [];
  env.ASSETS = {
    async fetch(request) {
      requested.push(new URL(request.url).pathname);
      return new Response('site asset', { status: 200 });
    }
  };
  const root = await worker.fetch(new Request('https://flashwifi.sevenservicos-ap.com.br/'), env);
  assert.equal(root.status, 200);
  assert.equal(await root.text(), 'site asset');
  assert.equal(requested[0], '/site/');

  const css = await worker.fetch(new Request('https://flashwifi.sevenservicos-ap.com.br/site/styles.css'), env);
  assert.equal(css.status, 200);
  assert.equal(requested[1], '/site/styles.css');
});

test('host institucional Flash Wi-Fi não expõe rotas administrativas ou APIs', async () => {
  const { env } = fixture();
  let assetCalls = 0;
  env.ASSETS = { async fetch() { assetCalls++; return new Response('asset'); } };
  for (const path of ['/admin/', '/admin/api/starlink-costs', '/healthz', '/payments/orders', '/portal-carousel']) {
    const response = await worker.fetch(new Request('https://flashwifi.sevenservicos-ap.com.br' + path), env);
    assert.equal(response.status, 404, path);
  }
  assert.equal(assetCalls, 0);
});

test('host do captive portal mantém a raiz operacional sem rewrite institucional', async () => {
  const { env } = fixture();
  let requestedPath = null;
  env.ASSETS = {
    async fetch(request) {
      requestedPath = new URL(request.url).pathname;
      return new Response('portal', { status: 200 });
    }
  };
  const response = await worker.fetch(new Request('https://wifi.sevenservicos-ap.com.br/'), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'portal');
  assert.equal(requestedPath, '/');
});


test('Modo Evento reusa o login do admin, verifica origem e encaminha sem credenciais', async () => {
  const { env } = fixture();
  const origin = 'https://portal.invalid';
  const path = '/admin/events/';
  env.FLASH_ADMIN_PASSWORD = 'example-long-random-password-only-for-tests';
  const auth = 'Basic ' + Buffer.from('admin:' + env.FLASH_ADMIN_PASSWORD).toString('base64');
  const requests = [];
  const get = (route, headers = {}) => worker.fetch(new Request(origin + route, { headers }), env);
  assert.equal((await get(path, { Authorization: auth })).status, 404);
  env.EVENTS_ADMIN = { async fetch(req) {
    requests.push({ path: new URL(req.url).pathname, auth: req.headers.get('Authorization'),
      cookie: req.headers.get('Cookie'), origin: req.headers.get('Origin'),
      body: req.method === 'POST' ? await req.json() : null });
    return new Response(null, { status: 204 });
  } };
  assert.equal((await get(path)).status, 401);
  assert.equal(requests.length, 0);
  assert.match(await (await get('/admin/', { Authorization: auth })).text(), /href="\/admin\/events\/">Modo Evento/);
  assert.equal((await get(path, { Authorization: auth, Cookie: 'local=private' })).status, 204);
  const send = (requestOrigin) => worker.fetch(new Request(origin + path + 'bench-control', {
    method: 'POST', headers: { Authorization: auth, Origin: requestOrigin, 'Content-Type': 'application/json',
      'Sec-Fetch-Site': 'same-origin' }, body: JSON.stringify({ action: 'end' })
  }), env);
  assert.equal((await send('https://other.invalid')).status, 403);
  assert.equal((await send(origin)).status, 204);
  assert.deepEqual(requests,[
    { path, auth: null, cookie: null, origin: null, body: null },
    { path: path + 'bench-control', auth: null, cookie: null, origin, body: { action: 'end' } }
  ]);
});

test('preview de m?dia p?blica encaminha imagem do carrossel ao Worker de Eventos sem credenciais', async () => {
  const { env } = fixture();
  const eventId = 'd2d67b68-47f6-4a92-a650-cd003e901aed';
  const assetId = '03dceef5-ba4b-4574-973b-f778bad7c609';
  const requests = [];
  env.EVENTS_ADMIN = { async fetch(req) {
    requests.push(req);
    return new Response('image-bytes', { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
  } };
  const path = '/media/events/' + eventId + '/' + assetId;
  const response = await worker.fetch(new Request('https://flashwifi-api-homologacao.alberborges78.workers.dev' + path, {
    headers: { Authorization: 'Basic private', Cookie: 'private=1' }
  }), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(await response.text(), 'image-bytes');
  assert.equal(new URL(requests[0].url).pathname, path);
  assert.equal(requests[0].headers.get('Authorization'), null);
  assert.equal(requests[0].headers.get('Cookie'), null);
  assert.equal((await worker.fetch(new Request('https://hml.invalid' + path, { method: 'POST' }), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://hml.invalid/media/events/not-a-uuid/' + assetId), env)).status, 404);
});

test('entrada paga HML encaminha somente a API pública do evento', async () => {
  const { env } = fixture();
  const paid = 'https://flashwifi-api-homologacao.alberborges78.workers.dev';
  const portal = 'https://bancada-flashwifi.sevenservicos-ap.com.br';
  const sessionPath = '/fluxo-evento/00000000-0000-4000-8000-000000000001/session';
  const calls = [];
  const fetchRoute = (path, { base = paid, method = 'POST', ...init } = {}) =>
    worker.fetch(new Request(base + path, { method, ...init }), env);
  assert.equal((await fetchRoute('/fluxo-evento/atual')).status, 404);
  env.EVENTS_GUEST = { async fetch(req) {
    calls.push(req);
    return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': portal } });
  } };
  assert.equal((await fetchRoute('/fluxo-evento/atual', { base: 'https://wifi.sevenservicos-ap.com.br' })).status, 404);
  assert.equal((await fetchRoute('/fluxo-evento/device/events/single/claim')).status, 404);
  assert.equal((await fetchRoute('/fluxo-evento/atual', { method: 'GET' })).status, 405);
  assert.equal(calls.length, 0);
  const preflight = await fetchRoute(sessionPath, {
    method: 'OPTIONS',
    headers: { Origin: portal, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-event-session' }
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), portal);
  assert.equal(calls[0].headers.get('Access-Control-Request-Headers'), 'content-type,x-event-session');
  assert.equal((await fetchRoute(sessionPath, {
    body: JSON.stringify({ ip: '10.88.80.37' }),
    headers: { Origin: portal, 'Content-Type': 'application/json', 'X-Event-Session': 'token',
      Authorization: 'Bearer private', Cookie: 'private=1' }
  })).status, 204);
  const forwarded = calls[1];
  assert.equal(new URL(forwarded.url).origin, paid);
  assert.equal(forwarded.headers.get('Origin'), portal);
  assert.equal(forwarded.headers.get('X-Event-Session'), 'token');
  assert.equal(forwarded.headers.get('Authorization'), null);
  assert.equal(forwarded.headers.get('Cookie'), null);
  assert.deepEqual(await forwarded.json(), { ip: '10.88.80.37' });
});

test("credenciais anteriores em lista permitem rotacao gradual dos scripts RouterOS", async () => {
  const { env } = fixture();
  env.FLASH_DEVICE_TOKEN_PREVIOUS = " device-old-edge ,device-old-manual,, device-old-telemetry ";
  const ping = token => worker.fetch(new Request("https://portal.invalid/device/ping", {
    headers: token ? { Authorization: "Bearer " + token } : {}
  }), env);
  assert.equal((await ping("device-test")).status, 200);
  assert.equal((await ping("device-old-edge")).status, 200);
  assert.equal((await ping("device-old-manual")).status, 200);
  assert.equal((await ping("device-old-telemetry")).status, 200);
  assert.equal((await ping("wrong-device-token")).status, 401);
  assert.equal((await ping()).status, 401);
  env.FLASH_DEVICE_TOKEN_PREVIOUS = "device-test, device-old-edge";
  assert.equal((await ping("device-test")).status, 200);
  assert.equal((await ping("device-old-edge")).status, 200);
  assert.equal((await ping("device-old-manual")).status, 401);
});

test("telemetria preserva client_key durante a troca do token de dispositivo", async () => {
  const { db, env } = fixture();
  env.FLASH_DEVICE_TOKEN = "device-new-token";
  env.FLASH_DEVICE_TOKEN_PREVIOUS = "device-test";
  env.FLASH_TELEMETRY_HMAC_KEY = "stable-telemetry-key";
  const base = Math.floor(Date.now() / 30000) * 30 - 60;
  const mac = "11:22:33:44:55:66";
  const sample = (sequence, uptime) => ({
    sequence, uptime_seconds: uptime, download_bytes: 100, upload_bytes: 50,
    router: { name: "FLASH-WIFI" }, access_points: [],
    clients: [{ name: "Teste", ip: "10.88.50.20", mac, access: "portal" }]
  });
  const send = (token, sequence, uptime) => worker.fetch(new Request("https://portal.invalid/device/telemetry", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(sample(sequence, uptime))
  }), env);
  assert.equal((await send("device-test", base, 100)).status, 200);
  assert.equal((await send("device-new-token", base + 30, 130)).status, 200);
  const snapshots = db.prepare("SELECT snapshot FROM dashboard_telemetry ORDER BY slot").all();
  assert.equal(snapshots.length, 2);
  const firstKey = JSON.parse(snapshots[0].snapshot).clients[0].client_key;
  const secondKey = JSON.parse(snapshots[1].snapshot).clients[0].client_key;
  assert.ok(firstKey);
  assert.equal(secondKey, firstKey);
});

function deviceCall(env, token, path, body) {
  return worker.fetch(new Request("https://portal.invalid/device/" + path, {
    method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }), env);
}

for (const [index, name] of ["edge", "manual", "telemetry"].entries()) {
  test("flashwifi-" + name + " autentica individualmente e perde acesso ao sair da lista", async () => {
    const { env } = fixture();
    const tokens = Array.from({ length: 3 }, () => crypto.randomUUID());
    env.FLASH_DEVICE_TOKEN_PREVIOUS = tokens.join(", ");
    const token = tokens[index];
    assert.equal((await deviceCall(env, token, "ping")).status, 200);
    const route = ["queue", "manual-queue", "telemetry"][index];
    const call = () => deviceCall(env, token, route, index === 2 ? {
      sequence: Math.floor(Date.now()/1000), router: {}, clients: [], access_points: [],
      uptime_seconds: 1, download_bytes: 0, upload_bytes: 0
    } : undefined);
    assert.equal((await call()).status, 200);
    env.FLASH_DEVICE_TOKEN_PREVIOUS = tokens.filter(t => t !== token).join(",");
    assert.equal((await call()).status, 401);
  });
}

test("HMAC preserva o vetor histórico do fallback e falha sem chave efetiva", async () => {
  const { db, env } = fixture();
  const original = env.FLASH_DEVICE_TOKEN;
  const legacy = crypto.randomUUID();
  env.FLASH_DEVICE_TOKEN_PREVIOUS = legacy;
  const mac = "AA:BB:CC:DD:EE:FF";
  const base = Math.floor(Date.now()/30000)*30 - 60;
  const send = sequence => deviceCall(env, legacy, "telemetry", {
    sequence, router: {}, clients: [{ mac }], access_points: [],
    uptime_seconds: 10, download_bytes: 0, upload_bytes: 0
  });
  assert.equal((await send(base)).status, 200);
  env.FLASH_TELEMETRY_HMAC_KEY = original;
  env.FLASH_DEVICE_TOKEN = crypto.randomUUID();
  assert.equal((await send(base+30)).status, 200);
  delete env.FLASH_DEVICE_TOKEN;
  delete env.FLASH_TELEMETRY_HMAC_KEY;
  assert.equal((await send(base+60)).status, 503);
  const rows = db.prepare("SELECT snapshot FROM dashboard_telemetry").all();
  assert.equal(rows.length, 2);
  const ref = createHmac("sha256", original).update("manual-access:FLASH-WIFI:" + mac).digest("hex").slice(0,32);
  for (const row of rows) assert.ok(JSON.parse(row.snapshot).clients[0].client_key.replaceAll("-", "") === ref);
});

test("ACK pago reverte falha de gravação e aceita nova tentativa sem duplicar", async () => {
  const { db, env } = fixture();
  db.exec(`INSERT INTO device_queue (id,order_id,client_id,duration_seconds)
    VALUES ('q','${orderId}','AA:BB:CC:DD:EE:FF',600);
    CREATE TRIGGER fail_grant BEFORE INSERT ON access_grants
    WHEN (SELECT COUNT(*) FROM webhook_events)=0 BEGIN SELECT RAISE(ABORT,'test'); END;`);
  const call = (route, body) => deviceCall(env, env.FLASH_DEVICE_TOKEN, route, body);
  const { item } = await (await call("queue")).json();
  const ack = () => call("ack", { id: item.id, claim_token: item.claim_token, success: true });
  assert.equal((await ack()).status, 500);
  assert.equal(db.prepare("SELECT status FROM device_queue").get().status, "claimed");
  db.exec("INSERT INTO webhook_events(provider_event_id) VALUES ('test')");
  assert.equal((await ack()).status, 200);
  assert.equal((await ack()).status, 200);
  assert.equal(db.prepare("SELECT count(*) n FROM access_grants").get().n, 1);
});

test("manual rejeita ACK contraditório, expira e repete remoção", async () => {
  const { db, env } = fixture();
  db.exec(`INSERT INTO manual_access(id,device,client_key,mac,ip,name,reason,duration,operator,created_at,status)
    VALUES ('${orderId}','FLASH-WIFI','x','AA:BB:CC:DD:EE:FF','192.0.2.1','','',600,'admin',unixepoch(),'pending')`);
  const claim = async () => (await (await deviceCall(env, env.FLASH_DEVICE_TOKEN, "manual-queue")).json()).item;
  const ack = (item, result, expires_at) => deviceCall(env, env.FLASH_DEVICE_TOKEN, "manual-ack",
    { id: item.id, claim: item.claim, result, expires_at });
  const item = await claim();
  const end = Math.floor(Date.now()/1000)+500;
  assert.equal((await ack(item,"applied",end)).status,200);
  assert.equal((await ack(item,"applied",end)).status,200);
  assert.equal((await ack(item,"applied",end+1)).status,409);
  assert.equal((await ack(item,"skipped")).status,409);
  db.exec("UPDATE manual_access SET expires_at=unixepoch()-1");
  const revoke = await claim();
  assert.equal(revoke.status,"revoking");
  assert.equal((await ack(revoke,"removed")).status,200);
  assert.equal((await ack(revoke,"removed")).status,200);
  assert.equal(db.prepare("SELECT status FROM manual_access").get().status,"expired");
});

test("fila paga troca claim vencido, rejeita ACK antigo e para na quinta tentativa", async () => {
  const { db, env } = fixture();
  db.exec(`INSERT INTO device_queue (id,order_id,client_id,duration_seconds)
    VALUES ('q','${orderId}','AA:BB:CC:DD:EE:FF',600)`);
  const call = (route, body) => deviceCall(env, env.FLASH_DEVICE_TOKEN, route, body);
  const next = async () => (await (await call("queue")).json()).item;
  const first = await next();
  assert.equal(await next(), null);
  const expire = () => db.exec("UPDATE device_queue SET claimed_at=datetime('now','-3 minutes')");
  for (let i=2; i<=5; i++) {
    expire();
    assert.equal((await next()).attempts, i);
    assert.equal((await call("ack", { id:first.id, claim_token:first.claim_token, success:true })).status,409);
  }
  expire();
  assert.equal(await next(), null);
  assert.equal(db.prepare("SELECT last_error FROM device_queue").get().last_error,"claim_expired_max_attempts");
  assert.equal(db.prepare("SELECT count(*) n FROM access_grants").get().n,0);
});

test("ACK negativo repetido conserva pedido pago pendente e rejeita sucesso conflitante", async () => {
  const { db, env } = fixture();
  db.exec(`INSERT INTO device_queue (id,order_id,client_id,duration_seconds)
    VALUES ('q','${orderId}','AA:BB:CC:DD:EE:FF',600)`);
  const { item } = await (await deviceCall(env, env.FLASH_DEVICE_TOKEN,"queue")).json();
  const ack = success => deviceCall(env, env.FLASH_DEVICE_TOKEN,"ack",
    {id:item.id,claim_token:item.claim_token,success});
  assert.equal((await ack(false)).status,200);
  assert.equal((await ack(false)).status,200);
  assert.equal((await ack(true)).status,409);
  assert.equal(db.prepare("SELECT status FROM orders").get().status,"paid_access_pending");
});

const hmlOrigin = 'https://flashwifi-api-homologacao.alberborges78.workers.dev';
const modeSchema = readFileSync(new URL('./modalidade-hml.sql', import.meta.url), 'utf8');

function setupMode({ db, env }) {
  db.exec(modeSchema);
  env.FLASH_MODE_CONTROL = 'exclusive';
  env.FLASH_ADMIN_PASSWORD = 'fixture-mode-administrator-password';
  env.EVENTS_EDGE = { fetch: async () => Response.json({ ready: true }) };
  const send = (path, body, authorization) => worker.fetch(new Request(hmlOrigin + path, {
    method: body ? 'POST' : 'GET',
    headers: { Origin: hmlOrigin, 'Sec-Fetch-Site': 'same-origin',
      'Content-Type': 'application/json', Authorization: authorization },
    body: body ? JSON.stringify(body) : undefined
  }), env);
  const admin = (path, body) => send('/admin/api/' + path, body, 'Basic ' + btoa('admin:' + env.FLASH_ADMIN_PASSWORD));
  const device = (path, body) => send('/device/' + path, body, 'Bearer ' + env.FLASH_DEVICE_TOKEN);
  return {
    mode: (mode, revision) => admin('mode', { mode, revision }),
    manual: body => admin('manual-access', body),
    device,
    pollManual: async () => (await (await device('manual-queue')).json()).item
  };
}

test('HML recovery authenticated and admitted only in Event mode', async t => {
  const f = fixture();
  t.after(() => f.db.close());
  const h = setupMode(f);
  const body = {id:'fixture',claim:'fixture-claim'};
  const path = 'recover?source=event';
  const credential = 'recovery-fixture-separate-from-device-token';
  f.env.FLASH_EVENT_RECOVERY_TOKEN = credential;
  const recover = (route=path, payload=body, token=credential, method='POST', origin=hmlOrigin) => worker.fetch(new Request(origin+'/device/'+route,{
    method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:method==='POST'?JSON.stringify(payload):undefined
  }),f.env);
  let requests = 0;
  assert.equal((await recover()).status,409);
  assert.equal((await h.mode('event',0)).status,200);
  assert.equal((await h.mode('event',1)).status,200);
  f.env.EVENTS_EDGE.fetch = async request => {
    requests++;
    assert.equal(new URL(request.url).pathname,'/device/events/recover');
    assert.equal(request.headers.has('authorization'),false);
    assert.deepEqual(await request.json(),body);
    return Response.json({job:null});
  };
  assert.equal((await recover()).status,200);
  assert.equal((await recover(path,body,credential,'GET')).status,405);
  assert.equal((await recover('recover')).status,404);
  assert.equal((await worker.fetch(new Request(hmlOrigin+'/device/'+path,{method:'POST',body:'{}'}),f.env)).status,401);
  assert.equal((await recover(path,body,credential,'POST','https://example.invalid')).status,404);
  assert.equal((await recover(path,body,f.env.FLASH_DEVICE_TOKEN)).status,401);
  f.env.FLASH_DEVICE_TOKEN_PREVIOUS = credential;
  assert.equal((await recover()).status,401);
  delete f.env.FLASH_DEVICE_TOKEN_PREVIOUS;
  f.db.exec("UPDATE flash_mode SET mode='drain-event'");
  assert.equal((await recover()).status,409);
  assert.equal(requests,1);
});

test('HML valida recuperação antes de ocupar o coordenador e reserva somente pedidos válidos', async t => {
  const f = fixture();
  t.after(() => f.db.close());
  setupMode(f);
  f.db.exec("UPDATE flash_mode SET mode='event'");
  const key='fixture-hml-recovery-independent-token';
  f.env.FLASH_EVENT_RECOVERY_TOKEN=key;
  const busy=()=>f.db.prepare('SELECT busy FROM flash_mode WHERE id=1').get().busy;
  const data={id:'fixture',claim:'claim-fixture',nonce:'nonce-fixture'};
  let bindingCalls=0;
  f.env.EVENTS_EDGE.fetch=async request=>{
    ++bindingCalls;
    assert.equal(busy(),1);
    assert.deepEqual(await request.json(),data);
    assert.equal(new URL(request.url).pathname,'/device/events/permit');
    return Response.json({permit:null});
  };
  const send=body=>worker.fetch(new Request(hmlOrigin+'/device/permit?source=event',{
    method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body,duplex:'half'
  }),f.env);
  assert.equal((await send(JSON.stringify(data).padEnd(513))).status,400);
  const payload=new TextEncoder().encode(JSON.stringify(data));
  const body=new ReadableStream({start(controller){
    setTimeout(()=>{assert.equal(busy(),0);controller.enqueue(payload);controller.close();},10);
  }});
  assert.equal((await send(body)).status,200);
  assert.equal(busy(),0);
  assert.equal(bindingCalls,1);
  f.env.EVENTS_EDGE.fetch=async request=>{
    const url=new URL(request.url);
    return Response.json({path:url.pathname+url.search});
  };
  const device=path=>worker.fetch(new Request(hmlOrigin+'/device/'+path,{
    method:'POST',headers:{Authorization:'Bearer '+f.env.FLASH_DEVICE_TOKEN,'Content-Type':'application/json'},body:'{}'
  }),f.env).then(response=>response.json());
  assert.equal((await device('queue?source=event')).path,'/device/events/maintenance');
  assert.equal((await device('queue?source=event&replay=1')).path,'/device/events/claim?replay=1');
  assert.equal((await device('ack?source=event')).path,'/device/events/ack?strict=1');
});

test('executor dedicado autentica fila, ACK e modalidade sem acesso às rotas comerciais', async t => {
  const f = fixture();
  t.after(() => f.db.close());
  setupMode(f);
  const queue = 'fixture-only-event-queue-token-32';
  const recovery = 'fixture-only-event-recovery-token';
  const router = 'rb750r2-TESTBOARD';
  Object.assign(f.env, {
    FLASH_EVENT_EXECUTOR: 'dedicated',
    FLASH_EVENT_QUEUE_TOKEN: queue,
    FLASH_EVENT_RECOVERY_TOKEN: recovery,
    FLASH_DEVICE_ID_SOURCE: 'routerboard',
    EVENT_DEVICE_ID: router,
    FLASH_DEVICE_TOKEN_PREVIOUS: 'fixture-retired-commercial-device-token'
  });
  const paths = [];
  f.env.EVENTS_EDGE.fetch = async request => {
    assert.equal(request.headers.has('Authorization'), false);
    assert.equal(request.headers.has('X-Flash-Router-ID'), false);
    const url = new URL(request.url);
    paths.push(url.pathname + url.search);
    return Response.json({ job: null });
  };
  f.db.exec(`INSERT INTO device_queue (id,order_id,client_id,duration_seconds)
    VALUES ('untouched','${orderId}','AA:BB:CC:DD:EE:FF',600)`);
  const hit = (path, { token = queue, method = 'POST', board = router, origin = hmlOrigin, body = {} } = {}) =>
    worker.fetch(new Request(origin + '/device/' + path, {
      method,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Flash-Router-ID': board },
      body: method === 'POST' ? JSON.stringify(body) : undefined
    }), f.env);
  const poll = 'queue?source=event&replay=1';
  const ack = 'ack?source=event';
  const mode = 'event-mode?source=event';
  const recover = 'recover?source=event';
  const permit = 'permit?source=event';
  const jobIdentity = { id: 'fixture', claim: 'fixture-claim' };
  for (const path of [poll, ack]) {
    for (const token of [f.env.FLASH_DEVICE_TOKEN, f.env.FLASH_DEVICE_TOKEN_PREVIOUS, recovery, 'invalid']) {
      assert.equal((await hit(path, { token })).status, 401);
    }
    assert.equal((await hit(path, { board: 'rb750r2-OTHERBOARD' })).status, 401);
    assert.equal((await hit(path, { method: 'GET' })).status, 405);
    assert.equal((await hit(path, { origin: 'https://flashwifi-api.alberborges78.workers.dev' })).status, 404);
  }
  for (const path of ['queue', 'ack', 'manual-queue', 'manual-ack', 'telemetry', 'ping']) {
    assert.equal((await hit(path, { method: /queue|ping/.test(path) ? 'GET' : 'POST' })).status, 401);
  }
  assert.equal((await hit('queue?source=event&binding=claim')).status, 404);
  assert.equal((await hit('queue?source=event&source=paid')).status, 404);
  assert.equal((await hit(mode, { method: 'GET', token: recovery })).status, 401);
  const modeRead = await hit(mode, { method: 'GET' });
  assert.equal(modeRead.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await modeRead.json(), { mode: 'paid' });
  assert.equal((await hit(poll)).status, 409);
  assert.deepEqual(paths, []);
  assert.equal(f.db.prepare("SELECT status FROM device_queue WHERE id='untouched'").get().status, 'pending');
  assert.equal(f.db.prepare("SELECT busy FROM flash_mode").get().busy, 0);

  f.db.exec("UPDATE flash_mode SET mode='event'");
  assert.equal((await hit(poll)).status, 200);
  assert.equal((await hit(ack, { body: { ...jobIdentity, result: 'applied' } })).status, 200);
  assert.equal((await hit(permit, { body: { ...jobIdentity, nonce: 'fixture-nonce' } })).status, 401);
  assert.equal((await hit(recover, { token: recovery, body: jobIdentity })).status, 200);
  assert.equal((await hit(permit, { token: recovery, body: { ...jobIdentity, nonce: 'fixture-nonce' } })).status, 200);

  f.db.exec("UPDATE flash_mode SET mode='drain-event'");
  assert.equal((await hit(recover, { token: recovery, body: jobIdentity })).status, 409);
  assert.equal((await hit(recover, { token: recovery, body: {
    orphan: true, id: 'fixture', mac: '02:00:00:00:00:01', ip: '10.88.80.21', expires_at: 1900000000
  } })).status, 200);
  assert.equal((await hit(poll)).status, 200);
  assert.equal((await hit(ack, { body: { ...jobIdentity, result: 'removed' } })).status, 200);
  assert.deepEqual(paths, [
    '/device/events/claim?replay=1', '/device/events/ack?strict=1', '/device/events/recover', '/device/events/permit',
    '/device/events/recover', '/device/events/maintenance', '/device/events/ack?strict=1'
  ]);
  f.env.FLASH_EVENT_QUEUE_TOKEN = recovery;
  assert.equal((await hit(ack, { token: recovery })).status, 401);
  assert.equal((await hit(recover, { token: recovery, body: jobIdentity })).status, 401);
  f.env.FLASH_EVENT_QUEUE_TOKEN = queue;
  f.env.FLASH_DEVICE_TOKEN_PREVIOUS = queue;
  assert.equal((await hit(mode, { method: 'GET' })).status, 401);
  delete f.env.FLASH_EVENT_QUEUE_TOKEN;
  assert.equal((await hit(poll, { token: f.env.FLASH_DEVICE_TOKEN })).status, 401);
});

test('executor dedicado percorre a fila real, revalida recuperação e drena dois dispositivos', async t => {
  const f = fixture();
  const events = new DatabaseSync(':memory:');
  t.after(() => { events.close(); f.db.close(); });
  const hml = setupMode(f);
  f.db.exec("UPDATE flash_mode SET mode='event',revision=2");
  for (const file of ['eventos.sql', 'admin-eventos.sql', 'convidados.sql', 'fluxo-unico.sql']) {
    events.exec(readFileSync(new URL('./event-preview/nuvem/' + file, import.meta.url), 'utf8'));
  }
  const device = 'rb750r2-TESTBOARD';
  const queueKey = 'fixture-event-queue-token-independent';
  const recoveryKey = 'fixture-event-recovery-token-independent';
  const edgeEnv = { EVENT_DB: sqliteBinding(events), EVENT_DEVICE_ID: device, EVENT_SHARED_EDGE: 'true' };
  let epoch = 110;
  Object.assign(f.env, {
    FLASH_EVENT_EXECUTOR: 'dedicated',
    FLASH_EVENT_QUEUE_TOKEN: queueKey,
    FLASH_EVENT_RECOVERY_TOKEN: recoveryKey,
    FLASH_DEVICE_ID_SOURCE: 'routerboard',
    EVENT_DEVICE_ID: device,
    EVENTS_EDGE: { fetch: request => sharedEdge(request, edgeEnv, epoch) }
  });
  const call = (endpoint, data = {}, key = queueKey) => worker.fetch(new Request(
    hmlOrigin + '/device/' + endpoint + '?source=event' + (endpoint === 'queue' ? '&replay=1' : ''), {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'X-Flash-Router-ID': device },
      body: JSON.stringify(data)
    }), f.env);
  const job = async () => {
    const response = await call('queue');
    assert.equal(response.status, 200);
    return (await response.json()).job;
  };
  const permit = ({ id, claim }, nonce) => call('permit', { id, claim, nonce }, recoveryKey);
  const ack = ({ id, claim }, result) => call('ack', { id, claim, result });
  const event = 'evento-fixture';
  await createEvent(edgeEnv.EVENT_DB, { id: event, device, startsAt: 100, endsAt: 200 }, 100);
  for (const [id, suffix] of [['convidado-a', '01'], ['convidado-b', '02']]) {
    assert.equal((await enqueueVerified(edgeEnv.EVENT_DB, {
      id, event, device, mac: '02:00:00:00:00:' + suffix, ip: '10.88.80.2' + suffix.at(-1)
    }, epoch)).state, 'pending');
  }
  const first = await job();
  assert.deepEqual(await job(), first, 'replay devolve a reserva inicial existente');
  assert.equal((await ack(first, 'applied')).status, 409, 'concessão estrita exige permit');
  assert.equal((await permit(first, 'permit-a')).status, 200);
  assert.equal((await permit(first, 'permit-concorrente')).status, 409);
  assert.equal((await ack(first, 'applied')).status, 200);
  assert.equal((await ack(first, 'applied')).status, 200, 'perda de resposta do ACK é idempotente');

  epoch = 115;
  const recover = () => call('recover', { id: first.id, claim: first.claim }, recoveryKey);
  const recovered = (await (await recover()).json()).job;
  assert.equal(recovered.id, first.id);
  assert.notEqual(recovered.claim, first.claim);
  assert.deepEqual((await (await recover()).json()).job, recovered, 'replay após reinício mantém claim');
  assert.equal(recovered.expires_at, first.expires_at);
  assert.equal((await permit(recovered, 'permit-recuperado')).status, 200);
  assert.equal((await ack(recovered, 'applied')).status, 200);
  const second = await job();
  assert.equal(second.id, 'convidado-b');
  assert.equal((await permit(second, 'permit-b')).status, 200);
  assert.equal((await ack(second, 'applied')).status, 200);
  assert.equal(events.prepare("SELECT count(*) AS n FROM event_cloud_sessions WHERE state='active'").get().n, 2);

  epoch = 120;
  await updateEvent(edgeEnv.EVENT_DB, { id: event, device, state: 'ended' }, epoch);
  assert.equal((await hml.mode('paid', 2)).status, 200);
  const blocked = await hml.mode('paid', 3);
  assert.equal((await blocked.json()).error, 'event_sessions_open');
  assert.equal((await recover()).status, 409);
  const revoked = new Set();
  for (let index = 0; index < 2; index++) {
    const remove = await job();
    assert.equal(remove.action, 'revoke');
    revoked.add(remove.id);
    assert.equal((await ack(remove, 'removed')).status, 200);
    assert.equal((await ack(remove, 'removed')).status, 200);
  }
  assert.deepEqual([...revoked].sort(), [first.id, second.id].sort());
  assert.equal(await job(), null);
  const switched = await hml.mode('paid', 3);
  assert.deepEqual(await switched.json(), { mode: 'paid', revision: 4, busy: 0 });
  assert.equal((await call('queue')).status, 409);
  assert.equal(events.prepare("SELECT count(*) AS n FROM event_cloud_sessions WHERE state='closed'").get().n, 2);
});

function setupBBProfile(f) {
  setupMode(f);
  const unused = { fetch() { assert.fail('unexpected binding call'); } };
  Object.assign(f.env, { EVENTS_ADMIN: unused, EVENTS_GUEST: unused, BB_MTLS: unused });
}

test('perfil BB completo cria Pix pelo relay, confirma durante drain e materializa uma vez em Pago', async t => {
  const f = relayFixture();
  t.after(() => f.db.close());
  setupBBProfile(f);
  const post = (path, body) => hmlWorker.fetch(new Request('https://portal.invalid/payments/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': orderId },
    body: JSON.stringify({ client_id: 'AA:BB:CC:DD:EE:FF', session_id: orderId, ...body })
  }), f.env);
  assert.equal((await post('session')).status, 200);
  const order = await post('orders', { plan_id: '1h', payer_email: 'fixture@example.com', privacy_notice_acknowledged: true });
  assert.equal(order.status, 200);
  assert.equal((await order.json()).qr_code, 'relay-qr');
  const charge = f.charges.get(f.txid);
  charge.status = 'CONCLUIDA';
  charge.pix = [{txid:f.txid,valor:'5.00',endToEndId:'bank-receipt'}];
  f.db.exec("UPDATE flash_mode SET mode='drain-paid'");
  await hmlWorker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 0);
  f.db.exec("UPDATE flash_mode SET mode='paid'");
  await hmlWorker.scheduled({}, f.env);
  await hmlWorker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM device_queue').get().n, 1);
  assert.equal(f.relayCreations(), 1);
});

for (const missing of ['FLASH_MODE_CONTROL', 'EVENTS_EDGE', 'EVENTS_GUEST', 'EVENTS_ADMIN', 'DB', 'BB_MTLS', 'all']) {
  test(`perfil BB sem ${missing} bloqueia HTTP e cron antes de consultar D1`, async t => {
    const f = relayFixture();
    t.after(() => f.db.close());
    setupBBProfile(f);
    const db = { prepare() { assert.fail('unexpected D1 query'); }, batch() { assert.fail('unexpected D1 batch'); } };
    f.env.DB = db;
    for (const key of missing === 'all' ? ['FLASH_MODE_CONTROL', 'EVENTS_EDGE', 'EVENTS_GUEST', 'EVENTS_ADMIN'] : [missing]) {
      delete f.env[key];
    }
    const log = t.mock.method(console, 'error', () => {});
    const result = await hmlWorker.fetch(new Request(hmlOrigin + '/payments/session', { method: 'POST' }), f.env);
    assert.equal(result.status, 503);
    assert.deepEqual(await result.json(), { error: 'mode_unavailable' });
    await assert.rejects(hmlWorker.scheduled({}, f.env), /HML configuration invalid/);
    assert.equal(log.mock.callCount(), 2);
    assert.match(log.mock.calls[0].arguments.join(' '), new RegExp(missing === 'all' ? 'FLASH_MODE_CONTROL.*EVENTS_EDGE.*EVENTS_GUEST.*EVENTS_ADMIN' : missing));
  });
}

function insertManual(db, status, fields = {}) {
  const id = crypto.randomUUID();
  const clientKey = crypto.randomUUID();
  const mac = fields.mac ?? 'AA:BB:CC:DD:EE:FF';
  db.prepare(`INSERT INTO manual_access
    (id,device,client_key,mac,ip,name,reason,duration,operator,created_at,status,expires_at,claim,claimed_at)
    VALUES (?,'FLASH-WIFI',?,?,'192.0.2.1','','',600,'admin',unixepoch(),?,?,?,?)`)
    .run(id, clientKey, mac, status, fields.expiresAt ?? null, fields.claim ?? null, fields.claimedAt ?? null);
  return { id, clientKey, mac };
}

test('HML manual: criação e claim só em Pago, com encerramento e revogação durante Eventos e drenagens', async () => {
  const f = fixture();
  const h = setupMode(f);
  const route = 'manual-ack';
  const mac = 'AA:BB:CC:DD:EE:FF';
  const sample = {
    sequence: Math.floor(Date.now() / 1000), uptime_seconds: 120, download_bytes: 0, upload_bytes: 0,
    router: {}, access_points: [], clients: [{ mac, ip: '192.0.2.1', access: 'portal' }]
  };
  assert.equal((await h.device('telemetry', sample)).status, 200);
  const clientKey = JSON.parse(f.db.prepare('SELECT snapshot FROM dashboard_telemetry').get().snapshot).clients[0].client_key;
  const grant = { id: crypto.randomUUID(), client_key: clientKey, action: 'grant', duration: 600, reason: 'Bancada' };
  const requests = await Promise.all([h.manual(grant), h.manual(grant)]);
  assert.deepEqual(requests.map(response => response.status), [202, 202]);
  const claims = (await Promise.all([h.pollManual(), h.pollManual()])).filter(Boolean);
  assert.equal(claims.length, 1);
  const [claim] = claims;
  assert.equal(claim.id, grant.id);
  assert.equal((await h.mode('event', 0)).status, 200);
  assert.equal(await h.pollManual(), null);
  assert.equal((await (await h.mode('event', 1)).json()).error, 'manual_access_open');
  const ack = { id: claim.id, claim: claim.claim, result: 'applied', expires_at: claim.expires_at - 30 };
  assert.equal((await h.device(route, ack)).status, 200);
  assert.equal((await h.device(route, ack)).status, 200);
  assert.equal((await h.manual({ id: grant.id, action: 'end' })).status, 202);
  assert.equal((await (await h.mode('event', 1)).json()).error, 'manual_access_open');
  const revoke = await h.pollManual();
  assert.equal(revoke.status, 'revoking');
  const removed = { id: revoke.id, claim: revoke.claim, result: 'removed' };
  assert.equal((await h.device(route, removed)).status, 200);
  assert.equal((await h.device(route, removed)).status, 200);
  const next = { ...grant, id: crypto.randomUUID() };
  assert.equal((await h.manual(next)).status, 409);
  assert.equal((await h.mode('event', 1)).status, 200);
  assert.equal((await h.manual(next)).status, 409);
  // Pre-migration rows still allow cleanup, even with a missing Event binding.
  const leftover = insertManual(f.db, 'active');
  const pending = insertManual(f.db, 'pending', { mac: 'AA:BB:CC:DD:EE:01' });
  assert.equal(await h.pollManual(), null);
  delete f.env.EVENTS_EDGE;
  f.db.exec('ALTER TABLE flash_mode RENAME TO offline_mode');
  assert.equal((await h.manual({ id: leftover.id, action: 'end' })).status, 202);
  const cut = await h.pollManual();
  assert.equal(cut.id, leftover.id);
  assert.equal((await h.device(route, { id: cut.id, claim: cut.claim, result: 'removed' })).status, 200);
  assert.equal(await h.pollManual(), null);
  assert.equal((await h.manual({ id: pending.id, action: 'end' })).status, 202);
  assert.equal((await h.manual(next)).status, 503);
  f.db.exec('ALTER TABLE offline_mode RENAME TO flash_mode');
  f.env.EVENTS_EDGE = { fetch: async () => Response.json({ ready: true }) };
  assert.equal((await h.mode('paid', 2)).status, 200);
  assert.equal((await h.manual(next)).status, 409);
  assert.equal(await h.pollManual(), null);
  assert.equal((await h.mode('paid', 3)).status, 200);
  assert.equal((await h.manual(next)).status, 202);
  assert.equal((await h.pollManual()).id, next.id);
});

test('HML manual: perda de ACK de concessão vira revogação em drain-paid, com prioridade e repetição segura', async () => {
  const f = fixture();
  const h = setupMode(f);
  const grant = insertManual(f.db, 'pending');
  const first = await h.pollManual();
  assert.equal(first.id, grant.id);
  const pending = insertManual(f.db, 'pending', { mac: 'AA:BB:CC:DD:EE:01' });
  assert.equal((await h.mode('event', 0)).status, 200);
  assert.equal(await h.pollManual(), null);
  assert.equal((await h.mode('event', 1)).status, 409);
  f.db.prepare('UPDATE manual_access SET claimed_at=unixepoch()-31 WHERE id=?').run(first.id);
  const cuts = (await Promise.all([h.pollManual(), h.pollManual()])).filter(Boolean);
  assert.equal(cuts.length, 1);
  const [cut] = cuts;
  assert.equal(cut.id, grant.id);
  assert.equal(cut.status, 'revoking');
  assert.equal((await h.device('manual-ack', {
    id: first.id, claim: first.claim, result: 'applied', expires_at: first.expires_at - 30
  })).status, 409);
  f.db.prepare('UPDATE manual_access SET claimed_at=unixepoch()-31 WHERE id=?').run(cut.id);
  const retry = await h.pollManual();
  assert.equal(retry.id, cut.id);
  assert.notEqual(retry.claim, cut.claim);
  const ack = { id: retry.id, claim: retry.claim, result: 'removed' };
  assert.equal((await h.device('manual-ack', ack)).status, 200);
  assert.equal((await h.device('manual-ack', ack)).status, 200);
  assert.equal((await h.mode('event', 1)).status, 200);
  assert.equal(await h.pollManual(), null);
  assert.equal(f.db.prepare('SELECT status FROM manual_access WHERE id=?').get(pending.id).status, 'pending');
});

test('HML manual: encerramento concorrente com readiness exige ACK antes de entrar em Eventos', async () => {
  const f = fixture();
  const h = setupMode(f);
  const active = insertManual(f.db, 'active', { expiresAt: Math.floor(Date.now() / 1000) + 600 });
  assert.equal((await h.mode('event', 0)).status, 200);
  f.env.EVENTS_EDGE.fetch = async () => {
    assert.equal((await h.manual({ id: active.id, action: 'end' })).status, 202);
    return Response.json({ ready: true });
  };
  const raced = await h.mode('event', 1);
  assert.equal(raced.status, 409);
  assert.equal((await raced.json()).error, 'stale_or_busy');
  assert.equal(f.db.prepare('SELECT mode FROM flash_mode').get().mode, 'drain-paid');
  assert.equal(f.db.prepare("SELECT result FROM flash_mode_audit WHERE requested_revision=1").get().result, 'stale_or_busy');
  const cut = await h.pollManual();
  assert.equal(cut.id, active.id);
  assert.equal(cut.status, 'revoking');
  assert.equal((await h.device('manual-ack', { id: cut.id, claim: cut.claim, result: 'removed' })).status, 200);
  f.env.EVENTS_EDGE.fetch = async () => Response.json({ ready: true });
  assert.equal((await h.mode('event', 1)).status, 200);
});

test('HML Pix: confirma em Eventos, reabre o banco e retoma em Pago com um único claim e grant', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'flashwifi-hml-'));
  const file = join(dir, 'paid.sqlite');
  let db = new DatabaseSync(file);
  t.after(() => { if (db.isOpen) db.close(); unlinkSync(file); rmdirSync(dir); });
  const f = fixture(db);
  const h = setupMode(f);
  const verifySchema = readFileSync(new URL('./recuperacao-pago-001.sql', import.meta.url), 'utf8');
  db.exec(verifySchema);
  f.env.FLASH_GUEST_VERIFY_RECOVERY = 'v1';
  assert.equal((await h.mode('event', 0)).status, 200);
  assert.equal((await h.mode('event', 1)).status, 200);
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json(approvedOrder()));
  const confirmations = await Promise.all([
    worker.fetch(webhook(), f.env), worker.fetch(reconciliationRequest(), f.env), worker.scheduled({}, f.env)
  ]);
  assert.deepEqual(confirmations.slice(0, 2).map(r => r.status), [200, 200]);
  const initial = db.prepare('SELECT status,confirmed_at FROM payments').get();
  assert.equal(initial.status, 'confirmed');
  assert.ok(initial.confirmed_at);
  assert.equal(db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
  assert.equal((await (await h.device('queue')).json()).item, null);
  db.close();
  db = new DatabaseSync(file);
  f.env.DB = sqliteBinding(db);
  db.exec(modeSchema);
  assert.equal(db.prepare("SELECT count(*) AS n FROM flash_mode_audit WHERE result='applied'").get().n, 2);
  assert.equal((await h.mode('paid', 2)).status, 200);
  await worker.scheduled({}, f.env);
  assert.equal(db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
  assert.equal((await h.mode('paid', 3)).status, 200);
  const calls = provider.mock.callCount();
  await Promise.all([worker.scheduled({}, f.env), worker.scheduled({}, f.env), worker.fetch(reconciliationRequest(), f.env)]);
  assert.equal(provider.mock.callCount(), calls);
  const queue = async () => (await (await h.device('queue')).json()).item;
  const [item] = (await Promise.all([queue(), queue()])).filter(Boolean);
  assert.equal(item.order_id, orderId);
  assert.equal(db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 1);
  assert.equal((await h.mode('event', 4)).status, 200);
  db.exec("UPDATE device_queue SET claimed_at=datetime('now','-3 minutes')");
  assert.equal(await queue(), null);
  assert.equal((await (await h.mode('event', 5)).json()).error, 'paid_ack_pending');
  const ack = { id: item.id, claim_token: item.claim_token, success: true };
  assert.equal((await h.device('ack', ack)).status, 200);
  assert.equal((await h.mode('event', 5)).status, 200);
  assert.equal((await h.device('ack', ack)).status, 200);
  assert.equal(db.prepare('SELECT count(*) AS n FROM access_grants').get().n, 1);
  assert.deepEqual(db.prepare('SELECT status,confirmed_at FROM payments').get(), initial);
});

test('HML Pix: confirmação sobrevive à ausência do coordenador e ao erro da fila', async t => {
  const f = fixture();
  const h = setupMode(f);
  f.db.exec('DROP TABLE flash_mode');
  t.mock.method(globalThis, 'fetch', async () => Response.json(approvedOrder()));
  assert.equal((await worker.fetch(webhook(), f.env)).status, 200);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM webhook_events').get().n, 1);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
  f.db.exec(modeSchema);
  f.db.exec(`CREATE TRIGGER fail_queue BEFORE INSERT ON device_queue
    BEGIN SELECT RAISE(ABORT,'test failure'); END`);
  const waiting = await (await worker.fetch(reconciliationRequest(), f.env)).json();
  assert.equal(waiting.status, 'paid_access_pending');
  assert.equal(waiting.payment_status, 'confirmed');
  assert.equal(waiting.queue_status, null);
  f.db.exec('DROP TRIGGER fail_queue');
  await worker.scheduled({}, f.env);
  assert.equal((await (await h.device('queue')).json()).item.order_id, orderId);
});

test('HML Pix: reconciliação HTTP em Eventos confirma sem webhook ou binding e retoma em Pago', async t => {
  const f = fixture();
  const h = setupMode(f);
  assert.equal((await h.mode('event', 0)).status, 200);
  assert.equal((await h.mode('event', 1)).status, 200);
  const edge = f.env.EVENTS_EDGE;
  delete f.env.EVENTS_EDGE;
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json(approvedOrder()));
  const status = await (await worker.fetch(reconciliationRequest(), f.env)).json();
  assert.equal(status.payment_status, 'confirmed');
  assert.equal(status.queue_status, null);
  assert.ok(status.receipt.confirmed_at);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM webhook_events').get().n, 0);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
  f.env.EVENTS_EDGE = edge;
  assert.equal((await h.mode('paid', 2)).status, 200);
  assert.equal((await h.mode('paid', 3)).status, 200);
  const resumes = await Promise.all([worker.fetch(reconciliationRequest(), f.env), worker.scheduled({}, f.env)]);
  assert.equal((await resumes[0].json()).queue_status, 'pending');
  assert.equal(provider.mock.callCount(), 1);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 1);
});

test('HML Pix: drenagem entre o commit bancário e a materialização impede a entrada na fila', async t => {
  const f = fixture();
  const h = setupMode(f);
  const db = f.env.DB;
  t.mock.method(globalThis, 'fetch', async () => Response.json(approvedOrder()));
  t.mock.method(db, 'prepare', sql => {
    const prepared = sqliteBinding(f.db).prepare(sql);
    if (!sql.includes('ORDER BY p.confirmed_at,o.id LIMIT')) return prepared;
    return { bind(...args) {
      const statement = prepared.bind(...args);
      return { async run() {
        assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
        assert.equal((await h.mode('event', 0)).status, 200);
        await statement.run();
      } };
    } };
  });
  const response = await worker.fetch(webhook(), f.env);
  assert.equal(response.status, 200);
  assert.equal(f.db.prepare('SELECT mode FROM flash_mode').get().mode, 'drain-paid');
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
});

test('HML Pix BB: cron confirma em Eventos e recupera cobrança antiga quando Pago volta', async () => {
  const f = bbFixture();
  assert.equal((await f.start()).status, 200);
  assert.equal((await f.create()).status, 200);
  const h = setupMode(f);
  assert.equal((await h.mode('event', 0)).status, 200);
  assert.equal((await h.mode('event', 1)).status, 200);
  const charge = f.charges.get(f.txid);
  charge.status = 'CONCLUIDA';
  charge.pix = [{ txid: f.txid, valor: '5.00', endToEndId: 'E-hml' }];
  await worker.scheduled({}, f.env);
  assert.equal(f.db.prepare('SELECT status FROM payments').get().status, 'confirmed');
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM device_queue').get().n, 0);
  f.db.exec("UPDATE orders SET created_at=datetime('now','-2 days'),expires_at=datetime('now','-2 days')");
  assert.equal((await h.mode('paid', 2)).status, 200);
  assert.equal((await h.mode('paid', 3)).status, 200);
  await worker.scheduled({}, f.env);
  assert.equal((await (await h.device('queue')).json()).item.order_id, orderId);
});

test('HML auditoria registra tentativas concorrentes, falha de readiness e rollback junto à modalidade', async () => {
  const f = fixture();
  const h = setupMode(f);
  const race = await Promise.all([h.mode('event', 0), h.mode('event', 0)]);
  assert.deepEqual(race.map(r => r.status).sort(), [200, 409]);
  f.env.EVENTS_EDGE.fetch = async () => Response.json({ error: 'edge_disabled' }, { status: 503 });
  assert.equal((await h.mode('event', 1)).status, 503);
  assert.equal((await h.mode('private-test-value', 1)).status, 400);
  f.db.exec(`CREATE TRIGGER fail_audit BEFORE UPDATE ON flash_mode_audit WHEN NEW.result='applied'
    BEGIN SELECT RAISE(ABORT,'private-test-error'); END`);
  assert.equal((await h.mode('paid', 1)).status, 503);
  assert.equal(f.db.prepare('SELECT mode FROM flash_mode').get().mode, 'drain-paid');
  f.db.exec('DROP TRIGGER fail_audit');
  assert.equal((await h.mode('paid', 1)).status, 200);
  const logs = f.db.prepare('SELECT * FROM flash_mode_audit').all();
  assert.equal(logs.filter(row => ['stale_or_busy', 'stale_revision'].includes(row.result)).length, 1);
  assert.deepEqual(logs.map(row => row.result).filter(result => !result.startsWith('stale')).sort(),
    ['applied', 'applied', 'event_unavailable', 'invalid_mode', 'storage_error']);
  const applied = logs.filter(row => row.result === 'applied').sort((a,b) => a.new_revision - b.new_revision);
  assert.deepEqual(applied.map(row => [row.previous_mode,row.new_mode,row.previous_revision,row.new_revision]),
    [['paid','drain-paid',0,1],['drain-paid','paid',1,2]]);
  assert.ok(logs.every(row => row.actor === 'admin' && row.attempted_at.endsWith('Z') && row.finished_at.endsWith('Z')));
  assert.doesNotMatch(JSON.stringify(logs), /private-test|administrator-password/);
});

test('HML auditoria registra falta do binding e preserva cancelamento da drenagem', async () => {
  const f = fixture();
  const h = setupMode(f);
  assert.equal((await h.mode('event', 0)).status, 200);
  delete f.env.EVENTS_EDGE;
  const unavailable = await h.mode('event', 1);
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).error, 'event_unavailable');
  assert.equal((await h.mode('paid', 1)).status, 200);
  assert.equal((await h.mode('event', 2)).status, 503);
  assert.deepEqual({ ...f.db.prepare('SELECT mode,revision FROM flash_mode').get() }, { mode: 'paid', revision: 2 });
  const attempts = f.db.prepare('SELECT requested_revision,result FROM flash_mode_audit ORDER BY rowid').all();
  assert.deepEqual(attempts.map(row => [row.requested_revision, row.result]), [
    [0, 'applied'], [1, 'event_unavailable'], [1, 'applied'], [2, 'event_unavailable']
  ]);
});
