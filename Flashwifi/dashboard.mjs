import { validMac } from "./manual-access.mjs";
import { DASHBOARD_HTML } from "./dashboard-page.mjs";
export { adminSidebar } from "./dashboard-page.mjs";

const SAMPLE_LIMIT = 64000;
const isCounter = value => Number.isSafeInteger(value) && value >= 0;

export function dashboardPage(nonce) {
  return DASHBOARD_HTML.replace("DASHBOARD_NONCE", nonce);
}

export async function ingestTelemetry(request, db, device, deviceToken) {
  if (Number(request.headers.get("Content-Length")) > SAMPLE_LIMIT || !request.body) {
    return { error: "invalid_sample" };
  }
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = "", size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > SAMPLE_LIMIT) {
      await reader.cancel();
      return { error: "invalid_sample" };
    }
    raw += decoder.decode(value, { stream: true });
  }
  let sample;
  try { sample = JSON.parse(raw + decoder.decode()); }
  catch { return { error: "invalid_sample" }; }

  const now = Math.floor(Date.now() / 1000);
  if (!sample?.router || !Array.isArray(sample.clients) || sample.clients.length > 250 ||
      !Array.isArray(sample.access_points) || sample.access_points.length > 50 ||
      ![sample.sequence, sample.uptime_seconds, sample.download_bytes, sample.upload_bytes].every(isCounter) ||
      Math.abs(now - sample.sequence) > 120) return { error: "invalid_sample" };

  // One sample per 30-second slot. Ignore retries and preserve the first reading.
  const slot = Math.floor(sample.sequence / 30) * 30;
  const encoder = new TextEncoder();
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
  const snapshot = {
    router: sample.router, access_points: sample.access_points,
    clients,
    client_count: isCounter(sample.client_count) ? sample.client_count : sample.clients.length,
    interfaces: Array.isArray(sample.interfaces) ? sample.interfaces.slice(0, 30) : [],
    neighbors: Array.isArray(sample.neighbors) ? sample.neighbors.slice(0, 30) : []
  };
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO dashboard_telemetry
      (device, slot, sampled_at, uptime_seconds, download_bytes, upload_bytes, snapshot)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(device, slot, sample.sequence, sample.uptime_seconds,
        sample.download_bytes, sample.upload_bytes, JSON.stringify(snapshot)),
    db.prepare("DELETE FROM dashboard_telemetry WHERE device = ? AND slot < ?")
      .bind(device, now - 172800)
  ]);
  return { ok: true };
}

const intervals = `WITH measurements AS (
  SELECT sampled_at, uptime_seconds, download_bytes, upload_bytes,
    LAG(sampled_at) OVER series AS previous_time,
    LAG(uptime_seconds) OVER series AS previous_uptime,
    LAG(download_bytes) OVER series AS previous_download,
    LAG(upload_bytes) OVER series AS previous_upload
  FROM dashboard_telemetry WHERE device = ? AND slot >= ?
  WINDOW series AS (ORDER BY slot)
), deltas AS (
  SELECT sampled_at, sampled_at - previous_time AS seconds,
    download_bytes - previous_download AS download, upload_bytes - previous_upload AS upload
  FROM measurements WHERE sampled_at - previous_time BETWEEN 1 AND 90
    AND ABS(uptime_seconds - previous_uptime - (sampled_at - previous_time)) <= 5
    AND download_bytes >= previous_download AND upload_bytes >= previous_upload
)`;

export async function readOverview(db, device) {
  const now = Math.floor(Date.now() / 1000);
  const midnight = Math.floor((now - 10800) / 86400) * 86400 + 10800;
  const chartStart = now - 900;
  const [latest, points, totals, names] = await db.batch([
    db.prepare(`SELECT sampled_at, snapshot FROM dashboard_telemetry
      WHERE device = ? ORDER BY slot DESC LIMIT 1`).bind(device),
    db.prepare(intervals + " SELECT * FROM deltas WHERE sampled_at >= ? ORDER BY sampled_at")
      .bind(device, chartStart - 120, chartStart),
    db.prepare(intervals + " SELECT SUM(download) AS download, SUM(upload) AS upload FROM deltas WHERE sampled_at >= ?")
      .bind(device, midnight, midnight),
    db.prepare("SELECT asset_key AS key, name FROM dashboard_asset_names WHERE device = ?").bind(device)
  ]);
  const row = latest.results[0];
  const sample = row ? { ...JSON.parse(row.snapshot), sampled_at: row.sampled_at } : null;
  if (sample) sample.clients = sample.clients.map(({ mac, ...client }) => client);
  return {
    now, sample,
    points: points.results, totals: totals.results[0], asset_names: names.results
  };
}

export async function saveAssetName(request, db, device) {
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return { status: 415, data: { error: "invalid_content_type" } };
  }
  let body;
  try { body = await request.json(); }
  catch { return { status: 400, data: { error: "invalid_asset_name" } }; }
  const { key, name } = body || {};
  if (typeof key !== "string" || !/^(router|(?:ap|port|neighbor):[^\p{Cc}]{1,160})$/u.test(key) ||
      typeof name !== "string" || name.length > 80 || /\p{Cc}/u.test(name)) {
    return { status: 400, data: { error: "invalid_asset_name" } };
  }
  const latest = await db.prepare("SELECT snapshot FROM dashboard_telemetry WHERE device = ? ORDER BY slot DESC LIMIT 1")
    .bind(device).first();
  const snapshot = latest ? JSON.parse(latest.snapshot) : null;
  const keys = [
    "router",
    ...(snapshot?.access_points ?? [{ ip: "10.88.50.250" }]).map(ap => "ap:" + ap.ip),
    ...(snapshot?.interfaces ?? []).map(port => "port:" + port.name),
    ...(snapshot?.neighbors ?? []).map(neighbor => "neighbor:" + (neighbor.ip || neighbor.name + ":" + neighbor.link))
  ];
  if (!keys.includes(key)) return { status: 404, data: { error: "asset_not_found" } };
  const cleanName = name.trim();
  await db.prepare(`INSERT INTO dashboard_asset_names (device, asset_key, name) VALUES (?, ?, ?)
    ON CONFLICT(device, asset_key) DO UPDATE SET name = excluded.name`).bind(device, key, cleanName).run();
  return { status: 200, data: { key, name: cleanName } };
}

const salesBase = `FROM payments p JOIN orders o ON o.id = p.order_id
  JOIN plans pl ON pl.id = o.plan_id
  LEFT JOIN order_contacts c ON c.order_id = o.id
  WHERE p.status = 'confirmed' AND p.confirmed_at >= ? AND p.confirmed_at < ?`;
const salesFields = `o.id, COALESCE(c.plan_name, pl.name) AS plan, p.amount_cents,
  p.confirmed_at, o.status AS access_status`;

function salesPeriod(period) {
  const today = new Date();
  today.setTime(today.getTime() - 10800000);
  today.setUTCHours(0, 0, 0, 0);
  const midnight = today.getTime() + 10800000;
  const sqlDate = value => new Date(value).toISOString().slice(0, 19).replace("T", " ");
  return [sqlDate(midnight - (period === "week" ? 6 * 86400000 : 0)), sqlDate(midnight + 86400000)];
}

export async function readSales(db, period) {
  const bounds = salesPeriod(period);
  const bucket = period === "week" ? "%d/%m" : "%H";
  const [periodTotals, series, top, latest] = await db.batch([
    db.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(p.amount_cents), 0) AS revenue " + salesBase).bind(...bounds),
    db.prepare(`SELECT strftime('${bucket}', p.confirmed_at, '-3 hours') AS label,
      SUM(p.amount_cents) AS revenue ` + salesBase + " GROUP BY label ORDER BY MIN(p.confirmed_at)").bind(...bounds),
    db.prepare("SELECT COALESCE(c.plan_name, pl.name) AS plan, COUNT(*) AS count " +
      salesBase + " GROUP BY o.plan_id, plan ORDER BY count DESC, plan LIMIT 10").bind(...bounds),
    db.prepare("SELECT " + salesFields + " " + salesBase + " ORDER BY p.confirmed_at DESC, o.id LIMIT 20").bind(...bounds)
  ]);
  return { totals: periodTotals.results[0], series: series.results, plans: top.results, latest: latest.results };
}

export async function exportSales(db, period, csvCell) {
  const bounds = salesPeriod(period);
  const encoder = new TextEncoder();
  let cursor = 0;
  const snapshot = await db.prepare("SELECT COALESCE(MAX(id), 0) AS last_id FROM payments").bind().first();
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode("\uFEFFPedido;Plano;Valor (R$);Confirmado (UTC);Estado do acesso\r\n"));
    },
    async pull(controller) {
      const { results } = await db.prepare("SELECT p.id AS cursor, " + salesFields + " " + salesBase +
        " AND p.id > ? AND p.id <= ? ORDER BY p.id LIMIT 250").bind(...bounds, cursor, snapshot.last_id).all();
      if (results.length) {
        cursor = results.at(-1).cursor;
        const csv = results.map(row => [row.id, row.plan, (row.amount_cents / 100).toFixed(2).replace(".", ","),
          row.confirmed_at, row.access_status].map(csvCell).join(";")).join("\r\n");
        controller.enqueue(encoder.encode(csv + "\r\n"));
      }
      if (results.length < 250) controller.close();
    }
  }), { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="flashwifi-vendas-' + period + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  } });
}
