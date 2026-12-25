import worker, { bbAccessToken, bbRequest, constantTimeEqual } from './worker-preflight-base.mjs';
export default {
  ...worker,
  async fetch(request, env, ctx) {
    if (new URL(request.url).pathname !== '/__bb-connection-check') return worker.fetch(request, env, ctx);
    if (request.method !== 'GET' || !env.BB_RELAY_SECRET ||
        !constantTimeEqual(request.headers.get('Authorization') || '', 'Bearer ' + env.BB_RELAY_SECRET)) {
      return new Response(null, { status: 404 });
    }
    const bridgeEnv = { ...env, BB_TRANSPORT: 'relay' };
    try {
      const token = await bbAccessToken(bridgeEnv);
      const txid = 'FW' + crypto.randomUUID().replaceAll('-', '');
      const reply = await bbRequest(bridgeEnv, token, txid, { method: 'GET' });
      const body = await reply.json().catch(() => null);
      return Response.json({ bank_status: reply.status, ok: reply.status === 404 && body?.error === 'bb_charge_rejected' }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (error) {
      const code = String(error?.message || '');
      return Response.json({ ok: false, error: /^bb_oauth_http_[0-9]{3}$/.test(code) ? code : 'bb_connection_failed' }, { headers: { 'Cache-Control': 'no-store' } });
    }
  }
};
