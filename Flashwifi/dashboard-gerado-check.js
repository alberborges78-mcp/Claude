
const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const mb = bytes => Number.isFinite(bytes) ? number.format(bytes / 1000000) + " MB" : "—";
const money = cents => currency.format(cents / 100);
const update = (id, value) => { byId(id).textContent = value; };
const date = epoch => dateTime.format(epoch * 1000);
const statusLabel = { paid: "Autorizado", trial: "Cortesia", portal: "No portal" };
let currentTab = "overview";
let latestOverview = null;
let refreshing = false;
let salesRequest = 0;

function tableRows(id, data, columns, empty) {
  const body = byId(id);
  if (!data.length) {
    const cell = body.insertRow().insertCell();
    body.replaceChildren(cell.parentElement);
    cell.colSpan = columns;
    cell.textContent = empty;
    return;
  }
  body.replaceChildren(...data.map(row => {
    const tr = document.createElement("tr");
    row.forEach(value => {
      const cell = tr.insertCell();
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value ?? "—";
    });
    return tr;
  }));
}

function renderClients(sample, fresh) {
  const rows = fresh ? sample.clients : [];
  const query = byId("search").value.trim().toLowerCase();
  const filter = byId("access-filter").value;
  const filtered = rows.filter(row => (!filter || row.access === filter) &&
    [row.name, row.ip].some(value => String(value ?? "").toLowerCase().includes(query)));
  update("client-note", fresh ? filtered.length + " exibidos de " + sample.client_count + " vistos no hotspot" : "Aguardando dados recentes da RB");
  tableRows("client-rows", filtered.map(row => {
    const access = openManual(row.client_key);
    let action;
    if (manualReady && access && access.status !== "revoking") {
      action = actionButton("Encerrar acesso", () => openManualDialog(access, true));
    } else if (manualReady && !access && row.access === "portal" && row.client_key) {
      action = actionButton("Liberar acesso", () => openManualDialog(row));
    }
    const remaining = access?.status === "active" ? access.expires_at - Date.now() / 1000 : row.remaining_seconds;
    return [
      row.name || "Dispositivo sem nome", row.ip, manualLabel(access) || statusLabel[row.access],
      remaining > 0 ? Math.ceil(remaining / 60) + " min" : "—",
      mb(row.download_bytes), mb(row.upload_bytes), action
    ];
  }), 7, fresh ? "Nenhum aparelho para este filtro" : "Sem dados recentes");
}

function renderTraffic(points, now, fresh) {
  const rates = points.map(point => ({
    time: point.sampled_at, seconds: point.seconds,
    download: point.download * 8 / point.seconds / 1000000,
    upload: point.upload * 8 / point.seconds / 1000000
  }));
  const max = Math.max(1, Math.ceil(Math.max(0, ...rates.flatMap(row => [row.download, row.upload])) / 3) * 3);
  byId("network-scale").replaceChildren(...(rates.length ? [max, max * 2 / 3, max / 3, 0] : []).map(value => {
    const tick = document.createElement("span");
    tick.textContent = number.format(value);
    return tick;
  }));
  byId("traffic").replaceChildren(...[["download", "#63e5ed"], ["upload", "#ffab4d"]].map(([key, color]) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const commands = rates.map((row, index) => {
      const x = (row.time - (now - 900)) * 720 / 900;
      const y = 188 - row[key] / max * 185;
      const contiguous = rates[index - 1]?.time === row.time - row.seconds;
      return (contiguous ? "L" : "M") + x + " " + y + (contiguous ? "" : " l0.1 0");
    });
    path.setAttribute("d", commands.join(" "));
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", color);
    path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-linecap", "round");
    return path;
  }));
  const last = rates.at(-1);
  const recent = fresh && last && now - last.time <= 90;
  update("download-rate", "Download" + (recent ? " · " + number.format(last.download) + " Mbps" : ""));
  update("upload-rate", "Upload" + (recent ? " · " + number.format(last.upload) + " Mbps" : ""));
  update("network-note", rates.length ? "Períodos sem amostras aparecem como lacunas." : "O gráfico precisa de duas medições consecutivas da RB.");
}

let editingAsset = null;
let assetNames = new Map();
let assetRevision = 0;

function assetBadge(fresh, active, description) {
  const badge = document.createElement("span");
  badge.className = "asset-state " + (fresh ? (active ? "active" : "inactive") : "unknown");
  badge.textContent = fresh ? description : "Sem dados recentes";
  return badge;
}

function assetDetail(key, name, technical, editable) {
  const detail = document.createElement("div");
  detail.className = "asset-detail";
  const alias = assetNames.get(key);
  if (alias) {
    const heading = document.createElement("strong");
    heading.textContent = alias;
    detail.append(heading);
  }
  if (technical) {
    const description = document.createElement("small");
    description.textContent = technical;
    detail.append(description);
  }
  if (editable) {
    const button = actionButton(alias ? "Editar nome" : "Adicionar nome", () => {
      editingAsset = key;
      update("asset-reference", name);
      update("asset-result", "");
      byId("asset-name").value = assetNames.get(key) || "";
      byId("asset-dialog").showModal();
      byId("asset-name").focus();
    });
    button.setAttribute("aria-label", button.textContent + " · " + name);
    detail.append(button);
  }
  return detail;
}

byId("asset-cancel").onclick = () => byId("asset-dialog").close();
byId("asset-dialog").oncancel = event => {
  if (byId("asset-save").disabled) event.preventDefault();
};
byId("asset-form").onsubmit = async event => {
  event.preventDefault();
  const button = byId("asset-save");
  if (!editingAsset || button.disabled) return;
  button.disabled = true;
  byId("asset-cancel").disabled = true;
  try {
    const response = await fetch("/admin/api/asset-names", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: editingAsset, name: byId("asset-name").value.trim() })
    });
    if (!response.ok) throw new Error();
    const { key, name } = await response.json();
    assetRevision++;
    if (latestOverview) {
      const names = new Map((latestOverview.asset_names || []).map(row => [row.key, row.name]));
      names.set(key, name);
      latestOverview.asset_names = Array.from(names, ([key, name]) => ({ key, name }));
      renderOverview(latestOverview);
    }
    byId("asset-dialog").close();
  } catch {
    update("asset-result", "Não foi possível salvar o nome. Tente novamente.");
  } finally {
    button.disabled = false;
    byId("asset-cancel").disabled = false;
  }
};

function managementIp(key, ip) {
  const isRouter = key === "router";
  if (!isRouter && !key.startsWith("ap:")) return ip;
  if (typeof ip !== "string") return ip;
  const octets = ip.split(".");
  if (octets.length !== 4 || !octets.every(octet =>
    /^[0-9]{1,3}$/.test(octet) && Number(octet) <= 255 && String(Number(octet)) === octet
  )) return ip;

  const link = document.createElement("a");
  link.className = "cyan";
  link.href = (isRouter ? "https://" : "http://") + ip + "/";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = ip;
  return link;
}

function renderOverview(data) {
  const { sample, now, points, totals, asset_names: names } = data;
  const fresh = !!sample && now - sample.sampled_at <= 90;
  const aps = sample?.access_points ?? [{ name: "Grandstream GWN7660E", ip: "10.88.50.250" }];
  const router = sample?.router ?? { name: "FLASH-WIFI", model: "hEX lite", ip: "10.88.10.1" };
  const detected = ap => ap.status === "reachable" || Boolean(ap.link);
  const editable = Array.isArray(names);
  assetNames = new Map((names || []).map(row => [row.key, row.name]));
  const row = (key, label, active, status, ip, technical) => [
    label, assetBadge(fresh, active, status), managementIp(key, ip),
    assetDetail(key, label, technical, editable)
  ];
  const parts = values => values.filter(Boolean).join(" · ");
  update("heartbeat", sample ? "Última leitura em " + date(sample.sampled_at) : "Aguardando telemetria da RB");
  tableRows("asset-rows", [
    row("router", "RB · " + router.name, true, "Ativo", router.ip,
      parts([router.model, router.version, Number.isFinite(router.cpu_percent) ? "CPU " + router.cpu_percent + "%" : ""])),
    ...aps.map(ap => row("ap:" + ap.ip, "AP · " + ap.name, detected(ap),
      ap.status === "reachable" ? "Ativo" : ap.link ? "Detectado · sem ping" : "Inativo", ap.ip,
      parts([ap.link, Number.isInteger(ap.client_count) ? ap.client_count + " associados" : "Associações sem leitura do AP"]))),
    ...(sample?.interfaces ?? []).map(port => row("port:" + port.name, port.name, !!port.running,
      port.running ? "Ativo" : "Inativo", "—", port.comment || "Interface da RB")),
    ...(sample?.neighbors ?? []).map(device => row("neighbor:" + (device.ip || device.name + ":" + device.link),
      device.name, true, "Detectado", device.ip, parts([device.model, device.link])))
  ], 4, "Nenhum ativo");
  update("device-count", fresh ? sample.client_count : "—");
  const count = key => sample.clients.filter(row => row.access === key).length;
  update("access-summary", fresh ? count("paid") + " autorizados · " + count("trial") + " cortesia · " + count("portal") + " no portal" + (sample.client_count > sample.clients.length ? " · lista parcial" : "") : "");
  update("ap-count", fresh ? aps.filter(detected).length + " de " + aps.length : "—");
  update("download", mb(totals?.download));
  update("upload", mb(totals?.upload));
  renderTraffic(points, now, fresh);
  renderClients(sample, fresh);
}

async function refreshOverview() {
  if (refreshing) return;
  refreshing = true;
  const revision = assetRevision;
  try {
    const response = await fetch("/admin/api/overview", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (revision !== assetRevision && latestOverview) data.asset_names = latestOverview.asset_names;
    latestOverview = data;
    renderOverview(data);
  } catch {
    latestOverview = null;
    renderOverview({ sample: null, now: 0, points: [], totals: null });
    update("heartbeat", "Falha ao consultar telemetria");
  } finally {
    refreshing = false;
  }
}

async function refreshSales() {
  const request = ++salesRequest;
  const period = byId("period").value;
  byId("export").href = "/admin/exports/sales.csv?period=" + period;
  update("sales-chart-title", period === "week" ? "Vendas por dia" : "Vendas ao longo do dia");
  update("sales-note", "Consultando pagamentos confirmados…");
  ["revenue", "sales-count", "ticket"].forEach(id => update(id, "—"));
  byId("chart").replaceChildren();
  byId("sales-axis").replaceChildren();
  tableRows("payments", [], 3, "Consultando…");
  tableRows("top-plans", [], 2, "Consultando…");
  try {
    const response = await fetch("/admin/api/sales?period=" + period, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const { totals, series, plans, latest } = await response.json();
    if (request !== salesRequest) return;
    update("revenue", money(totals.revenue));
    update("sales-count", totals.count);
    update("ticket", totals.count ? money(totals.revenue / totals.count) : "—");
    update("sales-note", totals.count ? "Valores brutos recebidos em Pix" : "Nenhum pagamento confirmado no período");
    tableRows("payments", latest.map(row => [row.plan, date(Date.parse(row.confirmed_at.replace(" ", "T") + "Z") / 1000), money(row.amount_cents)]), 3, "Nenhum pagamento no período");
    tableRows("top-plans", plans.map(row => [row.plan, row.count]), 2, "Nenhuma venda no período");
    const labels = period === "today" ? Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0")) :
      Array.from({ length: 7 }, (_, day) => new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit"
      }).format(Date.now() - (6 - day) * 86400000));
    const values = new Map(series.map(row => [row.label, row.revenue]));
    const max = Math.max(1, ...values.values());
    byId("chart").replaceChildren(...labels.map(label => {
      const bar = document.createElement("div");
      const value = values.get(label) ?? 0;
      bar.className = "bar";
      bar.style.height = (value ? Math.max(2, value / max * 100) : 0) + "%";
      bar.title = (period === "today" ? label + "h" : label) + " · " + money(value);
      return bar;
    }));
    byId("sales-axis").replaceChildren(...labels.filter((_, index) => period === "week" || index % 4 === 0 || index === 23).map(label => {
      const tick = document.createElement("span");
      tick.textContent = period === "today" ? label + "h" : label;
      return tick;
    }));
  } catch {
    if (request === salesRequest) {
      update("sales-note", "Falha ao consultar as vendas");
      tableRows("payments", [], 3, "Dados indisponíveis");
      tableRows("top-plans", [], 2, "Dados indisponíveis");
    }
  }
}

let manualReady = false;
let manualItems = [];
let manualRequest = null;
let manualLoading = false;
let manualGeneration = 0;
let manualPage = 1;
let manualPages = 1;
let manualFilters = {};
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

async function deleteManual(item, button) {
  if (!window.confirm("Excluir definitivamente este registro de acesso manual?")) return;
  button.disabled = true;
  update("manual-feedback", "");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: item.id })
    });
    if (!response.ok) throw new Error();
    update("manual-feedback", "Registro excluído.");
    await refreshManual(true);
  } catch {
    update("manual-feedback", "Não foi possível excluir o registro.");
  } finally {
    button.disabled = false;
  }
}

function manualRowAction(item) {
  if (["pending", "granting", "active"].includes(item.status)) {
    return actionButton("Encerrar acesso", () => openManualDialog(item, true));
  }
  if (!["ended", "expired", "failed"].includes(item.status)) return null;
  const button = actionButton("Excluir", () => deleteManual(item, button));
  button.classList.add("manual-delete");
  return button;
}

async function refreshManual(force = false) {
  if (manualLoading && !force) return;
  const generation = ++manualGeneration;
  manualLoading = true;
  try {
    const params = new URLSearchParams({ ...manualFilters, page: manualPage });
    const response = await fetch("/admin/api/manual-access?" + params, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (generation !== manualGeneration) return;
    manualItems = result.open;
    manualPage = result.page;
    manualPages = result.pages;
    manualReady = true;
    update("manual-note", result.total + (result.total === 1 ? " registro" : " registros"));
    update("manual-page", manualFilters.all ? "Todos os acessos" : "Página " + manualPage + " de " + manualPages);
    byId("manual-prev").disabled = manualPage <= 1;
    byId("manual-next").disabled = manualPage >= manualPages;
    tableRows("manual-rows", result.items.map(item => [
      date(item.created_at), (item.name || "Dispositivo sem nome") + " · " + item.ip,
      item.duration / 60 + " min", item.reason || "—",
      item.operator + (item.end_operator ? " · término por " + item.end_operator : ""),
      manualLabel(item) + (item.error === "client_changed_or_account_exists" ? " · aparelho mudou de estado ou já tem acesso" :
        item.error === "router_unavailable" ? " · RB indisponível" : ""),
      manualRowAction(item)
    ]), 7, "Nenhum acesso manual encontrado");
  } catch {
    if (generation !== manualGeneration) return;
    manualReady = false;
    update("manual-note", "Não foi possível consultar os acessos manuais.");
  } finally {
    if (generation === manualGeneration) {
      manualLoading = false;
      filterClients();
    }
  }
}

const manualSelectAll = byId("manual-select-all");
const manualDeleteAll = byId("manual-delete-all");
manualSelectAll.onchange = () => {
  manualDeleteAll.disabled = !manualSelectAll.checked;
};

manualDeleteAll.onclick = async () => {
  if (!manualSelectAll.checked || !window.confirm(
    "Excluir definitivamente todos os registros finalizados, inclusive os fora do filtro atual?"
  )) return;
  manualSelectAll.disabled = true;
  manualDeleteAll.disabled = true;
  update("manual-feedback", "");
  try {
    const response = await fetch("/admin/api/manual-access", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_all", confirm: true })
    });
    if (!response.ok) throw new Error();
    const { deleted } = await response.json();
    update("manual-feedback", deleted === 1 ? "1 registro excluído." : deleted + " registros excluídos.");
    manualSelectAll.checked = false;
    manualPage = 1;
    await refreshManual(true);
  } catch {
    update("manual-feedback", "Não foi possível excluir os registros.");
  } finally {
    manualSelectAll.disabled = false;
    manualDeleteAll.disabled = !manualSelectAll.checked;
  }
};

const manualSearch = byId("manual-search");
const manualShowAll = byId("manual-show-all");
manualShowAll.onchange = () => {
  if (manualShowAll.checked) {
    for (const id of ["manual-date", "manual-time", "manual-query"]) byId(id).value = "";
  }
  manualSearch.requestSubmit();
};

manualSearch.onsubmit = event => {
  event.preventDefault();
  manualFilters = manualShowAll.checked ? { all: "1" } : {
    date: byId("manual-date").value,
    time: byId("manual-time").value,
    search: byId("manual-query").value.trim()
  };
  manualPage = 1;
  update("manual-feedback", "");
  refreshManual(true);
};
byId("manual-prev").onclick = () => {
  if (manualLoading || manualPage <= 1) return;
  manualPage--;
  refreshManual();
};
byId("manual-next").onclick = () => {
  if (manualLoading || manualPage >= manualPages) return;
  manualPage++;
  refreshManual();
};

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
}
document.querySelectorAll("[data-tab]").forEach(button => {
  button.onclick = () => {
    currentTab = button.dataset.tab;
    document.body.classList.toggle("finance", currentTab === "sales");
    document.querySelectorAll("[data-tab]").forEach(item => item.classList.toggle("active", item === button));
    ["overview", "clients", "sales"].forEach(id => { byId(id).hidden = id !== currentTab; });
    update("title", button.textContent);
    refreshCurrent();
  };
});
byId("refresh").onclick = refreshCurrent;
byId("period").onchange = refreshSales;
function filterClients() {
  const sample = latestOverview?.sample;
  renderClients(sample, !!sample && Date.now() / 1000 - sample.sampled_at <= 90);
}
byId("search").oninput = filterClients;
byId("access-filter").onchange = filterClients;
renderOverview({ sample: null, now: 0, points: [], totals: null });
const initialTab = location.hash.slice(1);
const target = [...document.querySelectorAll("[data-tab]")].find(button => button.dataset.tab === initialTab);
if (target && initialTab !== "overview") target.click();
else refreshOverview();
setInterval(() => { if (currentTab !== "sales" && !document.hidden) refreshOverview(); }, 30000);

const slToday=()=>new Date(Date.now()-10800000).toISOString().slice(0,10);
const slDate=s=>s?s.split("-").reverse().join("/"):"—";
const slParseBRL=value=>{
 let raw=String(value??"").trim().replaceAll("R$","").replaceAll(" ","");
 if(!raw)return NaN;
 if(raw.includes(",")&&raw.includes("."))raw=raw.split(".").join("").replace(",",".");
 else if(raw.includes(","))raw=raw.replace(",",".");
 const parts=raw.split(".");
 if(parts.length>2||!parts[0]||parts.some((part,i)=>i>0&&(!part||part.length>2)))return NaN;
 if(parts.some(part=>[...part].some(ch=>ch<"0"||ch>"9")))return NaN;
 const n=Number(raw);
 return Number.isFinite(n)?Math.round(n*100):NaN;
};
const slFormatBRL=cents=>(Number(cents)/100).toFixed(2).replace(".",",");
const slCents=id=>slParseBRL(byId(id).value);
const slBindDecimal=id=>{
 const el=byId(id);
 el.addEventListener("blur",()=>{const cents=slParseBRL(el.value);if(Number.isFinite(cents))el.value=slFormatBRL(cents);});
};
let slLoaded=false,slSeq=0,slBusy=false;
const slDirty=new Set();
["sl-monthly","sl-standby","sl-closing","sl-target","sl-credit"].forEach(id=>{
 const el=byId(id);
 el.addEventListener(el.type==="checkbox"||el.type==="number"?"change":"input",()=>slDirty.add(id));
});
byId("sl-date").value=slToday();byId("sl-exp-date").value=slToday();
["sl-monthly","sl-standby","sl-target","sl-amount"].forEach(slBindDecimal);
async function slLoad(){
 const seq=++slSeq;
 try{
 const response=await fetch("/admin/api/starlink-costs?date="+encodeURIComponent(byId("sl-date").value),{cache:"no-store"});
 if(!response.ok)throw Error();
 const {settings:s,quote:q,cycles,expenses,revenue}=await response.json();
 if(seq!==slSeq)return;
 if(!slDirty.has("sl-monthly"))byId("sl-monthly").value=s.monthly_cents?slFormatBRL(s.monthly_cents):"";
 if(!slDirty.has("sl-standby"))byId("sl-standby").value=slFormatBRL(s.standby_cents);
 if(!slDirty.has("sl-closing"))byId("sl-closing").value=s.closing_day;
 if(!slDirty.has("sl-target"))byId("sl-target").value=slFormatBRL(s.target_cents);
 if(!slDirty.has("sl-credit"))byId("sl-credit").checked=!!s.credit;
 slLoaded=true;
 const c=cycles.find(x=>x.start_date===q.start_date);
 const previous=cycles.find(x=>x.end_date===q.start_date&&!x.pause_date);
 const unresolved=!c&&!!previous;
 const estimatedCycleCost=c?(c.standby_cents+c.estimate_cents):unresolved?null:(q.estimate_cents+s.standby_cents);
 const actualCycleCost=c?.actual_cents??null;
 const cost=actualCycleCost??estimatedCycleCost;
 const other=expenses.reduce((a,b)=>a+b.amount_cents,0);
 const enteredTarget=slCents("sl-target");
 const targetCents=Number.isInteger(enteredTarget)&&enteredTarget>0?enteredTarget:s.target_cents;
 const accessesFor=cents=>targetCents>0?Math.ceil(Math.max(0,cents)/targetCents):0;
 const alert=new Date(Date.parse(q.end_date)-86400000).toISOString().slice(0,10);
 update("sl-estimate",s.monthly_cents?money(q.estimate_cents):"Configure o plano");
 update("sl-days",q.days+" de "+q.length+" dias do ciclo");
 update("sl-end",slDate(q.end_date));update("sl-alert","Pausar até "+slDate(alert)+", 18h (margem preventiva)");
 update("sl-daily",s.monthly_cents?money(q.estimate_cents/q.days):"—");
 const cal=byId("sl-calendar");cal.replaceChildren();
 const cycleStart=new Date(q.start_date+"T00:00:00Z"),cycleEnd=new Date(q.end_date+"T00:00:00Z");
 const weekday=cycleStart.getUTCDay();
 ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].forEach(label=>{const head=document.createElement("div");head.className="sl-weekday";head.textContent=label;cal.append(head);});
 for(let i=0;i<weekday;i++){const blank=document.createElement("div");blank.className="sl-day-blank";cal.append(blank);}
 const totalDays=Math.round((cycleEnd-cycleStart)/86400000);
 for(let i=0;i<totalDays;i++){
  const dt=new Date(cycleStart.getTime()+i*86400000),iso=dt.toISOString().slice(0,10);
  const remaining=Math.max(0,(cycleEnd-dt)/86400000);
  const base=Math.max(0,s.monthly_cents-(s.credit?s.standby_cents:0));
  const proratedCents=Math.round(base*remaining/totalDays);
  const cents=(iso===byId("sl-date").value&&cost!==null?cost:proratedCents+s.standby_cents)+other;
  const accesses=accessesFor(cents);
  const dom=dt.getUTCDate();
  const level=(dom>=21||dom<=4)?"red":(dom<=14?"orange":"green");
  const cell=document.createElement("button");cell.type="button";cell.className="sl-day sl-day-"+level+(iso===byId("sl-date").value?" selected":"");
  const num=document.createElement("strong");num.textContent=String(dt.getUTCDate());
  const val=document.createElement("span");val.textContent=money(cents);
  const qty=document.createElement("small");qty.textContent=accesses+" acessos";
  cell.append(num,val,qty);
  cell.title="Ativar em "+slDate(iso)+" · "+money(cents)+" · "+accesses+" acessos para empatar";
  cell.onclick=()=>{byId("sl-date").value=iso;slLoad();};
  cal.append(cell);
 }
 const selectedCost=(cost===null?q.estimate_cents+s.standby_cents:cost)+other,selectedAccess=accessesFor(selectedCost);
 update("sl-calendar-selected","Data selecionada: "+slDate(byId("sl-date").value)+" · valor aproximado a pagar "+money(selectedCost)+" · acesso a "+money(targetCents)+" · ponto de equilíbrio "+selectedAccess+" acessos.");

 update("sl-goal",s.monthly_cents?selectedAccess+" acessos":"—");
 update("sl-revenue",money(revenue));update("sl-cost",estimatedCycleCost===null?"A conferir":money(estimatedCycleCost));update("sl-actual",actualCycleCost===null?"Não informado":money(actualCycleCost));update("sl-other",money(other));update("sl-profit",cost===null?"Pendente de conferência":money(revenue-cost-other));update("sl-payable",cost===null?"A conferir":money(cost+other));update("sl-payable-note",actualCycleCost!==null?"Cobrança real informada + despesas":"Estimativa Starlink + espera + despesas registradas");
 tableRows("sl-expenses",expenses.map(e=>{const action=actionButton("− Remover",()=>{if(confirm("Remover esta despesa: "+e.description+"?"))slPost({action:"delete_expense",id:e.id});});return [slDate(e.expense_date),e.description,money(e.amount_cents),action];}),4,"Sem despesas no ciclo");
 tableRows("sl-cycles",cycles.map(c=>{const actions=document.createElement("div");actions.className="tools";
 actions.append(actionButton("Pausa",()=>{const iso=slToday();const initial=iso.split("-").reverse().join("/");const d=prompt("Data da solicitação de pausa (DD/MM/AAAA)",initial);if(d){const parts=d.trim().split("/");if(parts.length!==3||parts[0].length!==2||parts[1].length!==2||parts[2].length!==4||parts.some(x=>!/^\d+$/.test(x))){update("sl-status","Use o formato DD/MM/AAAA.");return;}const normalized=parts[2]+"-"+parts[1]+"-"+parts[0];const check=new Date(normalized+"T00:00:00Z");if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,10)!==normalized){update("sl-status","Data inválida. Confira dia, mês e ano.");return;}slPost({action:"pause",start_date:c.start_date,date:normalized});}}),actionButton("Valor real",()=>{const v=prompt("Total cobrado no ciclo em reais (incluindo espera, se houver)","");if(v!==null&&v.trim()&&Number.isFinite(Number(v.replace(",","."))))slPost({action:"actual",start_date:c.start_date,amount_cents:Math.round(Number(v.replace(",","."))*100)});}));
 return [slDate(c.start_date)+" a "+slDate(c.end_date),slDate(c.activation_date),slDate(c.pause_date),money(c.estimate_cents),c.actual_cents===null?"—":money(c.actual_cents),actions];}),6,"Nenhum ciclo registrado");
 }catch{if(seq===slSeq){update("sl-status","Não foi possível consultar os custos. Confira o banco local.");}}
}
async function slPost(body){if(slBusy)return false;slBusy=true;try{const r=await fetch("/admin/api/starlink-costs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!r.ok){const detail=await r.json().catch(()=>({}));throw Error("HTTP "+r.status+" · "+(detail.error||"save_failed"));}if(body.action==="settings"){const verify=await fetch("/admin/api/starlink-costs?date="+encodeURIComponent(byId("sl-date").value),{cache:"no-store"});if(!verify.ok)throw Error("Salvou, mas não foi possível confirmar a leitura da API (HTTP "+verify.status+").");const saved=await verify.json();const v=saved.settings;if(v.monthly_cents!==body.monthly_cents||v.standby_cents!==body.standby_cents||v.closing_day!==body.closing_day||v.target_cents!==body.target_cents||v.credit!==body.credit)throw Error("A API não confirmou os valores enviados. Acesso: "+slFormatBRL(v.target_cents)+"; enviado: "+slFormatBRL(body.target_cents)+".");slDirty.clear();}slLoaded=false;await slLoad();update("sl-status",body.action==="settings"?"Configurações salvas e conferidas com os valores retornados pelo banco.":"Registro salvo.");return true;}catch(error){update("sl-status","Falha ao salvar: "+(error?.message||"erro desconhecido"));return false;}finally{slBusy=false;}}
byId("sl-settings").addEventListener("submit",e=>{e.preventDefault();byId("sl-save-settings").click();});
byId("sl-save-settings").onclick=async()=>{
 const monthly=slCents("sl-monthly"),standby=slCents("sl-standby"),target=slCents("sl-target"),closing=Number(byId("sl-closing").value);
 const bad=[["Plano Viagem",monthly,1,100000000],["Modo de espera",standby,0,100000000],["Valor por acesso",target,1,100000000]].find(([,v,min,max])=>!Number.isInteger(v)||v<min||v>max);
 if(bad||!Number.isInteger(closing)||closing<1||closing>28){update("sl-status",bad?"Valor inválido em "+bad[0]+": "+byId(bad[0]==="Plano Viagem"?"sl-monthly":bad[0]==="Modo de espera"?"sl-standby":"sl-target").value+". Use 600,00 ou 5,00.":"Dia de fechamento inválido.");return;}
 ["sl-monthly","sl-standby","sl-target"].forEach(id=>byId(id).value=slFormatBRL(slCents(id)));
 await slPost({action:"settings",monthly_cents:monthly,standby_cents:standby,closing_day:closing,target_cents:target,credit:byId("sl-credit").checked?1:0});
};
byId("sl-date").onchange=slLoad;
let slTargetTimer=null;
byId("sl-target").addEventListener("input",()=>{clearTimeout(slTargetTimer);slTargetTimer=setTimeout(slLoad,400);});
byId("sl-activate").onclick=()=>{if(confirm("Registrar a ativação informada? Isso não altera o plano na Starlink."))slPost({action:"activate",date:byId("sl-date").value});};
byId("sl-expense").onsubmit=e=>{
 e.preventDefault();const amount=slCents("sl-amount");
 if(!Number.isInteger(amount)||amount<1||amount>100000000){update("sl-status","Informe um valor válido, por exemplo 34,50.");return;}
 byId("sl-amount").value=slFormatBRL(amount);
 slPost({action:"expense",date:byId("sl-exp-date").value,description:byId("sl-desc").value,amount_cents:amount});
};
slLoad();setInterval(slLoad,60000);

