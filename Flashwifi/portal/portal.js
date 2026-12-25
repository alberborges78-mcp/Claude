'use strict';

function portalStorage(name) {
  const memory = new Map();
  return {
    getItem(key) {
      if (memory.has(key)) return memory.get(key);
      try { return globalThis[name].getItem(key); }
      catch { return null; }
    },
    setItem(key, value) {
      memory.set(key, String(value));
      try { globalThis[name].setItem(key, value); }
      catch { /* The captive browser may restrict storage. */ }
    },
    removeItem(key) {
      memory.set(key, null);
      try { globalThis[name].removeItem(key); }
      catch { /* Keep the removal in memory for this page. */ }
    }
  };
}

const localState = portalStorage('localStorage');
const sessionState = portalStorage('sessionStorage');
const byId = (id) => document.getElementById(id);
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (utc) => new Date(utc.replace(' ', 'T') + 'Z');
const source = new URLSearchParams(location.hash.slice(1));
const mac = (source.get('mac') || '').toUpperCase();
history.replaceState(null, '', location.pathname);
const deviceKey = 'flashwifi-device';
const clientId = /^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac) ? mac : localState.getItem(deviceKey);
const prefix = 'flashwifi-' + clientId + '-';
const addressKey = prefix + 'ip';
const portalIp = source.get('ip') || '';
if (clientId && /^10\.88\.50\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4])$/.test(portalIp)) {
  sessionState.setItem(addressKey, portalIp);
}
const clientIp = clientId ? sessionState.getItem(addressKey) : null;
let accessTimer;
let order = null;
try {
  order = JSON.parse(localState.getItem(prefix + 'order') || 'null');
} catch {
  localState.removeItem(prefix + 'order');
}
let sessionId = localState.getItem(prefix + 'session') || crypto.randomUUID();
let deadline;
let selectedPlan;
let selectionInProgress = false;
let poll;
let deadlineTimer;
let paymentDeadline;
let expiryRequiresConfirmation = true;
let paymentTimer;
let nextPaymentReconciliationAt = 0;
const trialKey = prefix + 'trial-until';
const trialSeconds = source.get('trial');
let trialUntil = Number(sessionState.getItem(trialKey)) || 0;
if (clientId && trialSeconds !== null) {
  const seconds = Number(trialSeconds);
  trialUntil = Date.now() + (Number.isInteger(seconds) && seconds > 0 && seconds <= 120 ? seconds : 120) * 1000;
  sessionState.setItem(trialKey, String(trialUntil));
}

const message = (value) => { byId('message').textContent = value; };

if (clientId) {
  localState.setItem(deviceKey, clientId);
  localState.setItem(prefix + 'session', sessionId);
}

async function api(path, data, headers = {}) {
  const response = await fetch(path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data)
  } : {});
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

function formatDuration(seconds) {
  if (seconds % 3600 === 0) return (seconds / 3600).toLocaleString('pt-BR') + ' h';
  if (seconds % 60 === 0) return (seconds / 60).toLocaleString('pt-BR') + ' min';
  return seconds.toLocaleString('pt-BR') + ' s';
}

function showAccess(result) {
  clearTimeout(accessTimer);
  const summary = byId('access-summary');
  summary.hidden = !result.access_ends_at;
  if (summary.hidden) return;
  const end = date(result.access_ends_at);
  byId('access-plan').textContent = 'Você comprou ' + formatDuration(result.receipt.duration_seconds);
  byId('access-ip').textContent = clientIp || 'Indisponível nesta sessão';
  byId('access-end').textContent = end.toLocaleTimeString('pt-BR');
  function updateRemaining() {
    const seconds = Math.max(0, Math.ceil((end.getTime() - Date.now()) / 1000));
    if (!result.access_active || !seconds) {
      byId('access-remaining').textContent = '00:00';
      byId('navigate').hidden = true;
      byId('new-order').hidden = false;
      message('Seu tempo expirou. Você pode comprar mais tempo.');
      return;
    }
    byId('access-remaining').textContent =
      String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    accessTimer = setTimeout(updateRemaining, 1000);
  }
  updateRemaining();
}

function showReceipt(result) {
  clearTimeout(paymentTimer);
  paymentDeadline = undefined;
  byId('new-order').hidden = true;
  byId('new-order').textContent = 'Comprar mais tempo';
  const info = result.receipt;
  byId('reference').textContent = result.order_id;
  byId('amount').textContent = money.format(info.amount_cents / 100);
  byId('duration').textContent = formatDuration(info.duration_seconds);
  byId('confirmed').textContent = date(info.confirmed_at).toLocaleString('pt-BR');
  byId('provider').textContent = info.provider_reference || '—';
  byId('portal-heading').textContent = result.access_active ? 'Acesso liberado' : 'Pagamento confirmado';
  byId('intro').hidden = true;
  byId('receipt').hidden = false;
  byId('pix').hidden = true;
  byId('checkout').hidden = true;
  byId('plans').hidden = true;
  byId('navigate').hidden = !result.access_active;
  byId('resume').hidden = true;
  showAccess(result);
}

function startPolling() {
  clearTimeout(poll);
  poll = setTimeout(checkStatus, 5000);
}

function updatePaymentCountdown() {
  clearTimeout(paymentTimer);
  if (!Number.isFinite(paymentDeadline)) return false;
  const remaining = paymentDeadline - Date.now();
  if (remaining <= 0) {
    byId('pix-countdown').textContent = '';
    byId('pix').hidden = true;
    byId('resume').hidden = true;
    byId('new-order').textContent = 'Gerar novo Pix';
    byId('new-order').hidden = expiryRequiresConfirmation;
    message('O prazo para pagar terminou. Se você já pagou, aguarde a confirmação.');
    return true;
  }
  const seconds = Math.ceil(remaining / 1000);
  const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
  const rest = String(seconds % 60).padStart(2, '0');
  byId('pix-countdown').textContent = 'Pague em até ' + minutes + ':' + rest + '.';
  paymentTimer = setTimeout(updatePaymentCountdown, remaining % 1000 || 1000);
  return false;
}

async function checkStatus() {
  if (!order) return;
  try {
    let result = await api('/payments/status?order_id=' + encodeURIComponent(order.id));
    if (result.payment_status === 'pending' && Date.now() >= nextPaymentReconciliationAt) {
      nextPaymentReconciliationAt = Date.now() + 30000;
      result = await api('/payments/reconcile', { order_id: order.id }).catch(() => result);
    }
    if (result.status === 'payment_expired' && !result.receipt) {
      resetLocalOrder();
      return;
    }
    expiryRequiresConfirmation = result.requires_expiry_confirmation !== false;
    if (result.receipt) {
      showReceipt(result);
      if (result.access_active) {
        message('Acesso liberado até ' + date(result.access_ends_at).toLocaleTimeString('pt-BR') + '.');
      } else if (result.status === 'access_expired') {
        byId('new-order').hidden = false;
        message('Seu tempo expirou. Você pode comprar mais tempo.');
        return;
      } else {
        message(result.queue_status === 'failed'
          ? 'Pagamento confirmado. A liberação precisa de atendimento. Guarde o número do pedido.'
          : 'Pagamento confirmado. Liberando seu acesso…');
      }
    } else {
      if (result.payment_expires_at) paymentDeadline = date(result.payment_expires_at).getTime();
      if (!updatePaymentCountdown()) {
        message('Aguardando a confirmação do Pix…');
        byId('resume').hidden = !byId('pix').hidden;
      }
    }
  } catch (error) {
    if (!updatePaymentCountdown()) {
      if (error.status === 404) byId('resume').hidden = false;
      message('Consultando seu pedido. Aguarde alguns segundos.');
    }
  }
  startPolling();
}

function bankAccessUrl(mac) {
  if (!/^(?:[0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return null;
  const returnUrl = new URL('/', location.origin);
  returnUrl.hash = 'mac=' + mac;
  const login = new URL('http://10.88.50.1/login');
  login.searchParams.set('username', 'T-' + mac);
  login.searchParams.set('dst', returnUrl.href);
  return login.href;
}

async function createPix() {
  const result = await api('/payments/orders', {
    plan_id: order.plan, client_id: clientId, payer_email: byId('email').value.trim(),
    session_id: sessionId, privacy_notice_acknowledged: byId('privacy').checked
  }, { 'Idempotency-Key': order.id });
  if (result.receipt) showReceipt(result);
  if (result.payment_expires_at) {
    paymentDeadline = date(result.payment_expires_at).getTime();
    updatePaymentCountdown();
  }
  if (result.qr_code) {
    byId('code').value = result.qr_code;
    const qr = byId('qr');
    qr.hidden = true;
    qr.removeAttribute('src');
    if (result.qr_code_base64 && /^[a-zA-Z0-9+/=]+$/.test(result.qr_code_base64)) {
      qr.src = 'data:image/png;base64,' + result.qr_code_base64;
      qr.hidden = false;
    } else if (typeof qrcode === 'function') {
      try {
        const image = qrcode(0, 'M');
        image.addData(result.qr_code, 'Byte');
        image.make();
        qr.src = image.createDataURL(5, 20);
        qr.hidden = false;
      } catch {
        message('Use o código Pix copia e cola para pagar.');
      }
    }
    const bankAccess = byId('bank-access');
    const bankUrl = bankAccessUrl(clientId);
    bankAccess.hidden = true;
    if (bankUrl) bankAccess.href = bankUrl;
    byId('pix').hidden = false;
    updatePaymentCountdown();
  }
  byId('resume').hidden = true;
  byId('checkout').hidden = true;
  await checkStatus();
}

function tick() {
  const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  message(remaining ? 'Escolha seu plano em até ' + remaining + ' segundos.' : 'Janela de compra encerrada. Tente novamente mais tarde.');
  byId('buy').disabled = !remaining || !byId('privacy').checked;
  if (remaining) deadlineTimer = setTimeout(tick, 1000);
}

byId('checkout').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!byId('privacy').checked || (!order && !selectedPlan)) return;
  clearTimeout(deadlineTimer);
  byId('buy').disabled = true;
  byId('back').disabled = true;
  order ||= { id: crypto.randomUUID(), plan: selectedPlan.id };
  localState.setItem(prefix + 'order', JSON.stringify(order));
  try {
    await createPix();
  } catch (error) {
    const closed = error.status === 410;
    const busy = error.message === 'device_has_order';
    message(closed ? 'A janela de compra terminou. Tente novamente mais tarde.'
      : busy ? 'Este aparelho já tem um pedido pendente ou acesso em andamento.'
      : 'Não foi possível gerar o Pix agora. Você pode tentar novamente.');
    if (closed || busy) {
      order = null;
      localState.removeItem(prefix + 'order');
    }
    byId('buy').disabled = closed || busy;
  } finally {
    byId('back').disabled = false;
  }
});

function openPlanForm(title, buttonText) {
  byId('plans').hidden = true;
  byId('checkout').hidden = false;
  byId('selected-plan').textContent = title;
  byId('privacy').checked = false;
  byId('buy').disabled = true;
  byId('buy').textContent = buttonText;
  byId('email').focus();
}

function finishTrial() {
  if (!trialUntil || Date.now() < trialUntil) return false;
  trialUntil = 0;
  sessionState.removeItem(trialKey);
  if (order) return false;
  clearTimeout(deadlineTimer);
  selectedPlan = undefined;
  byId('checkout').hidden = true;
  if (byId('plan-list').childElementCount) {
    byId('plans').hidden = false;
    message('Os 2 minutos de internet terminaram. Escolha um plano para continuar.');
  }
  return true;
}

async function selectPlan(plan, title) {
  if (selectionInProgress) return;
  if (!clientId) {
    message('Conecte-se à rede FlashWi-fi e abra o portal pelo aviso de login do aparelho.');
    return;
  }
  selectionInProgress = true;
  const selectionTrialUntil = trialUntil;
  try {
    const checkout = await api('/payments/session', { client_id: clientId, session_id: sessionId });
    if (selectionTrialUntil && Date.now() >= selectionTrialUntil) {
      finishTrial();
      return;
    }
    deadline = date(checkout.expires_at).getTime();
    selectedPlan = plan;
    openPlanForm(title, 'Gerar Pix');
    tick();
  } catch (error) {
    message(error.status === 410 ? 'Janela de compra encerrada. Tente novamente mais tarde.'
      : 'Portal indisponível no momento. Tente novamente.');
  } finally {
    selectionInProgress = false;
  }
}

byId('privacy').onchange = () => {
  byId('buy').disabled = !byId('privacy').checked || (!order && deadline <= Date.now());
};
byId('back').onclick = () => {
  clearTimeout(deadlineTimer);
  byId('checkout').hidden = true;
  if (order) {
    byId('resume').hidden = false;
    byId('resume').focus();
  } else {
    message('');
    byId('plans').hidden = false;
    byId('plan-list').querySelector('button')?.focus();
  }
};
byId('resume').onclick = () => {
  if (order) openPlanForm('Plano do pedido anterior', 'Recuperar QR Code');
};
byId('copy').onclick = async () => {
  const copy = byId('copy');
  const bankAccess = byId('bank-access');
  if (!bankAccess.hasAttribute('href') || byId('pix').hidden || !byId('code').value) return;
  copy.disabled = true;
  try {
    await navigator.clipboard.writeText(byId('code').value);
  } catch {
    if (byId('pix').hidden) return;
    byId('code').focus();
    byId('code').select();
    bankAccess.hidden = false;
    message('Copie o código selecionado e toque em “Já copiei o Pix”.');
    return;
  } finally {
    copy.disabled = false;
  }
  if (byId('pix').hidden) return;
  message('Pix copiado. Abra o app do banco para pagar.');
  location.assign(bankAccess.href);
};
function resetLocalOrder() {
  clearTimeout(accessTimer);
  clearTimeout(poll);
  clearTimeout(paymentTimer);
  localState.removeItem(prefix + 'order');
  localState.removeItem(prefix + 'session');
  location.reload();
}
byId('new-order').onclick = resetLocalOrder;
byId('print').onclick = () => window.print();

async function start() {
  if (clientId && order) return checkStatus();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    let plans;
    try {
      const response = await fetch('/plans', { signal: controller.signal });
      if (!response.ok) throw new Error('plans_unavailable');
      ({ plans } = await response.json());
    } finally {
      clearTimeout(timeout);
    }
    if (!plans.length) return message('Nenhum plano disponível no momento.');
    for (const plan of plans) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'plan';
      const price = money.format(plan.price_cents / 100);
      for (const [name, content] of [
        ['plan-name', plan.name], ['plan-price', price], ['plan-detail', plan.description]
      ]) {
        if (!content) continue;
        const part = document.createElement('span');
        part.className = name;
        part.textContent = content;
        card.append(part);
      }
      card.onclick = () => selectPlan(plan, plan.name + ' · ' + price);
      byId('plan-list').append(card);
    }
    byId('plans').hidden = false;
    message(clientId ? '' : 'Conecte-se à rede FlashWi-fi para comprar um plano.');
  } catch {
    message('Portal indisponível no momento. Tente novamente.');
  }
}
function watchAndroidManualAccess() {
  if (!clientId || !clientIp || !/Android/i.test(navigator.userAgent) || order) return;
  let waitingForAccess = false;

  async function check() {
    if (order) return;
    if (!document.hidden && !trialUntil && byId('checkout').hidden) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch('/portal/manual-status', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mac: clientId, ip: clientIp }), signal: controller.signal
        });
        if (response.ok) {
          const { active } = await response.json();
          if (active === false) waitingForAccess = true;
          if (active === true && waitingForAccess && !order &&
              !trialUntil && byId('checkout').hidden) {
            message('Acesso liberado. Voc\u00ea j\u00e1 pode navegar.');
            location.reload();
            return;
          }
        }
      } catch {
        // A failed request is not a confirmation about the access state.
      } finally {
        clearTimeout(timeout);
      }
    }
    setTimeout(check, 4000);
  }
  check();
}

watchAndroidManualAccess();
start().finally(() => {
  if (!trialUntil || finishTrial()) return;
  setTimeout(finishTrial, Math.max(0, trialUntil - Date.now()));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) finishTrial();
  });
  window.addEventListener('pageshow', finishTrial);
});
