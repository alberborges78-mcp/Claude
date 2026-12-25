function bbConfigured(env) {
  if (env.BB_TRANSPORT === "relay") {
    const relayUrl = {
      sandbox: "https://webhook-flashwifi-hml.sevenservicos-ap.com.br/api/bb-pix",
      production: "https://flashwifi-webhook-prod.vercel.app/api/bb-pix"
    }[env.BB_PIX_ENV];
    return !!relayUrl && (env.BB_PIX_ENV !== "production" ||
      (!!env.BB_CLIENT_ID && !!env.BB_CLIENT_SECRET && !!env.BB_APP_KEY)) && !!env.BB_PIX_KEY && env.BB_RELAY_URL === relayUrl &&
      typeof env.BB_RELAY_SECRET === "string" && env.BB_RELAY_SECRET.length >= 32;
  }
  if (env.BB_TRANSPORT && env.BB_TRANSPORT !== "direct") return false;
  return ["sandbox", "production"].includes(env.BB_PIX_ENV) &&
    !!env.BB_CLIENT_ID && !!env.BB_CLIENT_SECRET && !!env.BB_APP_KEY &&
    !!env.BB_PIX_KEY && typeof env.BB_MTLS?.fetch === "function";
}

function bbPaymentReference(env, orderId) {
  return 'BB:' + env.BB_PIX_ENV + ':FW' + orderId.toLowerCase().replaceAll('-', '');
}

function parseBbReference(reference) {
  return /^BB:(sandbox|production):(FW[0-9a-f]{32})$/.exec(reference || "");
}

async function bbAccessToken(env) {
  if (!bbConfigured(env)) throw new Error("bb_not_configured");
  if (env.BB_TRANSPORT === "relay" && env.BB_PIX_ENV === "sandbox") return null;
  const host = env.BB_PIX_ENV === "sandbox" ? "oauth.hm.bb.com.br" : "oauth.bb.com.br";
  const response = await fetch('https://' + host + '/oauth/token', {
    method: "POST",
    headers: {
      Authorization: 'Basic ' + btoa(env.BB_CLIENT_ID + ':' + env.BB_CLIENT_SECRET),
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: "cob.write cob.read" }).toString(),
    redirect: "manual",
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("bb_oauth_http_" + response.status);
  const data = await response.json();
  if (typeof data.access_token !== "string" || !data.access_token) throw new Error("bb_oauth_failed");
  return data.access_token;
}

async function bbRequest(env, token, txid, init = {}) {
  if (env.BB_TRANSPORT === "relay") {
    if (!bbConfigured(env)) throw new Error("bb_not_configured");
    const body = { method: init.method || "GET", txid };
    if (body.method === "PUT") body.amount = JSON.parse(init.body).valor.original;
    return fetch(env.BB_RELAY_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.BB_RELAY_SECRET,
        "Content-Type": "application/json",
        ...(env.BB_PIX_ENV === "production" ? {
          "X-FlashWiFi-BB-Token": token,
          "X-FlashWiFi-BB-App-Key": env.BB_APP_KEY
        } : {})
      },
      body: JSON.stringify(body), redirect: "manual", signal: AbortSignal.timeout(16000)
    });
  }
  const host = env.BB_PIX_ENV === "sandbox" ? "api-pix.hm.bb.com.br" : "api-pix.bb.com.br";
  const url = new URL('https://' + host + '/pix/v2/cob/' + encodeURIComponent(txid));
  url.searchParams.set("gw-dev-app-key", env.BB_APP_KEY);
  return env.BB_MTLS.fetch(url.href, {
    ...init,
    headers: { Authorization: 'Bearer ' + token, "Content-Type": "application/json", "User-Agent": "FlashWiFi/1.0" },
    redirect: "manual",
    signal: AbortSignal.timeout(8000)
  });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const expected = "Bearer " + (env.BB_RELAY_SECRET || "");
    const supplied = request.headers.get("Authorization") || "";
    if (path !== "/__bb-connection-check" || request.method !== "GET" ||
        !env.BB_RELAY_SECRET || supplied.length !== expected.length ||
        !crypto.subtle.timingSafeEqual(new TextEncoder().encode(supplied), new TextEncoder().encode(expected))) {
      return new Response(null, {status: 404});
    }
    try {
      const token = await bbAccessToken(env);
      const txid = "FW" + crypto.randomUUID().replaceAll("-", "");
      const response = await bbRequest(env, token, txid, { method: "GET" });
      const body = await response.json().catch(() => null);
      return Response.json({ bank_status: response.status, ok: response.status === 404 && body?.error === "bb_charge_rejected" });
    } catch (error) {
      const code = String(error?.message || "");
      return Response.json({ ok: false, error: /^bb_oauth_http_[0-9]{3}$/.test(code) ? code : "bb_connection_failed" });
    }
  }
};