import { adminSidebar, dashboardPage, ingestTelemetry, readOverview, readSales, exportSales, saveAssetName } from "./dashboard.mjs";

import { manualAdmin, claimManual, acknowledgeManual, manualPortalStatus } from "./manual-access.mjs";

import { admitted, currentMode, modeAdmin, usesModeControl } from "./modalidade-hml.mjs";
import { guestVerifyEnabled, reconcileGuestVerifications, verifyWithRecovery } from "./recuperacao-pago.mjs";
import { costsAdmin } from "./starlink-costs.mjs";
import { readRecovery } from "./event-preview/nuvem/worker.mjs";
const DEVICE_ID = "FLASH-WIFI";
const PAID_HOMOLOGATION_ORIGIN = "https://flashwifi-api-homologacao.alberborges78.workers.dev";
const CLAIM_TIMEOUT_MINUTES = 2;
const MAX_ATTEMPTS = 5;
const MP_API = "https://api.mercadopago.com";
const PAYMENT_RECHECK_SECONDS = 30;
const EXPIRED_PAYMENT_RECHECK_SECONDS = 300;
const SCHEDULED_PAYMENT_BATCH_SIZE = 5;

function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers }
  });
}

function unauthorized() {
  return new Response(
    JSON.stringify({ error: "unauthorized" }),
    {
      status: 401,
      headers: {
        "Content-Type": "application/json",
        "WWW-Authenticate": "Bearer",
        "Cache-Control": "no-store"
      }
    }
  );
}

function deviceTokenMatches(supplied, env) {
  const current = env.FLASH_DEVICE_TOKEN;
  const previousTokens = typeof env.FLASH_DEVICE_TOKEN_PREVIOUS === "string"
    ? env.FLASH_DEVICE_TOKEN_PREVIOUS.split(",").map(token => token.trim()).filter(Boolean)
    : [];
  if (current && constantTimeEqual(supplied, `Bearer ${current}`)) return true;
  return previousTokens.some(token =>
    token !== current && constantTimeEqual(supplied, `Bearer ${token}`)
  );
}

function authorized(request, env) {
  return deviceTokenMatches(request.headers.get("Authorization") || "", env);
}

function matchesBenchRouter(request, env) {
  return env.FLASH_DEVICE_ID_SOURCE !== "routerboard" ||
    (/^rb750r2-[A-Za-z0-9]{6,32}$/.test(env.EVENT_DEVICE_ID ?? "") &&
      request.headers.get("X-Flash-Router-ID") === env.EVENT_DEVICE_ID);
}

const validEventDeviceToken = value => typeof value === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(value);

function authorizedEventDevice(request, env, recovery = false) {
  const queueKey = env.FLASH_EVENT_QUEUE_TOKEN;
  const recoveryKey = env.FLASH_EVENT_RECOVERY_TOKEN;
  if (!validEventDeviceToken(queueKey) || !validEventDeviceToken(recoveryKey) ||
      constantTimeEqual(queueKey, recoveryKey) || env.FLASH_DEVICE_ID_SOURCE !== "routerboard" ||
      !matchesBenchRouter(request, env) || deviceTokenMatches(`Bearer ${queueKey}`, env) ||
      deviceTokenMatches(`Bearer ${recoveryKey}`, env)) return false;
  const supplied = request.headers.get("Authorization") || "";
  return constantTimeEqual(supplied, `Bearer ${recovery ? recoveryKey : queueKey}`);
}

function portalOrigin(request, env) {
  const sameOrigin = new URL(request.url).origin;
  const origin = request.headers.get("Origin") || sameOrigin;
  if (origin !== (env.PAYMENT_PORTAL_ORIGIN || sameOrigin)) {
    return null;
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key",
    "Vary": "Origin"
  };
}

function validOrderId(value) {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function amountString(cents) {
  return (cents / 100).toFixed(2);
}

function constantTimeEqual(left, right) {
  const a = new TextEncoder().encode(left);
  const b = new TextEncoder().encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

function parseSignature(value) {
  const fields = Object.fromEntries(
    (value || "").split(",").map((part) => {
      const index = part.indexOf("=");
      return index < 0 ? ["", ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
    })
  );
  return { ts: fields.ts, v1: fields.v1 };
}

async function validWebhookSignature(request, env, dataId) {
  if (!env.MP_WEBHOOK_SECRET || !dataId) return false;
  const { ts, v1 } = parseSignature(request.headers.get("x-signature"));
  const requestId = request.headers.get("x-request-id");
  if (!ts || !v1 || !requestId) return false;

  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.MP_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest))
  );
  const expected = Array.from(signature, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return constantTimeEqual(expected, v1.toLowerCase());
}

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

function decimalCents(value) {
  if (typeof value !== "string" || !/^[0-9]{1,10}\.[0-9]{2}$/.test(value)) return null;
  return Number(value.replace(".", ""));
}

function normalizedBbCharge(env, reference, charge) {
  const ref = parseBbReference(reference);
  if (!ref || ref[1] !== env.BB_PIX_ENV || charge?.txid !== ref[2] || charge.chave !== env.BB_PIX_KEY) return null;
  const rawId = ref[2].slice(2);
  const orderId = [rawId.slice(0, 8), rawId.slice(8, 12), rawId.slice(12, 16),
    rawId.slice(16, 20), rawId.slice(20)].join("-");
  if (!validOrderId(orderId) || decimalCents(charge.valor?.original) === null) return null;
  const received = charge.pix;
  const validReceipts = Array.isArray(received) && received.length > 0 &&
    received.every(pix => pix?.txid === ref[2] && decimalCents(pix.valor) !== null &&
      typeof pix.endToEndId === "string" && pix.endToEndId.length > 0) &&
    new Set(received.map(pix => pix.endToEndId)).size === received.length;
  const totalPaid = validReceipts ? received.reduce((sum, pix) => sum + decimalCents(pix.valor), 0) : 0;
  const paid = charge.status === "CONCLUIDA" && validReceipts;
  const createdAt = Date.parse(charge.calendario?.criacao);
  const lifetime = charge.calendario?.expiracao;
  const expiresAt = Number.isFinite(createdAt) && lifetime === 300
    ? new Date(createdAt + lifetime * 1000).toISOString().slice(0, 19).replace("T", " ") : null;
  return {
    id: reference, external_reference: orderId, currency_id: "BRL",
    total_amount: charge.valor.original,
    total_paid_amount: amountString(totalPaid),
    status: paid ? "processed" : "action_required",
    status_detail: paid ? "accredited" : null,
    payment_expires_at: expiresAt,
    payment_expired_unpaid: expiresAt !== null && createdAt + lifetime * 1000 <= Date.now() &&
      (charge.status === "ATIVA" || charge.status === "REMOVIDA_PELO_USUARIO_RECEBEDOR" ||
        charge.status === "REMOVIDA_PELO_PSP") &&
      (received == null || (Array.isArray(received) && received.length === 0)),
    transactions: { payments: [{
      paid_amount: amountString(totalPaid), status: paid ? "processed" : "pending",
      status_detail: paid ? "accredited" : null,
      payment_method: {
        id: "pix",
        qr_code: typeof charge.pixCopiaECola === "string" ? charge.pixCopiaECola : null
      }
    }] }
  };
}

async function loadBbCharge(env, reference) {
  const ref = parseBbReference(reference);
  if (!bbConfigured(env) || !ref || ref[1] !== env.BB_PIX_ENV) return null;
  const token = await bbAccessToken(env);
  const response = await bbRequest(env, token, ref[2], { method: "GET" });
  if (response.status === 404 && env.BB_TRANSPORT === "relay" &&
      (await response.json().catch(() => null))?.error === "bb_charge_rejected") {
    return { id: reference, payment_not_found: true };
  }
  if (!response.ok) return null;
  return normalizedBbCharge(env, reference, await response.json());
}

async function createOrLoadBbCharge(env, reference, amount, allowCreate) {
  const ref = parseBbReference(reference);
  if (!bbConfigured(env) || !ref || ref[1] !== env.BB_PIX_ENV) throw new Error("bb_not_configured");
  const token = await bbAccessToken(env);
  let response = await bbRequest(env, token, ref[2], { method: "GET" });
  if (response.status === 404 && allowCreate) {
    response = await bbRequest(env, token, ref[2], {
      method: "PUT",
      body: JSON.stringify({
        calendario: { expiracao: 300 }, valor: { original: amount },
        chave: env.BB_PIX_KEY, solicitacaoPagador: "Acesso FlashWi-Fi"
      })
    });
    if (response.status === 409) response = await bbRequest(env, token, ref[2], { method: "GET" });
  }
  if (!response.ok) throw new Error("bb_charge_http_" + response.status);
  return normalizedBbCharge(env, reference, await response.json());
}

async function mpRequest(env, path, init = {}) {
  if (!env.MP_ACCESS_TOKEN) throw new Error("mp_not_configured");
  return fetch(`${MP_API}${path}`, {
    ...init,
    headers: {
      "Authorization": `Bearer ${env.MP_ACCESS_TOKEN}`,
      "Content-Type": "application/json",
      ...init.headers
    }
  });
}

function pixDetails(order) {
  const payment = order?.transactions?.payments?.[0];
  const method = payment?.payment_method || {};
  return {
    status: order?.status || null,
    status_detail: order?.status_detail || null,
    qr_code: method.qr_code || null,
    qr_code_base64: method.qr_code_base64 || null,
    ticket_url: method.ticket_url || null
  };
}

async function loadProviderOrder(env, providerOrderId) {
  if (parseBbReference(providerOrderId)) return loadBbCharge(env, providerOrderId);
  const response = await mpRequest(env, `/v1/orders/${encodeURIComponent(providerOrderId)}`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return null;
  return response.json();
}

const MAC_PATTERN = /^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/;

function isBenchClient(request, env, clientId) {
  return env.MP_PIX_TEST_CLIENT_ID === clientId &&
    new URL(request.url).origin === PAID_HOMOLOGATION_ORIGIN;
}

async function openCheckout(request, env, corsHeaders) {
  const body = await request.json().catch(() => null);
  const clientId = typeof body?.client_id === "string" ? body.client_id.trim().toUpperCase() : "";
  const sessionId = body?.session_id;
  if (!MAC_PATTERN.test(clientId) || !validOrderId(sessionId)) {
    return json({ error: "invalid_request" }, 400, corsHeaders);
  }
  const bench = isBenchClient(request, env, clientId);
  const window = await env.DB.prepare(
    `INSERT INTO checkout_windows (client_id, id, expires_at, retry_at)
     VALUES (?, ?, datetime('now', ?), datetime('now', ?))
     ON CONFLICT(client_id) DO UPDATE SET
       id = excluded.id, expires_at = excluded.expires_at, retry_at = excluded.retry_at
     WHERE checkout_windows.retry_at <= CURRENT_TIMESTAMP OR
       EXISTS (
         SELECT 1 FROM orders o
         WHERE o.id = (
           SELECT latest.id FROM orders latest WHERE latest.client_id = excluded.client_id
           ORDER BY latest.created_at DESC, latest.rowid DESC LIMIT 1
         ) AND o.status = 'payment_expired' AND o.expires_at >= checkout_windows.expires_at
       ) OR
       (? = 1 AND (checkout_windows.id <> excluded.id OR checkout_windows.expires_at <= CURRENT_TIMESTAMP))
     RETURNING id, expires_at`
  ).bind(clientId, sessionId, bench ? "+15 minutes" : "+2 minutes",
    bench ? "+15 minutes" : "+10 minutes", Number(bench)).first();
  const current = window || await env.DB.prepare(
    `SELECT id, expires_at FROM checkout_windows
     WHERE client_id = ? AND expires_at > CURRENT_TIMESTAMP`
  ).bind(clientId).first();
  if (current?.id !== sessionId) return json({ error: "checkout_window_unavailable" }, 410, corsHeaders);
  return json({ expires_at: current.expires_at }, 200, corsHeaders);
}

async function createOrResumePayment(request, env, corsHeaders) {
  const provider = env.PAYMENT_PROVIDER || "mercadopago";
  if (!["bb", "mercadopago"].includes(provider) ||
      (provider === "bb" ? !bbConfigured(env) : !env.MP_ACCESS_TOKEN)) {
    return json({ error: "payment_provider_not_configured" }, 503, corsHeaders);
  }

  const requestedOrderId = request.headers.get("Idempotency-Key");
  const orderId = provider === "bb" ? requestedOrderId?.toLowerCase() : requestedOrderId;
  if (!validOrderId(orderId)) return json({ error: "invalid_idempotency_key" }, 400, corsHeaders);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400, corsHeaders);
  }

  if (!body || typeof body !== "object") return json({ error: "invalid_request" }, 400, corsHeaders);
  const planId = typeof body.plan_id === "string" ? body.plan_id : "";
  const clientId = typeof body.client_id === "string" ? body.client_id.trim().toUpperCase() : "";
  const payerEmail = typeof body.payer_email === "string" ? body.payer_email.trim() : "";
  if (!planId || !MAC_PATTERN.test(clientId) ||
      payerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
    return json({ error: "invalid_request" }, 400, corsHeaders);
  }

  const selectOrder = () => env.DB.prepare(
    `SELECT o.plan_id, o.amount_cents, o.client_id, o.expires_at, o.status AS order_status,
            p.provider_payment_id, p.status
     FROM orders o JOIN payments p ON p.order_id = o.id WHERE o.id = ?`
  ).bind(orderId).first();

  let payment = await selectOrder();
  if (!payment) {
    if (body.privacy_notice_acknowledged !== true) {
      return json({ error: "privacy_notice_required" }, 400, corsHeaders);
    }
    const sessionId = body.session_id;
    if (!validOrderId(sessionId)) return json({ error: "checkout_session_required" }, 400, corsHeaders);
    const checkout = await env.DB.prepare(
      `SELECT id FROM checkout_windows WHERE client_id = ? AND id = ? AND expires_at > CURRENT_TIMESTAMP`
    ).bind(clientId, sessionId).first();
    if (!checkout) return json({ error: "checkout_window_unavailable" }, 410, corsHeaders);
    const plan = await env.DB.prepare(
      `SELECT id, name, price_cents, duration_seconds FROM plans WHERE id = ? AND active = 1
       AND price_cents > 0 AND duration_seconds > 0`
    ).bind(planId).first();
    if (!plan) return json({ error: "plan_not_available" }, 404, corsHeaders);

    await env.DB.batch([
      env.DB.prepare(
        `INSERT OR IGNORE INTO orders
           (id, plan_id, amount_cents, duration_seconds, client_id, expires_at)
         SELECT ?, ?, ?, ?, ?, datetime('now', ?)
         WHERE NOT EXISTS (
           SELECT 1 FROM orders o LEFT JOIN access_grants a ON a.order_id = o.id
           WHERE o.client_id = ? AND (
             (o.status = 'pending' AND (
               o.expires_at > CURRENT_TIMESTAMP OR
               (o.created_at >= datetime('now', '-24 hours') AND EXISTS (
                 SELECT 1 FROM payments prev WHERE prev.order_id = o.id
                   AND prev.provider_payment_id GLOB 'BB:*'
               ))
             )) OR
             o.status = 'paid_access_pending' OR
             (a.status = 'active' AND a.ends_at > CURRENT_TIMESTAMP)
           )
         )`
      ).bind(orderId, plan.id, plan.price_cents, plan.duration_seconds, clientId,
        provider === "bb" ? "+5 minutes" : "+30 minutes", clientId),
      env.DB.prepare(
        `INSERT OR IGNORE INTO payments (order_id, amount_cents, provider_payment_id)
         SELECT id, amount_cents, ? FROM orders WHERE id = ?`
      ).bind(provider === "bb" ? bbPaymentReference(env, orderId) : null, orderId),
      env.DB.prepare(
        `INSERT OR IGNORE INTO order_contacts (order_id, payer_email, plan_name)
         SELECT id, ?, ? FROM orders WHERE id = ? AND client_id = ? AND plan_id = ?`
      ).bind(payerEmail, plan.name, orderId, clientId, planId)
    ]);
    payment = await selectOrder();
  }
  if (!payment) return json({ error: "device_has_order" }, 409, corsHeaders);
  if (payment.plan_id !== planId || payment.client_id !== clientId) {
    return json({ error: "idempotency_key_conflict" }, 409, corsHeaders);
  }
  if (payment.status === "confirmed" || payment.order_status === "payment_expired") return orderStatus(orderId, env, corsHeaders);

  const expectedAmount = amountString(payment.amount_cents);
  if (parseBbReference(payment.provider_payment_id)) {
    let charge;
    try {
      const allowCreate = Date.parse(payment.expires_at.replace(" ", "T") + "Z") > Date.now();
      charge = await createOrLoadBbCharge(env, payment.provider_payment_id, expectedAmount, allowCreate);
    } catch (error) {
      const reason = /^bb_(oauth|charge)_http_[0-9]{3}$/.test(error?.message || "")
        ? error.message : (error?.name === "TimeoutError" ? "timeout" : "transport_or_response_error");
      let detail = String(error?.message || "").slice(0, 500);
      for (const secret of [env.BB_CLIENT_ID, env.BB_CLIENT_SECRET, env.BB_APP_KEY, env.BB_PIX_KEY]) {
        if (secret) detail = detail.replaceAll(secret, "[redacted]");
      }
      detail = detail.replace(/https?:\/\/\S+/g, "[upstream]").replace(/(Basic|Bearer)\s+\S+/gi, "[credential]");
      console.error("bb_payment_failed", { reason, name: error?.name, detail });
      return json({ error: "payment_order_creation_failed", support_code: reason }, 502, corsHeaders);
    }
    if (!charge || charge.external_reference !== orderId.toLowerCase() || charge.total_amount !== expectedAmount ||
        !charge.payment_expires_at || !pixDetails(charge).qr_code) {
      return json({ error: "provider_order_mismatch" }, 502, corsHeaders);
    }
    await env.DB.prepare(
      "UPDATE orders SET expires_at = ? WHERE id = ? AND status = 'pending'"
    ).bind(charge.payment_expires_at, orderId).run();
    return json({
      order_id: orderId, payment_expires_at: charge.payment_expires_at, ...pixDetails(charge)
    }, 200, corsHeaders);
  }
  if (provider === "bb" && !payment.provider_payment_id) {
    return json({ error: "legacy_payment_provider_unavailable" }, 503, corsHeaders);
  }
  let providerOrder;
  if (payment.provider_payment_id) {
    providerOrder = await loadProviderOrder(env, payment.provider_payment_id);
    if (!providerOrder) return json({ error: "existing_provider_order_unavailable" }, 502, corsHeaders);
  }

  if (!providerOrder) {
    const payer = { email: payerEmail };
    if (isBenchClient(request, env, clientId)) {
      payer.first_name = "APRO";
    }
    const response = await mpRequest(env, "/v1/orders", {
      method: "POST",
      headers: { "X-Idempotency-Key": orderId },
      body: JSON.stringify({
        type: "online",
        total_amount: expectedAmount,
        external_reference: orderId,
        processing_mode: "automatic",
        transactions: {
          payments: [{
            amount: expectedAmount,
            payment_method: { id: "pix", type: "bank_transfer" },
            expiration_time: "PT30M"
          }]
        },
        payer
      })
    });
    providerOrder = await response.json().catch(() => null);
    if (!response.ok || !providerOrder?.id) {
      const errors = Array.isArray(providerOrder?.errors) ? providerOrder.errors : [];
      const codes = [providerOrder?.error, providerOrder?.code, ...errors.slice(0, 4).map((entry) => entry?.code)]
        .filter((code) => typeof code === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(code));
      console.warn("mercadopago_order_creation_failed", { status: response.status, codes });
      return json({ error: "payment_order_creation_failed" }, 502, corsHeaders);
    }

  }

  if (providerOrder.external_reference !== orderId || providerOrder.total_amount !== expectedAmount) {
    console.warn("mercadopago_order_mismatch", {
      referenceMatches: providerOrder.external_reference === orderId,
      amountMatches: providerOrder.total_amount === expectedAmount
    });
    return json({ error: "provider_order_mismatch" }, 502, corsHeaders);
  }

  await env.DB.prepare(
    `UPDATE payments SET provider_payment_id = COALESCE(provider_payment_id, ?)
     WHERE order_id = ? AND status = 'pending'`
  ).bind(String(providerOrder.id), orderId).run();

  return json({ order_id: orderId, ...pixDetails(providerOrder) }, 200, corsHeaders);
}

async function processOrderWebhook(request, env, url) {
  const type = url.searchParams.get("type");
  const dataId = url.searchParams.get("data.id");
  if (type !== "order") return json({ received: true });
  if (!await validWebhookSignature(request, env, dataId)) {
    return json({ error: "invalid_signature" }, 401);
  }
  if (!env.MP_ACCESS_TOKEN) return json({ error: "payment_provider_not_configured" }, 503);

  let notification;
  try {
    notification = await request.json();
  } catch {
    return json({ error: "invalid_notification" }, 400);
  }
  if (String(notification?.data?.id || "") !== String(dataId)) {
    return json({ error: "notification_id_mismatch" }, 400);
  }

  const providerOrder = await loadProviderOrder(env, dataId);
  if (!providerOrder) return json({ error: "provider_order_unavailable" }, 502);

  const localOrderId = String(providerOrder.external_reference || "");
  if (!localOrderId) return json({ received: true });
  const local = await env.DB.prepare(
    `SELECT o.id, o.amount_cents, o.status AS order_status,
            p.order_id, p.status AS payment_status, p.provider_payment_id
     FROM orders o JOIN payments p ON p.order_id = o.id
     WHERE o.id = ?`
  ).bind(localOrderId).first();
  if (!local) return json({ received: true });
  if (!local.provider_payment_id) return json({ error: "order_link_pending" }, 503);
  if (local.provider_payment_id !== String(providerOrder.id)) return json({ received: true });

  const eventId = notification.id == null
    ? `signature:${parseSignature(request.headers.get("x-signature")).v1.toLowerCase()}`
    : `event:${notification.id}`;
  const operations = paymentConfirmationStatements(env, local, providerOrder);
  const confirmed = operations.length > 0;
  operations.push(env.DB.prepare(
    `INSERT OR IGNORE INTO webhook_events (id, provider_event_id, processed_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)`
  ).bind(crypto.randomUUID(), eventId));
  await env.DB.batch(operations);
  if (confirmed) await resumeConfirmedPayments(env, localOrderId);
  return json({ received: true });
}

function paymentConfirmationStatements(env, local, providerOrder) {
  const expectedReference = parseBbReference(local.provider_payment_id) ? local.id.toLowerCase() : local.id;
  const expectedAmount = amountString(local.amount_cents);
  const transactions = providerOrder?.transactions?.payments;
  if (!providerOrder ||
      providerOrder.external_reference !== expectedReference ||
      String(providerOrder.id) !== local.provider_payment_id ||
      (providerOrder.currency_id && providerOrder.currency_id !== "BRL") ||
      (providerOrder.currency && providerOrder.currency !== "BRL") ||
      providerOrder.total_amount !== expectedAmount ||
      providerOrder.total_paid_amount !== expectedAmount ||
      providerOrder.status !== "processed" || providerOrder.status_detail !== "accredited" ||
      !Array.isArray(transactions) ||
      !transactions.some((payment) =>
        payment?.payment_method?.id === "pix" && payment.paid_amount === expectedAmount &&
        payment.status === "processed" && payment.status_detail === "accredited"
      )) {
    return [];
  }

  const operations = [
    env.DB.prepare(
      `UPDATE payments SET status = 'confirmed',
           confirmed_at = COALESCE(confirmed_at, CURRENT_TIMESTAMP)
       WHERE order_id = ? AND provider_payment_id = ? AND amount_cents = ?`
    ).bind(local.id, local.provider_payment_id, local.amount_cents),
    env.DB.prepare(
      `UPDATE orders SET status = 'paid_access_pending'
       WHERE id = ? AND status <> 'access_active' AND EXISTS (
         SELECT 1 FROM payments WHERE order_id = orders.id AND status = 'confirmed'
       )`
    ).bind(local.id)
  ];
  // Preserve the commercial transaction on installations without mode control.
  if (!usesModeControl(env)) {
    operations.push(env.DB.prepare(
      `INSERT OR IGNORE INTO device_queue
         (id, order_id, device_id, client_id, duration_seconds, status)
       SELECT ?, o.id, ?, o.client_id, o.duration_seconds, 'pending'
       FROM orders o JOIN payments p ON p.order_id = o.id
       WHERE o.id = ? AND p.status = 'confirmed'`
    ).bind(crypto.randomUUID(), DEVICE_ID, local.id));
  }
  return operations;
}

async function resumeConfirmedPayments(env, orderId = null) {
  if (!usesModeControl(env) || !env.EVENTS_EDGE) return;
  try {
    // A confirmed payment and its pending order are the durable source of work.
    // Mode admission and insertion into the existing queue are atomic.
    await env.DB.prepare(`INSERT INTO device_queue
      (id, order_id, device_id, client_id, duration_seconds, status)
      SELECT o.id, o.id, ?, o.client_id, o.duration_seconds, 'pending'
      FROM orders o JOIN payments p ON p.order_id=o.id
      WHERE EXISTS (SELECT 1 FROM flash_mode WHERE id=1 AND mode='paid')
        AND (? IS NULL OR o.id=?)
        AND p.status='confirmed' AND o.status='paid_access_pending'
        AND NOT EXISTS (SELECT 1 FROM device_queue q WHERE q.order_id=o.id)
        AND NOT EXISTS (SELECT 1 FROM access_grants a WHERE a.order_id=o.id)
      ORDER BY p.confirmed_at,o.id LIMIT 25
      ON CONFLICT(order_id) DO NOTHING`).bind(DEVICE_ID, orderId, orderId).run();
  } catch {
    console.warn("confirmed_payment_queue_deferred");
  }
}

async function reconcileOrder(orderId, env) {
  // Claim one provider lookup per order across HTTP, cron, and Worker instances.
  const local = await env.DB.prepare(
    `UPDATE payments SET provider_checked_at = unixepoch('now')
     WHERE order_id = ? AND status = 'pending' AND provider_payment_id IS NOT NULL
       AND (provider_checked_at IS NULL OR provider_checked_at <= unixepoch('now') - ?)
     RETURNING order_id AS id, amount_cents, provider_payment_id`
  ).bind(orderId, PAYMENT_RECHECK_SECONDS).first();
  if (!local) return false;
  const providerOrder = await loadProviderOrder(env, local.provider_payment_id).catch(() => null);
  const operations = paymentConfirmationStatements(env, local, providerOrder);
  if (!operations.length) {
    const unpaid = providerOrder?.payment_expired_unpaid &&
      providerOrder.total_amount === amountString(local.amount_cents);
    if (parseBbReference(local.provider_payment_id) && providerOrder?.id === local.provider_payment_id &&
        (unpaid || providerOrder.payment_not_found)) {
      await env.DB.prepare(
        `UPDATE orders SET status = 'payment_expired'
         WHERE id = ? AND status = 'pending' AND expires_at <= CURRENT_TIMESTAMP
           AND EXISTS (SELECT 1 FROM payments WHERE order_id = orders.id
                       AND status = 'pending' AND provider_payment_id = ?)`
      ).bind(orderId, local.provider_payment_id).run();
    }
    return false;
  }
  await env.DB.batch(operations);
  await resumeConfirmedPayments(env, orderId);
  return true;
}

async function reconcilePayment(request, env, corsHeaders) {
  const body = await request.json().catch(() => null);
  const orderId = body?.order_id;
  if (!validOrderId(orderId)) return json({ error: "invalid_order_id" }, 400, corsHeaders);
  if (!await reconcileOrder(orderId, env)) await resumeConfirmedPayments(env, orderId);
  return orderStatus(orderId, env, corsHeaders);
}

async function reconcilePendingPayments(env) {
  const { results } = await env.DB.prepare(
    `SELECT p.order_id FROM payments p JOIN orders o ON o.id = p.order_id
     WHERE p.status = 'pending' AND p.provider_payment_id IS NOT NULL
       AND COALESCE(o.expires_at, o.created_at) >= datetime('now', '-24 hours')
       AND (p.provider_checked_at IS NULL OR p.provider_checked_at <= unixepoch('now') -
         CASE WHEN o.status = 'payment_expired' THEN ? ELSE ? END)
     ORDER BY CASE
       WHEN o.status = 'pending' AND o.expires_at > CURRENT_TIMESTAMP THEN 0
       WHEN o.status = 'pending' THEN 1
       ELSE 2
     END, COALESCE(p.provider_checked_at, 0), o.created_at, p.order_id
     LIMIT ?`
  ).bind(EXPIRED_PAYMENT_RECHECK_SECONDS, PAYMENT_RECHECK_SECONDS, SCHEDULED_PAYMENT_BATCH_SIZE).all();

  const attempts = await Promise.allSettled(results.map(({ order_id }) => reconcileOrder(order_id, env)));
  console.info("pix_reconciliation_scheduled", {
    candidates: results.length,
    confirmed: attempts.filter(result => result.status === "fulfilled" && result.value).length,
    failures: attempts.filter(result => result.status === "rejected").length
  });
}

async function orderStatus(orderId, env, corsHeaders) {
  const row = await env.DB.prepare(
    `SELECT o.id, o.status, o.amount_cents, o.duration_seconds, o.expires_at,
            p.status AS payment_status, p.confirmed_at, p.provider_payment_id,
            a.ends_at, q.status AS queue_status,
            (a.status = 'active' AND a.ends_at > CURRENT_TIMESTAMP) AS access_active
     FROM orders o JOIN payments p ON p.order_id = o.id
     LEFT JOIN access_grants a ON a.order_id = o.id
     LEFT JOIN device_queue q ON q.order_id = o.id
     WHERE o.id = ?`
  ).bind(orderId).first();
  if (!row) return json({ error: "order_not_found" }, 404, corsHeaders);
  const status = row.status === "access_active" && !row.access_active ? "access_expired" : row.status;
  return json({
    order_id: row.id,
    status,
    payment_status: row.payment_status,
    requires_expiry_confirmation: Boolean(parseBbReference(row.provider_payment_id)),
    access_active: Boolean(row.access_active),
    access_ends_at: row.ends_at,
    queue_status: row.queue_status,
    payment_expires_at: row.expires_at,
    receipt: row.payment_status === "confirmed" ? {
      amount_cents: row.amount_cents,
      duration_seconds: row.duration_seconds,
      confirmed_at: row.confirmed_at,
      provider_name: parseBbReference(row.provider_payment_id) ? "Banco do Brasil" : "Mercado Pago",
      provider_reference: parseBbReference(row.provider_payment_id)?.[2] || row.provider_payment_id
    } : null
  }, 200, corsHeaders);
}

// Keep device confirmation and order effects in one D1 transaction.
async function recordAck(env, body, result) {
  const status = body.success ? "completed" : "failed";
  const params = [body.id, DEVICE_ID, body.claim_token, status];
  const matching = "id = ? AND device_id = ? AND claim_token = ? AND status = ?";
  const effects = body.success ? [
    env.DB.prepare(
      `INSERT INTO access_grants
         (id, order_id, client_id, started_at, ends_at, status)
       SELECT ?, order_id, client_id, acknowledged_at,
              MIN(datetime(acknowledged_at, '+' || duration_seconds || ' seconds'),
                COALESCE(
                  CASE WHEN json_valid(result)
                    THEN datetime(json_extract(result, '$.access_expires_at'), 'unixepoch')
                  END,
                  datetime(acknowledged_at, '+' || duration_seconds || ' seconds')
                )), 'active'
       FROM device_queue
       WHERE ${matching}
       ON CONFLICT(order_id) DO NOTHING`
    ).bind(crypto.randomUUID(), ...params),
    env.DB.prepare(
      `UPDATE orders SET status = 'access_active'
       WHERE id = (SELECT order_id FROM device_queue WHERE ${matching})
         AND EXISTS (SELECT 1 FROM access_grants WHERE order_id = orders.id AND status = 'active')`
    ).bind(...params)
  ] : [
    env.DB.prepare(
      `UPDATE orders SET status = 'paid_access_pending'
       WHERE id = (SELECT order_id FROM device_queue WHERE ${matching})
         AND status <> 'access_active'`
    ).bind(...params)
  ];
  const batch = await env.DB.batch([
    env.DB.prepare(`UPDATE device_queue
      SET status = ?, acknowledged_at = CURRENT_TIMESTAMP, result = ?, last_error = ?
      WHERE id = ? AND device_id = ? AND claim_token = ? AND status = 'claimed'`
    ).bind(status, result, body.success ? null : (result || "device_execution_failed"),
      body.id, DEVICE_ID, body.claim_token),
    ...effects,
    env.DB.prepare(`SELECT id, status FROM device_queue WHERE ${matching}`).bind(...params)
  ]);
  return batch.at(-1).results[0];
}

const ADMIN_PAGE = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Planos | Flash WiFi</title>
<style>
  *{box-sizing:border-box}
  :root{color-scheme:dark}
  body{margin:0;color:#eff8ff;font:16px system-ui,sans-serif;background:#050d1c}
  body::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(180deg,#04102368 0%,#04102392 55%,#041023bd 100%),url('/fundo.webp') center bottom / cover no-repeat}
  body{isolation:isolate}
  main{width:min(100% - 2rem,48rem);margin:2rem auto}
  .admin-shell{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:100vh}
  .admin-shell aside{padding:30px 20px;background:#0b1320;border-right:1px solid #223046;color:#ecf3fc}
  .admin-shell .brand{font-size:25px;font-weight:800;letter-spacing:-1px;color:#ffb445}
  .admin-shell .brand span{color:#63e5ed}
  .admin-shell nav{display:grid;gap:7px;margin-top:44px}
  .admin-shell nav a{display:block;padding:13px;border-radius:9px;color:inherit;text-decoration:none}
  .admin-shell nav a:hover,.admin-shell nav a.active{background:#18343e;color:#63e5ed}
  @media(max-width:1100px){.admin-shell{grid-template-columns:180px minmax(0,1fr)}.admin-shell aside{padding:25px 12px}}
  @media(max-width:700px){.admin-shell{display:block}.admin-shell aside{padding:18px;border:0;border-bottom:1px solid #223046}.admin-shell nav{display:flex;overflow:auto;gap:5px;margin-top:17px}.admin-shell nav a{padding:9px 12px;font-size:14px;white-space:nowrap}}
  header p{color:#b9cee2}
  main a{color:#9ceaff}
  #plans{display:grid;gap:.65rem;max-width:34rem}
  #plans summary{width:100%;padding:.8rem 1rem;font-weight:700;border:1px solid var(--plan-edge);border-radius:.65rem;cursor:pointer;list-style:none}
  #plans summary::-webkit-details-marker{display:none}
  .plan-detail:empty{display:none}
  .plan{
    --plan-light:#57faff;
    --plan-color:#00bcff;
    --plan-edge:#90ffff;
    --plan-glow:#00d9ff73;
    display:grid;grid-template-columns:minmax(0,1fr) auto;gap:.15rem .6rem;
    text-align:left;align-items:center;color:#102443;
    background:linear-gradient(135deg,var(--plan-light),var(--plan-color));
    border-color:var(--plan-edge);
    box-shadow:0 6px 15px #02091585,0 0 15px var(--plan-glow);
  }
  #plans > details:nth-child(3n+2) > .plan{
    --plan-light:#cfc3ff;--plan-color:#9b7cff;--plan-edge:#d6c8ff;--plan-glow:#9265ff80;
  }
  #plans > details:nth-child(3n) > .plan{
    --plan-light:#bcff82;--plan-color:#59fa00;--plan-edge:#c7ffa1;--plan-glow:#66ff3770;
  }
  .plan:hover{box-shadow:0 7px 16px #02091580,0 0 22px var(--plan-glow)}
  .plan:focus-visible{outline:2px solid #f4fbff;outline-offset:3px}
  .plan-name{font-size:1.1rem}
  .plan-price{color:#102443;text-align:right}
  .plan-detail{font-size:.88rem;font-weight:400;color:#102443;grid-column:1/-1}
  form,#carousel-admin,.checkout-exports{background:#0c1b31;border:1px solid #375273;border-radius:12px;padding:1rem;margin:1rem 0}
  input,textarea{background:#081628;color:#eff8ff}
  h1,h2{margin:.25rem 0 .7rem}
  label{display:block;margin:.65rem 0 .3rem}
  input,textarea,button{font:inherit;padding:.55rem .7rem;border:1px solid #8497b3;border-radius:7px}
  input:not([type=checkbox]),textarea{width:100%}
  textarea{resize:vertical}
  .row{display:grid;gap:.75rem;grid-template-columns:repeat(2,minmax(0,1fr))}
  button{background:#174881;color:white;border-color:#174881;min-height:44px}
  button:disabled{opacity:.6}
  output{display:block;margin-top:.5rem}
  .error{color:#ffb3b9}
  @media(max-width:25rem){.row{grid-template-columns:1fr}}
</style>
<div class="admin-shell">${adminSidebar("plans")}
<main>
  <header><p>Flash WiFi · Administração</p><h1>Editar planos</h1><p>As alterações valem para os próximos pedidos.</p></header>
  <p id="status" role="status">Carregando planos…</p>
  <div id="plans"></div>
  <section id="carousel-admin">
    <h2>Carrossel do portal</h2>
    <fieldset disabled style="border:0;padding:0;min-width:0">
      <label data-drop style="display:block;padding:1rem;border:1px dashed #56859c">Arraste as mídias ou selecione os arquivos
        <input data-files type="file" accept="image/webp,video/mp4" multiple>
      </label>
      <ol style="display:grid;gap:1rem"></ol>
      <button type="button" data-save>Publicar carrossel</button>
    </fieldset>
    <output role="status"></output>
    <h3>Como preparar as mídias</h3>
    <p>WebP de 960 × 320 px, de preferência até 150 KB. Limite por imagem ou capa: 300 KB.</p>
    <p>MP4 H.264 sem áudio, 960 × 320 ou 720 × 240 px. Para 6 segundos, use 24 fps, 500 a 650 kbps e Fast Start. Meta de 500 KB, limite de 750 KB por vídeo. Adicione uma capa WebP e ajuste o tempo do slide.</p>
  </section>
  <script nonce="ADMIN_NONCE" src="/carousel-admin.js?v=1" defer></script>
  <section class="checkout-exports" aria-labelledby="export-title">
    <h2 id="export-title">E-mails do checkout</h2>
    <p><a href="/admin/exports/checkout-emails.csv?status=all">Exportar todos (CSV)</a></p>
    <p><a href="/admin/exports/checkout-emails.csv?status=paid">Exportar só pagantes (CSV)</a></p>
  </section>
  <template id="plan-template">
    <details>
      <summary class="plan">
        <span class="plan-name"></span>
        <span class="plan-price"></span>
        <span class="plan-detail"></span>
      </summary>
      <form>
        <label>Nome<input name="name" required maxlength="80"></label>
        <label>Descrição<textarea name="description" maxlength="240" rows="2"></textarea></label>
        <div class="row">
          <label>Preço (R$)<input name="price" inputmode="decimal" required maxlength="10"></label>
          <label>Duração (minutos)<input name="duration" type="number" min="0.016666" max="525600" step="any" required></label>
        </div>
        <label><input name="active" type="checkbox"> Exibir no portal</label>
        <button type="submit">Salvar plano</button>
        <output role="status"></output>
      </form>
    </details>
  </template>
</main>
</div>
<script nonce="ADMIN_NONCE">
  const plans = document.getElementById("plans");
  const status = document.getElementById("status");
  const template = document.getElementById("plan-template");
  const money = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  function render(plan) {
    const card = template.content.firstElementChild.cloneNode(true);
    const form = card.querySelector("form");
    function updateCard(current) {
      card.querySelector(".plan-name").textContent = current.name;
      card.querySelector(".plan-price").textContent = currency.format(current.price_cents / 100);
      card.querySelector(".plan-detail").textContent = current.description;
    }
    const fields = form.elements;
    const output = form.querySelector("output");
    const save = form.querySelector("button");
    updateCard(plan);
    fields.name.value = plan.name;
    fields.description.value = plan.description;
    fields.price.value = money.format(plan.price_cents / 100);
    fields.duration.value = plan.duration_seconds / 60;
    fields.active.checked = !!plan.active;

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      output.classList.remove("error");
      const price = fields.price.value.trim();
      if (!/^[0-9]{1,7}(?:[,.][0-9]{1,2})?$/.test(price) || Number(price.replace(",", ".")) <= 0) {
        output.classList.add("error");
        output.textContent = "Informe um preço válido em reais, como 25,00.";
        fields.price.focus();
        return;
      }
      save.disabled = true;
      output.textContent = "Salvando…";
      try {
        const response = await fetch("/admin/api/plans/" + encodeURIComponent(plan.id), {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: fields.name.value.trim(),
            description: fields.description.value.trim(),
            price_cents: Math.round(Number(price.replace(",", ".")) * 100),
            duration_seconds: Math.round(fields.duration.valueAsNumber * 60),
            active: fields.active.checked
          })
        });
        if (!response.ok) throw new Error();
        const result = await response.json();
        updateCard(result.plan);
        output.textContent = "Plano salvo.";
      } catch {
        output.classList.add("error");
        output.textContent = "Não foi possível salvar. Confira os dados e tente novamente.";
      } finally {
        save.disabled = false;
      }
    });
    plans.append(card);
  }

  fetch("/admin/api/plans").then(async (response) => {
    if (!response.ok) throw new Error();
    const data = await response.json();
    data.plans.forEach(render);
    status.textContent = data.plans.length ? "" : "Nenhum plano cadastrado.";
  }).catch(() => { status.textContent = "Não foi possível carregar os planos."; });
</script>
</html>`;

async function sameAdminCredential(actual, expected) {
  const encoder = new TextEncoder();
  const digest = (value) => crypto.subtle.digest("SHA-256", encoder.encode(value));
  const [left, right] = await Promise.all([digest(actual), digest(expected)]);
  const actualBytes = new Uint8Array(left);
  const expectedBytes = new Uint8Array(right);
  let difference = 0;
  for (let i = 0; i < actualBytes.length; i++) difference |= actualBytes[i] ^ expectedBytes[i];
  return difference === 0;
}

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

async function checkoutEmailExport(env, url) {
  const filter = url.searchParams.get("status") ?? "all";
  if (filter !== "all" && filter !== "paid") return json({ error: "invalid_filter" }, 400);
  const snapshot = await env.DB.prepare("SELECT COALESCE(MAX(rowid), 0) AS last_id FROM order_contacts").bind().first();
  const encoder = new TextEncoder();
  let cursor = 0;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode("\uFEFFEmail;Data (UTC);Plano;Status do pagamento\r\n"));
    },
    async pull(controller) {
      const { results } = await env.DB.prepare(
        `SELECT c.rowid AS row_id, c.payer_email, o.created_at, c.plan_name,
                CASE WHEN p.status = 'confirmed' THEN 'Pago'
                     WHEN o.status = 'payment_expired' THEN 'Expirado'
                     ELSE 'Pendente' END AS payment_label
         FROM order_contacts c JOIN orders o ON o.id = c.order_id
         JOIN payments p ON p.order_id = o.id
         WHERE c.rowid > ? AND c.rowid <= ? AND (? = 0 OR p.status = 'confirmed')
         ORDER BY c.rowid LIMIT 500`
      ).bind(cursor, snapshot.last_id, Number(filter === "paid")).all();
      if (results.length) {
        cursor = results.at(-1).row_id;
        const lines = results.map(row => [row.payer_email, row.created_at, row.plan_name, row.payment_label].map(csvCell).join(";"));
        controller.enqueue(encoder.encode(lines.join("\r\n") + "\r\n"));
      }
      if (results.length < 500) controller.close();
    }
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="flashwifi-emails-' + filter + '.csv"',
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff"
  } });
}

const CAROUSEL_BYTES = 8 * 1024 * 1024;
function carouselMedia(data, type, limit) {
  if (typeof data !== "string" || data.length > Math.ceil(limit / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return false;
  try {
    const bytes = atob(data);
    if (bytes.length > limit) return false;
    return type === "image/webp"
      ? bytes.slice(0, 4) === "RIFF" && bytes.slice(8, 12) === "WEBP"
      : type === "video/mp4" && bytes.slice(4, 8) === "ftyp";
  } catch { return false; }
}

async function carouselAdmin(request, db, origin) {
  if (request.method === "GET") {
    const { results } = await db.prepare("SELECT type, seconds, media, cover, alt FROM portal_carousel ORDER BY position").all();
    return json({ slides: results });
  }
  if (request.method !== "PUT") return json({ error: "method_not_allowed" }, 405);
  if (request.headers.get("Origin") !== origin) return json({ error: "origin_not_allowed" }, 403);
  if (!request.body) return json({ error: "invalid_carousel" }, 400);
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > CAROUSEL_BYTES) {
      await reader.cancel();
      return json({ error: "carousel_too_large" }, 413);
    }
    chunks.push(value);
  }
  let slides;
  try { ({ slides } = JSON.parse(await new Response(new Blob(chunks)).text())); }
  catch { return json({ error: "invalid_carousel" }, 400); }
  if (!Array.isArray(slides) || !slides.every(slide => slide &&
      Number.isInteger(slide.seconds) && slide.seconds >= 1 && slide.seconds <= 60 &&
      typeof slide.alt === "string" && slide.alt.trim().length > 0 && slide.alt.length <= 160 &&
      carouselMedia(slide.media, slide.type, slide.type === "video/mp4" ? 750000 : 300000) &&
      (slide.type === "video/mp4" ? carouselMedia(slide.cover, "image/webp", 300000) : !slide.cover))) {
    return json({ error: "invalid_carousel" }, 400);
  }
  await db.batch([db.prepare("DELETE FROM portal_carousel"), ...slides.map((slide, position) =>
    db.prepare("INSERT INTO portal_carousel (id,position,type,seconds,media,cover,alt) VALUES (?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), position, slide.type, slide.seconds, slide.media, slide.cover || null, slide.alt.trim()))]);
  return json({ ok: true });
}

async function carouselPublic(request, db, pathname) {
  try {
    if (pathname === "/portal-carousel") {
      const { results } = await db.prepare("SELECT id,type,seconds,alt FROM portal_carousel ORDER BY position").all();
      return json({ slides: results }, 200, { "Cache-Control": "no-store" });
    }
    const match = /^\/portal-carousel\/([a-f0-9-]{36})(\/cover)?$/.exec(pathname);
    if (!match) return json({ error: "not_found" }, 404);
    const row = await db.prepare("SELECT type,media,cover FROM portal_carousel WHERE id=?").bind(match[1]).first();
    const base64 = match[2] ? row?.cover : row?.media;
    if (!base64) return json({ error: "not_found" }, 404);
    const data = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
    const headers = { "Content-Type": match[2] ? "image/webp" : row.type,
      "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400" };
    const range = request.headers.get("Range");
    if (!range) return new Response(data, { headers });
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    const first = m?.[1] ? Number(m[1]) : Math.max(0, data.length - Number(m?.[2]));
    const last = m?.[1] && m[2] ? Math.min(data.length - 1, Number(m[2])) : data.length - 1;
    if (!m || first > last || !Number.isSafeInteger(first) || first < 0) {
      return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + data.length } });
    }
    headers["Content-Range"] = "bytes " + first + "-" + last + "/" + data.length;
    return new Response(data.slice(first, last + 1), { status: 206, headers });
  } catch {
    return json({ error: "carousel_unavailable" }, 503);
  }
}

async function admin(request, env, url) {
  const { pathname, origin, protocol } = url;
  const localHttpPreview = env.LOCAL_PREVIEW === "true" && protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  if ((protocol !== "https:" && !localHttpPreview) || typeof env.FLASH_ADMIN_PASSWORD !== "string" ||
      !/^[!-~]{24,128}$/.test(env.FLASH_ADMIN_PASSWORD)) {
    return json({ error: "not_found" }, 404);
  }
  if (request.method === "GET" && pathname === "/admin") {
    return new Response(null, { status: 308, headers: { Location: "/admin/", "Cache-Control": "no-store" } });
  }
  const authorization = request.headers.get("Authorization") || "";
  const expected = "Basic " + btoa("admin:" + env.FLASH_ADMIN_PASSWORD);
  if (authorization.length > 256 || !await sameAdminCredential(authorization, expected)) {
    return json({ error: "admin_unauthorized" }, 401, {
      "WWW-Authenticate": 'Basic realm="Flash WiFi Admin", charset="UTF-8"'
    });
  }

  if (pathname === "/admin/api/mode" && usesModeControl(env) && origin === PAID_HOMOLOGATION_ORIGIN) {
    return modeAdmin(request, env, url, json, "admin", DEVICE_ID);
  }
  if (pathname === "/admin/events" || pathname.startsWith("/admin/events/")) {
    if (!env.EVENTS_ADMIN) return json({ error: "not_found" }, 404);
    if (request.method === "GET" && pathname === "/admin/events") {
      return new Response(null, { status: 308, headers: { Location: "/admin/events/", "Cache-Control": "no-store" } });
    }
    if (request.method !== "GET" &&
        (request.method !== "POST" || request.headers.get("Origin") !== origin ||
         request.headers.get("Sec-Fetch-Site") !== "same-origin")) {
      return json({ error: "origin_not_allowed" }, 403);
    }
    const headers = new Headers(request.headers);
    headers.delete("Authorization");
    headers.delete("Cookie");
    return env.EVENTS_ADMIN.fetch(new Request(request, { headers }));
  }

  if (request.method === "GET" && ["/admin/", "/admin/plans"].includes(pathname)) {
    const nonce = crypto.randomUUID();
    const page = (pathname === "/admin/" ? dashboardPage(nonce) : ADMIN_PAGE.replaceAll("ADMIN_NONCE", nonce))
      .replace("<!--EVENTS_ADMIN_LINK-->", env.EVENTS_ADMIN ? '<a class="admin-link" href="/admin/events/">Modo Evento</a>' : "");
    return new Response(page, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy": "default-src 'none'; script-src 'nonce-" + nonce +
          "'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; media-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }

  if (pathname === "/admin/api/carousel") return carouselAdmin(request, env.DB, origin);

  if (pathname === "/admin/api/starlink-costs") return costsAdmin(request, env.DB, url, json);
  if (pathname === "/admin/api/manual-access") {
    return manualAdmin(request, env.DB, DEVICE_ID, url, json,
      { controlled: usesModeControl(env), available: Boolean(env.EVENTS_EDGE) });
  }

  if (request.method === "PATCH" && pathname === "/admin/api/asset-names") {
    if (request.headers.get("Origin") !== origin) return json({ error: "origin_not_allowed" }, 403);
    const result = await saveAssetName(request, env.DB, DEVICE_ID);
    return json(result.data, result.status);
  }

  if (request.method === "GET" && pathname === "/admin/api/overview") {
    return json(await readOverview(env.DB, DEVICE_ID));
  }
  if (request.method === "GET" && ["/admin/api/sales", "/admin/exports/sales.csv"].includes(pathname)) {
    const period = url.searchParams.get("period") ?? "today";
    if (!["today", "week"].includes(period)) return json({ error: "invalid_period" }, 400);
    if (pathname.endsWith(".csv")) return exportSales(env.DB, period, csvCell);
    return json(await readSales(env.DB, period));
  }

  if (request.method === "GET" && pathname === "/admin/exports/checkout-emails.csv") {
    return checkoutEmailExport(env, url);
  }

  const fields = "id, name, description, price_cents, duration_seconds, active";
  if (request.method === "GET" && pathname === "/admin/api/plans") {
    const { results } = await env.DB.prepare(
      "SELECT " + fields + " FROM plans ORDER BY duration_seconds, id"
    ).bind().all();
    return json({ plans: results });
  }

  const planRoute = pathname.match(/^\/admin\/api\/plans\/([A-Za-z0-9_-]{1,64})$/);
  if (request.method !== "PATCH" || !planRoute) return json({ error: "not_found" }, 404);
  if (request.headers.get("Origin") !== origin) return json({ error: "origin_not_allowed" }, 403);
  const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return json({ error: "invalid_content_type" }, 415);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_plan" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : null;
  const { price_cents: price, duration_seconds: duration, active } = body || {};
  if (!name || name.length > 80 || description === null || description.length > 240 ||
      !Number.isInteger(price) || price < 1 || price > 999999999 ||
      !Number.isInteger(duration) || duration < 1 || duration > 31536000 ||
      typeof active !== "boolean") {
    return json({ error: "invalid_plan" }, 400);
  }
  const plan = await env.DB.prepare(
    "UPDATE plans SET name = ?, description = ?, price_cents = ?, duration_seconds = ?, active = ?" +
    " WHERE id = ? RETURNING " + fields
  ).bind(name, description, price, duration, Number(active), planRoute[1]).first();
  return plan ? json({ plan }) : json({ error: "plan_not_found" }, 404);
}

const worker = {
  async scheduled(_controller, env) {
    await resumeConfirmedPayments(env);
    if (env.PAYMENT_PROVIDER !== "disabled") await reconcilePendingPayments(env);
    await reconcileGuestVerifications(env);
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (env.FLASH_MODE_CONTROL === "exclusive" && !env.EVENTS_EDGE &&
        (path.startsWith("/fluxo-evento/") || path === "/device/queue" ||
         path === "/payments/orders" || path === "/payments/session")) {
      return json({ error: "mode_unavailable" }, 503);
    }
    if (path.startsWith("/fluxo-evento/")) {
      const guestRoute = /^\/fluxo-evento\/(?:atual|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(?:session|state|request|verify(?:-v1)?))$/;
      if (url.origin !== PAID_HOMOLOGATION_ORIGIN || !env.EVENTS_GUEST || !guestRoute.test(path)) {
        return json({ error: "not_found" }, 404);
      }
      if (request.method !== "POST" && request.method !== "OPTIONS") {
        return json({ error: "method" }, 405, { Allow: "POST, OPTIONS" });
      }
      if (env.FLASH_DEVICE_ID_SOURCE === "routerboard" &&
          (!env.EVENT_SINGLE_ORIGIN || request.headers.get("Origin") !== env.EVENT_SINGLE_ORIGIN)) {
        return json({ error: "not_found" }, 404);
      }
      if (env.FLASH_DEVICE_ID_SOURCE === "routerboard" && guestVerifyEnabled(env) &&
          path.endsWith("/verify") && request.method === "POST") {
        return json({ error: "verify_v1_required" }, 409, {
          "Access-Control-Allow-Origin": request.headers.get("Origin"), "Vary": "Origin"
        });
      }
      const headers = new Headers();
      for (const name of ["Origin", "Content-Type", "X-Event-Session", "Access-Control-Request-Method", "Access-Control-Request-Headers"]) {
        if (request.headers.has(name)) headers.set(name, request.headers.get(name));
      }
      if (path.endsWith("/verify-v1") && request.method === "POST") {
        return verifyWithRecovery(request, env, headers, path.split("/")[2], DEVICE_ID);
      }
      const forward = () => env.EVENTS_GUEST.fetch(new Request(request, { headers }));
      if (!env.EVENTS_EDGE || request.method === "OPTIONS") return forward();
      try {
        if (path.endsWith("/atual") || path.endsWith("/state")) {
          const { mode } = await currentMode(env);
          if (mode === "drain-event" && path.endsWith("/state")) return forward();
          if (mode === "event") {
            const response = await forward();
            if (!path.endsWith("/atual") || !response.ok) return response;
            const current = await response.clone().json();
            if (current.status !== "paid") {
              return current.status === "event" && guestVerifyEnabled(env)
                ? Response.json({ ...current, verifyProtocol: "v1" }, { headers: response.headers })
                : response;
            }
            // An empty event calendar must not redirect to a disabled checkout.
            return json({ status: "paused" }, 200, { "Access-Control-Allow-Origin": request.headers.get("Origin") || "null",
              "Vary": "Origin", "Cache-Control": "no-store" });
          }
          const origin = request.headers.get("Origin");
          return json({ status: mode === "paid" ? "paid" : "paused" }, 200,
            { "Access-Control-Allow-Origin": origin || "null", "Cache-Control": "no-store", "Vary": "Origin" });
        }
        return await admitted(env, "event", forward, () => json({ error: "event_inactive" }, 409));
      } catch { return json({ error: "mode_unavailable" }, 503); }
    }

    // Dedicated public hostname: serve only the institutional Flash Wi-Fi site.
    // Keep the captive portal and admin/API endpoints isolated on their existing hostnames.
    if (url.hostname === "flashwifi.sevenservicos-ap.com.br") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Not found", { status: 404 });
      }
      if (path === "/" || path === "/index.html") {
        const assetUrl = new URL(request.url);
        assetUrl.pathname = "/site/";
        return env.ASSETS.fetch(new Request(assetUrl, request));
      }
      if (path === "/site") {
        return Response.redirect("https://flashwifi.sevenservicos-ap.com.br/", 301);
      }
      if (path.startsWith("/site/")) return env.ASSETS.fetch(request);
      return new Response("Not found", { status: 404 });
    }

    if (path.startsWith("/media/events/")) {
      if (request.method !== "GET" || !env.EVENTS_ADMIN) return new Response(null, { status: 404 });
      const parts = path.slice("/media/events/".length).split("/");
      if (parts.length !== 2 || !/^[a-f0-9-]{36}$/i.test(parts[0]) || !/^[a-f0-9-]{36}$/i.test(parts[1])) {
        return new Response(null, { status: 404 });
      }
      const headers = new Headers(request.headers);
      headers.delete("Authorization");
      headers.delete("Cookie");
      return env.EVENTS_ADMIN.fetch(new Request(request, { headers }));
    }

    if (path === "/admin" || path.startsWith("/admin/")) {
      try {
        return await admin(request, env, url);
      } catch {
        return json({ error: "admin_request_failed" }, 500);
      }
    }

    if (request.method === "GET" && (path === "/portal-carousel" || path.startsWith("/portal-carousel/"))) {
      return carouselPublic(request, env.DB, path);
    }

    if (path === "/healthz" && request.method === "GET") {
      try {
        const { results } = await env.DB.prepare(
          `SELECT id, name, price_cents, duration_seconds
           FROM plans ORDER BY duration_seconds`
        ).all();
        return json({ ok: true, database: "connected", plans: results });
      } catch {
        return json({ ok: false, error: "database_query_failed" }, 500);
      }
    }

    if (path === "/portal/manual-status" && request.method === "POST") {
      try { return await manualPortalStatus(request, env.DB, DEVICE_ID, url, json); }
      catch { return json({ active: false }, 503, { "Cache-Control": "no-store" }); }
    }

    if (path === "/plans" && request.method === "GET") {
      const { results } = await env.DB.prepare(
        `SELECT id, name, description, price_cents, duration_seconds FROM plans WHERE active = 1
         AND price_cents > 0 AND duration_seconds > 0 ORDER BY duration_seconds`
      ).bind().all();
      return json({ plans: results });
    }

    if (["/payments/orders", "/payments/status", "/payments/session", "/payments/reconcile"].includes(path)) {
      const corsHeaders = portalOrigin(request, env);
      if (!corsHeaders) return json({ error: "portal_origin_not_allowed" }, 403);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
      if (path === "/payments/session" && request.method === "POST") {
        try {
          const run = () => openCheckout(request, env, corsHeaders);
          return await (env.EVENTS_EDGE ? admitted(env, "paid", run,
            () => json({ error: "paid_inactive" }, 409, corsHeaders)) : run());
        } catch {
          return json({ error: "checkout_session_failed" }, 500, corsHeaders);
        }
      }
      if (path === "/payments/orders" && request.method === "POST") {
        try {
          const run = () => createOrResumePayment(request, env, corsHeaders);
          return await (env.EVENTS_EDGE ? admitted(env, "paid", run,
            () => json({ error: "paid_inactive" }, 409, corsHeaders)) : run());
        } catch {
          return json({ error: "payment_request_failed" }, 500, corsHeaders);
        }
      }
      if (path === "/payments/reconcile" && request.method === "POST") {
        try {
          return await reconcilePayment(request, env, corsHeaders);
        } catch {
          return json({ error: "payment_reconciliation_failed" }, 500, corsHeaders);
        }
      }
      if (path === "/payments/status" && request.method === "GET") {
        const orderId = url.searchParams.get("order_id");
        if (!validOrderId(orderId)) return json({ error: "invalid_order_id" }, 400, corsHeaders);
        try {
          return await orderStatus(orderId, env, corsHeaders);
        } catch {
          return json({ error: "order_status_unavailable" }, 500, corsHeaders);
        }
      }
      return json({ error: "method_not_allowed" }, 405, corsHeaders);
    }

    if (path === "/webhooks/mercadopago" && request.method === "POST") {
      try {
        return await processOrderWebhook(request, env, url);
      } catch {
        return json({ error: "webhook_processing_failed" }, 500);
      }
    }

    const scopedEvents = env.FLASH_EVENT_EXECUTOR === "dedicated";
    const eventQueueOrAck = (path === "/device/queue" || path === "/device/ack") && url.searchParams.has("source");
    const dedicatedRoute = scopedEvents && (eventQueueOrAck || path === "/device/event-mode");
    if (dedicatedRoute) {
      if (url.origin !== PAID_HOMOLOGATION_ORIGIN || !env.EVENTS_EDGE ||
          url.searchParams.getAll("source").length !== 1 || url.searchParams.get("source") !== "event" ||
          url.searchParams.has("binding")) return json({ error: "not_found" }, 404);
      if (!authorizedEventDevice(request, env)) return unauthorized();
      if (path === "/device/event-mode") {
        if (request.method !== "GET") return json({ error: "method" }, 405, { Allow: "GET" });
        const headers = { "Cache-Control": "no-store" };
        try {
          const { mode } = await currentMode(env);
          return json({ mode }, 200, headers);
        } catch {
          return json({ error: "event_unavailable" }, 503, headers);
        }
      }
    }
    const deviceRoutes = ["/device/ping", "/device/queue", "/device/ack", "/device/telemetry", "/device/manual-queue", "/device/manual-ack"];
    if (!dedicatedRoute && deviceRoutes.includes(path) && !authorized(request, env)) return unauthorized();
    // The shared edge identifies itself on the commercial poll, on event commands
    // and on ping. Independent manual and telemetry clients retain their contract.
    if (["/device/ping", "/device/queue", "/device/ack"].includes(path) && !matchesBenchRouter(request, env)) {
      return unauthorized();
    }

    // Recovery is HML-only, authenticated, and admitted only in Event mode.
    if (path === "/device/recover" || path === "/device/permit") {
      const key = env.FLASH_EVENT_RECOVERY_TOKEN;
      const supplied = request.headers.get("Authorization") || "";
      if (scopedEvents ? !authorizedEventDevice(request, env, true) :
          (!validEventDeviceToken(key) ||
          !constantTimeEqual(supplied, `Bearer ${key}`) || authorized(request, env) ||
          !matchesBenchRouter(request, env))) return unauthorized();
      if (url.origin !== PAID_HOMOLOGATION_ORIGIN || !env.EVENTS_EDGE ||
          url.searchParams.get("source") !== "event" || url.searchParams.has("binding") ||
          (scopedEvents && url.searchParams.getAll("source").length !== 1)) return json({ error: "not_found" }, 404);
      if (request.method !== "POST") return json({ error: "method" }, 405);
      const permit = path === "/device/permit";
      const data = await readRecovery(request, permit);
      if (!data) return json({ error: "invalid_event_request" }, 400);
      try {
        const forward = () => env.EVENTS_EDGE.fetch(new Request("https://edge.invalid/device/events/" + (permit ? "permit" : "recover"), {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data), redirect: "manual"
        }));
        return await admitted(env, "event", forward, async () => {
          if (data.orphan && (await currentMode(env)).mode === "drain-event") return forward();
          return json({ error: "event_inactive" }, 409);
        });
      } catch {
        return json({ error: "event_unavailable" }, 503);
      }
    }

    // Only the HML edge opts in. Never fall through to a commercial claim or ACK.
    if (eventQueueOrAck) {
      if (url.origin !== PAID_HOMOLOGATION_ORIGIN || !env.EVENTS_EDGE ||
          url.searchParams.get("source") !== "event") return json({ error: "not_found" }, 404);
      if (request.method !== "POST") return json({ error: "method" }, 405);
      const binding = url.searchParams.get("binding");
      const queue = path === "/device/queue";
      if (binding !== null && !(queue ? binding === "claim" : ["prepared", "observed"].includes(binding))) {
        return json({ error: "invalid_binding" }, 400);
      }
      const maintenance = queue && binding === null && url.searchParams.get("maintenance") === "1";
      const replay = queue && binding === null && url.searchParams.get("replay") === "1";
      const strict = typeof env.FLASH_EVENT_RECOVERY_TOKEN === "string" && env.FLASH_EVENT_RECOVERY_TOKEN.length > 0;
      const claimOperation = maintenance || (strict && !replay) ? "maintenance" : replay ? "claim?replay=1" : "claim";
      const operation = binding === null ? (queue ? claimOperation : strict ? "ack?strict=1" : "ack") : "single/" + binding;
      try {
        // Private service binding. Never relay the device credential or caller-supplied host.
        const forward = (op) => env.EVENTS_EDGE.fetch(new Request("https://edge.invalid/device/events/" + op, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: queue ? "{}" : request.body, duplex: "half", redirect: "manual"
        }));
        if (!queue) return await forward(operation);
        return await admitted(env, "event", () => forward(operation), async () => {
          const { mode } = await currentMode(env);
          if (mode === "drain-event" && binding === null) return forward("maintenance");
          return json({ error: "event_inactive" }, 409);
        });
      } catch {
        return json({ error: "event_unavailable" }, 503);
      }
    }

    if (path === "/device/manual-queue" && request.method === "GET") {
      try {
        return json({ item: await claimManual(env.DB, DEVICE_ID,
          { controlled: usesModeControl(env), available: Boolean(env.EVENTS_EDGE) }) || null });
      }
      catch { return json({ error: "manual_queue_failed" }, 500); }
    }

    if (path === "/device/manual-ack" && request.method === "POST") {
      try { return await acknowledgeManual(request, env.DB, DEVICE_ID, json); }
      catch { return json({ error: "manual_ack_failed" }, 500); }
    }

    if (path === "/device/telemetry" && request.method === "POST") {
      try {
        const telemetryKey = env.FLASH_TELEMETRY_HMAC_KEY || env.FLASH_DEVICE_TOKEN;
        if (typeof telemetryKey !== "string" || !telemetryKey) {
          return json({ error: "telemetry_key_unavailable" }, 503);
        }
        const result = await ingestTelemetry(request, env.DB, DEVICE_ID, telemetryKey);
        return json(result, result.ok ? 200 : 400);
      } catch {
        return json({ error: "telemetry_write_failed" }, 500);
      }
    }

    if (path === "/device/ping" && request.method === "GET") {
      return json({ ok: true, authenticated: true, device: DEVICE_ID,
        ...(env.FLASH_DEVICE_ID_SOURCE === "routerboard" ? { eventDevice: env.EVENT_DEVICE_ID } : {}) });
    }

    if (path === "/device/queue" && request.method === "GET") {
      try {
        const state = env.EVENTS_EDGE ? await currentMode(env) : null;
        if (state && state.mode !== "paid") {
          return json({ ok: true, device: DEVICE_ID, mode: state.mode, item: null }, 200, { "Cache-Control": "no-store" });
        }
        const paidGuard = state ? "AND EXISTS (SELECT 1 FROM flash_mode WHERE id=1 AND mode='paid' AND revision=?)" : "";
        const revision = state ? [state.revision] : [];
        await env.DB.prepare(`
          UPDATE device_queue
          SET status = 'failed', last_error = 'claim_expired_max_attempts',
              acknowledged_at = CURRENT_TIMESTAMP
          WHERE device_id = ? AND status = 'claimed'
            AND claimed_at <= datetime('now', '-${CLAIM_TIMEOUT_MINUTES} minutes')
            AND attempts >= ?
            ${paidGuard}
        `).bind(DEVICE_ID, MAX_ATTEMPTS, ...revision).run();

        await env.DB.prepare(`
          UPDATE device_queue
          SET status = 'pending', claim_token = NULL, claimed_at = NULL,
              last_error = 'claim_expired'
          WHERE device_id = ? AND status = 'claimed'
            AND claimed_at <= datetime('now', '-${CLAIM_TIMEOUT_MINUTES} minutes')
            AND attempts < ?
            ${paidGuard}
        `).bind(DEVICE_ID, MAX_ATTEMPTS, ...revision).run();

        const claimToken = crypto.randomUUID();
        const item = await env.DB.prepare(`
          UPDATE device_queue
          SET status = 'claimed', claimed_at = CURRENT_TIMESTAMP,
              claim_token = ?, attempts = attempts + 1
          WHERE id = (
            SELECT id FROM device_queue
            WHERE device_id = ? AND status = 'pending' AND attempts < ?
              AND NOT EXISTS (SELECT 1 FROM manual_access m
                WHERE m.device = device_queue.device_id AND m.mac = device_queue.client_id
                AND m.status IN ('granting','active','revoking'))
            ORDER BY created_at LIMIT 1
          ) AND status = 'pending'
          ${paidGuard}
          RETURNING id, order_id, client_id, duration_seconds, claim_token, attempts
        `).bind(claimToken, DEVICE_ID, MAX_ATTEMPTS, ...revision).first();

        return json({ ok: true, device: DEVICE_ID, ...(state ? { mode: "paid" } : {}), item: item || null });
      } catch {
        return json({ ok: false, error: "queue_query_failed" }, 500);
      }
    }

    if (path === "/device/ack" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (!body || typeof body.id !== "string" || typeof body.claim_token !== "string" ||
          typeof body.success !== "boolean") {
        return json({ error: "invalid_request" }, 400);
      }

      const detail = typeof body.result === "string" ? body.result.slice(0, 500) : "";
      const expiry = body.access_expires_at;
      if (expiry !== undefined && (!body.success || !Number.isSafeInteger(expiry) ||
          expiry <= 0 || expiry > Math.floor(Date.now() / 1000) + 86460)) {
        return json({ error: "invalid_expiry" }, 400);
      }
      const result = expiry === undefined ? detail : JSON.stringify({ detail, access_expires_at: expiry });
      try {
        const updated = await recordAck(env, body, result);
        if (updated) return json({ ok: true, ...updated });
        return json({ error: "claim_not_found" }, 409);
      } catch {
        return json({ ok: false, error: "ack_failed" }, 500);
      }
    }

    if (env.ASSETS && request.method === "GET") return env.ASSETS.fetch(request);
    return new Response("Not found", { status: 404 });
  }
};

export default worker;

function checkCoordinatedProfile(env) {
  const missing = [];
  if (env.FLASH_MODE_CONTROL !== "exclusive") missing.push("FLASH_MODE_CONTROL=exclusive");
  if (typeof env.DB?.prepare !== "function" || typeof env.DB?.batch !== "function") missing.push("DB");
  for (const binding of ["EVENTS_EDGE", "EVENTS_GUEST", "EVENTS_ADMIN"]) {
    if (typeof env[binding]?.fetch !== "function") missing.push(binding);
  }
  if (env.PAYMENT_PROVIDER === "bb" && typeof env.BB_MTLS?.fetch !== "function") missing.push("BB_MTLS");
  if (!missing.length) return true;
  console.error("FlashWiFi HML configuration invalid. Required:", missing.join(", "));
  return false;
}

// Both manifests targeting the coordinated D1 use this entrypoint, including cron.
export const coordinatedWorker = {
  fetch(request, env, ctx) {
    if (!checkCoordinatedProfile(env)) return json({ error: "mode_unavailable" }, 503, { "Cache-Control": "no-store" });
    return worker.fetch(request, env, ctx);
  },
  async scheduled(controller, env, ctx) {
    if (!checkCoordinatedProfile(env)) throw Error("FlashWiFi HML configuration invalid");
    return worker.scheduled(controller, env, ctx);
  }
};
