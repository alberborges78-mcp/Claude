import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './lib/bb-client.mjs';

test('production bridge accepts delegated BB token only on its fixed mTLS host', async () => {
  const called = [];
  const call = async (url, options) => {
    called.push([url.hostname, options.method, !!options.cert, options.headers.Authorization]);
    return { status: 404, body: '{}' };
  };
  const prodEnv = { BB_PIX_ENV: 'production', BB_CERT_BASE64: 'aGVsbG8=', BB_KEY_BASE64: 'aGVsbG8=', BB_PIX_KEY: env.BB_PIX_KEY, BB_RELAY_SECRET: secret };
  const read = { method: 'GET', txid };
  const wrong = createHandler({ env, call, bankEnvironment: 'production' });
  assert.equal((await wrong(request(read))).status, 503);
  const production = createHandler({ env: prodEnv, call, bankEnvironment: 'production' });
  assert.equal((await production(request(read))).status, 400);
  assert.deepEqual(called, []);
  const req = request(read);
  req.headers.set('X-FlashWiFi-BB-Token', 'fixture-token');
  req.headers.set('X-FlashWiFi-BB-App-Key', 'a'.repeat(32));
  assert.equal((await production(req)).status, 404);
  assert.deepEqual(called, [['api-pix.bb.com.br', 'GET', true, 'Bearer fixture-token']]);
});

const txid = 'FW123e4567e89b42d3a456426614174000';
const secret = 'x'.repeat(48);
const env = { BB_PIX_ENV: 'sandbox', BB_RELAY_SECRET: secret, BB_CLIENT_ID: 'client', BB_CLIENT_SECRET: 'secret', BB_APP_KEY: 'app', BB_PIX_KEY: 'receiver', BB_PFX_BASE64: 'aGVsbG8=', BB_PFX_PASSWORD: 'pass' };
const request = (body, authorization = 'Bearer ' + secret) => new Request('https://relay.invalid/api/bb-pix', {
  method: 'POST', headers: { authorization, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
});
const good = { method: 'PUT', txid, amount: '1.00' };
const fixture = (overrides = {}) => {
  const calls = [];
  const call = async (url, options, body) => {
    calls.push({ url: String(url), options, body });
    if (String(url).includes('/oauth/token')) return { status: 200, body: JSON.stringify({ access_token: 'token' }) };
    return { status: 201, body: JSON.stringify({ txid, chave: 'receiver', calendario: { expiracao: 300 }, pixCopiaECola: 'code' }) };
  };
  return { calls, handler: createHandler({ env: { ...env, ...overrides }, call }) };
};

test('unauthorized callers cannot initiate bank calls', async () => {
  const f = fixture();
  assert.equal((await f.handler(request(good, 'Bearer wrong'))).status, 401);
  assert.equal(f.calls.length, 0);
});
test('sandbox creates a fixed 300 second charge through authenticated TLS', async () => {
  const f = fixture();
  const response = await f.handler(request(good));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).txid, txid);
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].url, 'https://oauth.hm.bb.com.br/oauth/token');
  assert.equal(f.calls[1].url, 'https://api-pix.hm.bb.com.br/pix/v2/cob/' + txid + '?gw-dev-app-key=app');
  assert.equal(f.calls[1].options.rejectUnauthorized, true);
  assert.equal(f.calls[1].options.passphrase, 'pass');
  assert.equal(f.calls[1].options.pfx.toString(), 'hello');
  assert.deepEqual(JSON.parse(f.calls[1].body), { calendario: { expiracao: 300 }, valor: { original: '1.00' }, chave: 'receiver', solicitacaoPagador: 'Acesso FlashWi-Fi' });
});
test('GET preserves the txid and never sends a creation body', async () => {
  const f = fixture(); await f.handler(request({ method: 'GET', txid }));
  assert.equal(f.calls[1].options.method, 'GET');
  assert.equal(f.calls[1].body, undefined);
});
for (const body of [{ ...good, method: 'DELETE' }, { ...good, txid: 'bad' }, { ...good, txid: txid.replace('42d3', '12d3') }, { ...good, amount: '0.00' }, { ...good, amount: '-1.00' }, { ...good, amount: '1e3' }, { ...good, amount: '1.001' }, { ...good, url: 'https://evil.invalid' }, { ...good, amount: '100000000.00' }]) {
  test('rejects invalid contract ' + JSON.stringify(body), async () => {
    const f = fixture(); assert.equal((await f.handler(request(body))).status, 400); assert.equal(f.calls.length, 0);
  });
}
test('rejects oversized bodies before bank calls', async () => {
  const f = fixture(); const r = request({ ...good, extra: 'a'.repeat(5000) });
  assert.equal((await f.handler(r)).status, 413); assert.equal(f.calls.length, 0);
});
test('refuses production and incomplete configuration', async () => {
  for (const change of [{ BB_PIX_ENV: 'production' }, { BB_PFX_PASSWORD: '' }, { BB_PFX_BASE64: '' }, { BB_RELAY_SECRET: '' }]) {
    const f = fixture(change); assert.equal((await f.handler(request(good))).status, 503); assert.equal(f.calls.length, 0);
  }
});
test('upstream redirects are rejected and do not become relay redirects', async () => {
  let calls = 0;
  const handler = createHandler({ env, call: async () => { calls++; return { status: 302, body: '{}' }; } });
  assert.equal((await handler(request(good))).status, 502); assert.equal(calls, 1);
});
test('bank 404 remains a 404 for Worker recovery by txid', async () => {
  const handler = createHandler({ env, call: async url => String(url).includes('/oauth/') ? { status: 200, body: '{"access_token":"token"}' } : { status: 404, body: '{"type":"not-found"}' } });
  assert.equal((await handler(request({ method: 'GET', txid }))).status, 404);
});
test('network failures do not expose secrets or exception messages', async () => {
  const handler = createHandler({ env, call: async () => { throw new Error('token=secret passphrase=pass'); } });
  const response = await handler(request(good)); assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'bb_upstream_unavailable' });
});
test('non JSON bank response is rejected', async () => {
  const handler = createHandler({ env, call: async () => ({ status: 200, body: '<html>oops</html>' }) });
  assert.equal((await handler(request(good))).status, 502);
});
test('bank rejection is diagnosable without exposing configured secrets', async (t) => {
  const logs = [];
  t.mock.method(console, 'warn', (...args) => logs.push(args));
  const handler = createHandler({ env, call: async url => String(url).includes('/oauth/')
    ? { status: 200, body: '{"access_token":"token"}' }
    : { status: 400, body: JSON.stringify({ title: 'Chave Pix invalida', detail: env.BB_CLIENT_SECRET + ' ' + env.BB_PIX_KEY + ' token' }) } });
  const response = await handler(request(good));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'bb_charge_rejected' });
  const logged = JSON.stringify(logs);
  assert.ok(logged.includes('Chave Pix invalida'));
  for (const value of [env.BB_CLIENT_SECRET, env.BB_PIX_KEY, 'token']) assert.ok(!logged.includes(value));
});

