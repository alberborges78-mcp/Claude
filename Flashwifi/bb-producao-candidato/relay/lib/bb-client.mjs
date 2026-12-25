import https from 'node:https';
import { timingSafeEqual } from 'node:crypto';

const MAX_BODY = 4096;
const MAX_RESPONSE = 256 * 1024;
const TXID = /^FW[0-9a-f]{12}4[0-9a-f]{3}[89ab][0-9a-f]{15}$/;
const json = (value, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

// node:https never follows redirects. Server certificate validation remains enabled.
export function bankRequest(url, options, body) {
  return new Promise((resolve, reject) => {
    let timer;
    const req = https.request(url, { ...options, agent: false, rejectUnauthorized: true }, res => {
      const chunks = []; let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_RESPONSE) req.destroy(new Error('response_too_large'));
        else chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('aborted', () => { clearTimeout(timer); reject(new Error('response_aborted')); });
      res.on('end', () => { clearTimeout(timer); resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }); });
    });
    timer = setTimeout(() => req.destroy(new Error('bank_timeout')), 6500);
    timer.unref();
    req.on('error', error => { clearTimeout(timer); reject(error); });
    req.end(body);
  });
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw new RangeError('body_too_large'); }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { reader.releaseLock(); }
}

export function createHandler({ env = process.env, call = bankRequest, bankEnvironment = 'sandbox' } = {}) {
  const bankHosts = {
    sandbox: { oauth: 'oauth.hm.bb.com.br', pix: 'api-pix.hm.bb.com.br' },
    production: { oauth: 'oauth.bb.com.br', pix: 'api-pix.bb.com.br' }
  }[bankEnvironment];
  const production = bankEnvironment === 'production';
  return async request => {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } });
    const keys = production
      ? ['BB_CERT_BASE64', 'BB_KEY_BASE64', 'BB_PIX_KEY', 'BB_RELAY_SECRET']
      : ['BB_CLIENT_ID', 'BB_CLIENT_SECRET', 'BB_APP_KEY', 'BB_PIX_KEY', 'BB_PFX_BASE64', 'BB_PFX_PASSWORD', 'BB_RELAY_SECRET'];
    if (!bankHosts || env.BB_PIX_ENV !== bankEnvironment || keys.some(key => typeof env[key] !== 'string' || !env[key]) || env.BB_RELAY_SECRET.length < 32) return json({ error: 'relay_not_configured' }, 503);
    const expected = Buffer.from('Bearer ' + env.BB_RELAY_SECRET);
    const supplied = Buffer.from(request.headers.get('Authorization') || '');
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return json({ error: 'unauthorized' }, 401);
    if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) return json({ error: 'invalid_content_type' }, 415);
    if (Number(request.headers.get('Content-Length')) > MAX_BODY) return json({ error: 'body_too_large' }, 413);
    let input;
    try { input = await readBody(request); } catch (error) { return json({ error: error instanceof RangeError ? 'body_too_large' : 'invalid_json' }, error instanceof RangeError ? 413 : 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input) || !['GET', 'PUT'].includes(input.method) || !TXID.test(input.txid || '') || Object.keys(input).some(key => !['method', 'txid', ...(input.method === 'PUT' ? ['amount'] : [])].includes(key))) return json({ error: 'invalid_request' }, 400);
    if (input.method === 'PUT' && (typeof input.amount !== 'string' || !/^[0-9]{1,7}\.[0-9]{2}$/.test(input.amount) || Number(input.amount) <= 0)) return json({ error: 'invalid_amount' }, 400);
    try {
      let token = request.headers.get('X-FlashWiFi-BB-Token');
      let appKey = request.headers.get('X-FlashWiFi-BB-App-Key');
      if (production && (!token || token.length > 16384 || !appKey || !/^[A-Za-z0-9_-]{16,128}$/.test(appKey))) {
        return json({ error: 'bb_credentials_missing' }, 400);
      }
      if (!production) {
        const oauthBody = new URLSearchParams({ grant_type: 'client_credentials', scope: 'cob.write cob.read' }).toString();
        const auth = await call(new URL('https://' + bankHosts.oauth + '/oauth/token'), {
          method: 'POST', rejectUnauthorized: true,
          headers: { Authorization: 'Basic ' + Buffer.from(env.BB_CLIENT_ID + ':' + env.BB_CLIENT_SECRET).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'FlashWiFi-BB-Relay/1.0' }
        }, oauthBody);
        if (auth.status !== 200) return json({ error: 'bb_oauth_unavailable' }, 502);
        token = JSON.parse(auth.body).access_token;
        appKey = env.BB_APP_KEY;
      }
      if (typeof token !== 'string' || !token || token.length > 16384) return json({ error: 'bb_oauth_unavailable' }, 502);
      const target = new URL('https://' + bankHosts.pix + '/pix/v2/cob/' + input.txid);
      target.searchParams.set('gw-dev-app-key', appKey);
      const body = input.method === 'PUT' ? JSON.stringify({ calendario: { expiracao: 300 }, valor: { original: input.amount }, chave: env.BB_PIX_KEY, solicitacaoPagador: 'Acesso FlashWi-Fi' }) : undefined;
      const result = await call(target, {
        method: input.method, rejectUnauthorized: true,
        ...(production ? {
          cert: Buffer.from(env.BB_CERT_BASE64, 'base64'),
          key: Buffer.from(env.BB_KEY_BASE64, 'base64')
        } : { pfx: Buffer.from(env.BB_PFX_BASE64, 'base64'), passphrase: env.BB_PFX_PASSWORD }),
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'FlashWiFi-BB-Relay/1.0' }
      }, body);
      if (result.status >= 300 && result.status < 400) return json({ error: 'bb_redirect_rejected' }, 502);
      if (result.status >= 400) {
        if (![404, 409].includes(result.status)) {
          if (production) {
            console.warn('bb_relay_bank_rejected', { status: result.status, method: input.method });
            return json({ error: 'bb_charge_rejected' }, result.status);
          }
          let detail = String(result.body).slice(0, 1500);
          for (const value of [env.BB_CLIENT_ID, env.BB_CLIENT_SECRET, env.BB_APP_KEY, env.BB_PIX_KEY, env.BB_PFX_BASE64, env.BB_PFX_PASSWORD, env.BB_RELAY_SECRET, token]) {
            if (typeof value === 'string' && value) detail = detail.replaceAll(value, '[redacted]');
          }
          console.warn('bb_relay_bank_rejected', { status: result.status, detail });
        }
        return json({ error: 'bb_charge_rejected' }, result.status);
      }
      const charge = JSON.parse(result.body);
      if (!charge || typeof charge !== 'object' || Array.isArray(charge)) return json({ error: 'bb_invalid_response' }, 502);
      return json(charge, result.status);
    } catch {
      console.warn('bb_relay_upstream_failed');
      return json({ error: 'bb_upstream_unavailable' }, 502);
    }
  };
}

