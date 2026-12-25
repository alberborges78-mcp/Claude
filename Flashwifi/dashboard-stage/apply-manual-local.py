from pathlib import Path
root = Path(__file__).resolve().parent.parent

def change(name, pairs):
    path = root / name
    raw = path.read_bytes()
    nl = "\r\n" if b"\r\n" in raw else "\n"
    source = raw.decode("utf-8").replace("\r\n", "\n")
    for old, new in pairs:
        if source.count(old) != 1:
            raise ValueError(f"{name}: {old[:90]}")
        source = source.replace(old, new)
    path.write_bytes(source.replace("\n", nl).encode("utf-8"))

change("worker.js", [
    ('const DEVICE_ID = "FLASH-WIFI";', 'import { manualAdmin, claimManual, acknowledgeManual } from "./manual-access.mjs";\n\nconst DEVICE_ID = "FLASH-WIFI";'),
    ('  if (request.method === "GET" && pathname === "/admin/api/overview") {',
     '  if (pathname === "/admin/api/manual-access") return manualAdmin(request, env.DB, DEVICE_ID, url, json);\n\n  if (request.method === "GET" && pathname === "/admin/api/overview") {'),
    ('"/device/ack", "/device/telemetry"];', '"/device/ack", "/device/telemetry", "/device/manual-queue", "/device/manual-ack"];'),
    ('    if (path === "/device/telemetry" && request.method === "POST") {', '''    if (path === "/device/manual-queue" && request.method === "GET") {
      try { return json({ item: await claimManual(env.DB, DEVICE_ID) || null }); }
      catch { return json({ error: "manual_queue_failed" }, 500); }
    }

    if (path === "/device/manual-ack" && request.method === "POST") {
      try { return await acknowledgeManual(request, env.DB, DEVICE_ID, json); }
      catch { return json({ error: "manual_ack_failed" }, 500); }
    }

    if (path === "/device/telemetry" && request.method === "POST") {'''),
    ('ingestTelemetry(request, env.DB, DEVICE_ID)', 'ingestTelemetry(request, env.DB, DEVICE_ID, env.FLASH_DEVICE_TOKEN)'),
    ('''WHERE device_id = ? AND status = 'pending' AND attempts < ?
            ORDER BY created_at LIMIT 1''', '''WHERE device_id = ? AND status = 'pending' AND attempts < ?
              AND NOT EXISTS (SELECT 1 FROM manual_access m
                WHERE m.device = device_queue.device_id AND m.mac = device_queue.client_id
                AND m.status IN ('granting','active','revoking'))
            ORDER BY created_at LIMIT 1''')
])

change("dashboard.mjs", [
    ('import { DASHBOARD_HTML }', 'import { validMac } from "./manual-access.mjs";\nimport { DASHBOARD_HTML }'),
    ('ingestTelemetry(request, db, device)', 'ingestTelemetry(request, db, device, deviceToken)'),
    ('  const snapshot = {', '''  const encoder = new TextEncoder();
  const key = sample.clients.some(row => validMac(row?.mac)) ?
    await crypto.subtle.importKey("raw", encoder.encode(deviceToken), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]) : null;
  const clients = await Promise.all(sample.clients.map(async row => {
    const mac = validMac(row?.mac) ? row.mac : undefined;
    let client_key;
    if (mac) {
      const digest = await crypto.subtle.sign("HMAC", key, encoder.encode("manual-access:" + device + ":" + mac));
      const hex = Array.from(new Uint8Array(digest, 0, 16), byte => byte.toString(16).padStart(2, "0")).join("");
      client_key = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
    }
    return {
      mac, client_key, name: typeof row?.name === "string" ? row.name.slice(0, 80) : "",
      ip: typeof row?.ip === "string" ? row.ip.slice(0, 45) : "",
      access: row?.access, remaining_seconds: row?.remaining_seconds,
      download_bytes: row?.download_bytes, upload_bytes: row?.upload_bytes
    };
  }));
  const snapshot = {'''),
    ('''    clients: sample.clients.map(row => ({
      name: row?.name, ip: row?.ip, access: row?.access,
      remaining_seconds: row?.remaining_seconds,
      download_bytes: row?.download_bytes, upload_bytes: row?.upload_bytes
    })),''', '    clients,'),
    ('''  const row = latest.results[0];
  return {
    now, sample: row ? { ...JSON.parse(row.snapshot), sampled_at: row.sampled_at } : null,''',
     '''  const row = latest.results[0];
  const sample = row ? { ...JSON.parse(row.snapshot), sampled_at: row.sampled_at } : null;
  if (sample) sample.clients = sample.clients.map(({ mac, ...client }) => client);
  return {
    now, sample,''')
])

change("manual-access.mjs", [
    ("""WHERE device = ? AND (status = 'pending' OR
        (status IN ('granting','revoking') AND (claimed_at IS NULL OR claimed_at <= ?)))""",
     """WHERE device = ? AND ((status = 'pending' AND NOT EXISTS (
        SELECT 1 FROM device_queue q WHERE q.device_id = manual_access.device
          AND q.client_id = manual_access.mac AND q.status IN ('pending','claimed'))) OR
        (status IN ('granting','revoking') AND (claimed_at IS NULL OR claimed_at <= ?)))""")
])

change("dashboard-stage/telemetry-template.rsc", [
    ('"name"=$hostName;"ip"=$hostIp;', '"name"=$hostName;"ip"=$hostIp;"mac"=$hostMac;'),
])

change("worker.test.mjs", [
    ('''  .replace('"./dashboard.mjs"', JSON.stringify(new URL('./dashboard.mjs', import.meta.url).href));''',
     '''  .replace('"./dashboard.mjs"', JSON.stringify(new URL('./dashboard.mjs', import.meta.url).href))
  .replace('"./manual-access.mjs"', JSON.stringify(new URL('./manual-access.mjs', import.meta.url).href));'''),
    ('''  db.exec(readFileSync(new URL("./dashboard-telemetry.sql", import.meta.url), "utf8"));''',
     '''  db.exec(readFileSync(new URL("./dashboard-telemetry.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("./manual-access.sql", import.meta.url), "utf8"));''')
])

change("dashboard-page.mjs", [
    ("<th>Upload</th></tr></thead><tbody id=\"client-rows\">", "<th>Upload</th><th>Ações</th></tr></thead><tbody id=\"client-rows\">"),
    ('''</article></section>
<section id="sales"''', '''</article>
<article class="panel table-panel"><div class="panel-head"><h2>Acessos manuais</h2><small id="manual-note" role="status"></small></div>
<div class="scroll"><table><thead><tr><th>Solicitado em</th><th>Dispositivo</th><th>Duração</th><th>Motivo</th><th>Operador</th><th>Estado</th><th>Ações</th></tr></thead><tbody id="manual-rows"></tbody></table></div></article>
<dialog id="manual-dialog" aria-labelledby="manual-title" style="max-width: min(440px, 92vw); background: var(--panel); color: inherit; border: 1px solid var(--border); border-radius: 12px; padding: 24px">
<form id="manual-form">
<h2 id="manual-title">Liberar acesso</h2><p id="manual-device"></p>
<div id="manual-fields" style="display: grid; gap: 12px; margin-top: 16px">
<label>Duração <select id="manual-duration"><option value="10">10 minutos</option><option value="60">1 hora</option><option value="custom">Personalizada</option></select></label>
<label id="manual-custom-field" hidden>Minutos <input id="manual-custom" type="number" min="1" max="1440" step="1" value="30"></label>
<label>Motivo (opcional) <input id="manual-reason" maxlength="120" placeholder="Cortesia, teste técnico…"></label>
</div>
<p class="note" id="manual-result" role="status"></p><div class="tools"><button id="manual-cancel" type="button">Cancelar</button><button id="manual-submit" type="submit" class="primary">Liberar</button></div>
</form></dialog>
</section>
<section id="sales"'''),
    ('''    row.forEach(value => { tr.insertCell().textContent = value ?? "—"; });''', '''    row.forEach(value => {
      const cell = tr.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "—";
    });'''),
    ('''    row.name || "Dispositivo sem nome", row.ip, statusLabel[row.access],
    row.remaining_seconds > 0 ? Math.ceil(row.remaining_seconds / 60) + " min" : "—",
    mb(row.download_bytes), mb(row.upload_bytes)
  ]), 6, fresh ? "Nenhum aparelho para este filtro" : "Sem dados recentes");''',
     '''    row.name || "Dispositivo sem nome", row.ip, manualLabel(openManual(row.client_key)) || statusLabel[row.access],
    row.remaining_seconds > 0 ? Math.ceil(row.remaining_seconds / 60) + " min" : "—",
    mb(row.download_bytes), mb(row.upload_bytes),
    row.access === "portal" && row.client_key && !openManual(row.client_key) && manualReady ?
      actionButton("Liberar acesso", () => openManualDialog(row)) : null
  ]), 7, fresh ? "Nenhum aparelho para este filtro" : "Sem dados recentes");'''),
    ('''function refreshCurrent() {
  if (currentTab === "sales") refreshSales();
  else refreshOverview();
}''', '''let manualReady = false;
let manualItems = [];
let manualRequest = null;
let manualLoading = false;
const manualStates = {
  pending: "Aguardando liberação", granting: "Aguardando confirmação da RB", active: "Acesso manual ativo",
  revoking: "Aguardando encerramento", ended: "Encerrado", expired: "Expirado", failed: "Não liberado"
};

function openManual(key) {
  return manualItems.find(item => item.client_key === key &&
    ["pending", "granting", "active", "revoking"].includes(item.status));
}

function manualLabel(item) {
  if (!item) return "";
  if (item.status !== "active") return manualStates[item.status];
  const remaining = Math.max(0, Math.ceil((item.expires_at - Date.now() / 1000) / 60));
  return remaining ? "Acesso manual ativo · " + remaining + " min" : "Prazo encerrado · aguardando RB";
}

function actionButton(label, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.onclick = onClick;
  return button;
}

async function refreshManual() {
  if (manualLoading) return;
  manualLoading = true;
  try {
    const response = await fetch("/admin/api/manual-access", { cache: "no-store" });
    if (!response.ok) throw new Error();
    ({ items: manualItems } = await response.json());
    manualReady = true;
    update("manual-note", "Últimos 100 registros");
    tableRows("manual-rows", manualItems.map(item => [
      date(item.created_at), (item.name || "Dispositivo sem nome") + " · " + item.ip,
      item.duration / 60 + " min", item.reason || "—",
      item.operator + (item.end_operator ? " · término por " + item.end_operator : ""),
      manualLabel(item) + (item.error === "client_changed_or_account_exists" ? " · aparelho mudou de estado ou já tem acesso" :
        item.error === "router_unavailable" ? " · RB indisponível" : ""),
      ["pending", "granting", "active"].includes(item.status) ?
        actionButton("Encerrar acesso", () => openManualDialog(item, true)) : null
    ]), 7, "Nenhuma liberação manual registrada");
  } catch {
    manualReady = false;
    update("manual-note", "Não foi possível consultar os acessos manuais.");
  } finally {
    manualLoading = false;
    filterClients();
  }
}

function openManualDialog(device, end = false) {
  manualRequest = end ? { id: device.id, action: "end" } :
    { id: crypto.randomUUID(), action: "grant", client_key: device.client_key };
  byId("manual-form").reset();
  byId("manual-custom-field").hidden = true;
  byId("manual-fields").hidden = end;
  update("manual-title", end ? "Encerrar acesso" : "Liberar acesso");
  update("manual-submit", end ? "Encerrar" : "Liberar");
  update("manual-device", (device.name || "Dispositivo sem nome") + " · " + device.ip);
  update("manual-result", "");
  byId("manual-dialog").showModal();
}

byId("manual-duration").onchange = () => {
  byId("manual-custom-field").hidden = byId("manual-duration").value !== "custom";
};
byId("manual-cancel").onclick = () => byId("manual-dialog").close();
byId("manual-form").onsubmit = async event => {
  event.preventDefault();
  const button = byId("manual-submit");
  if (button.disabled || !manualRequest) return;
  const payload = { ...manualRequest };
  if (payload.action === "grant") {
    const selected = byId("manual-duration").value;
    const minutes = selected === "custom" ? byId("manual-custom").valueAsNumber : Number(selected);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      update("manual-result", "Informe de 1 a 1440 minutos.");
      return;
    }
    payload.duration = minutes * 60;
    payload.reason = byId("manual-reason").value.trim();
  }
  button.disabled = true;
  update("manual-result", "Enviando solicitação…");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    });
    if (response.status === 409) {
      update("manual-result", "A situação do aparelho mudou. Consulte a lista atualizada.");
      await refreshManual();
      await refreshOverview();
      return;
    }
    if (!response.ok) throw new Error();
    byId("manual-dialog").close();
    await refreshManual();
    await refreshOverview();
  } catch {
    update("manual-result", "Falha ao confirmar a solicitação. Tente novamente.");
  } finally {
    button.disabled = false;
  }
};
setInterval(() => {
  if (currentTab === "clients" && !document.hidden) refreshManual();
}, 5000);

function refreshCurrent() {
  if (currentTab === "sales") refreshSales();
  else {
    refreshOverview();
    if (currentTab === "clients") refreshManual();
  }
}''')
])
