const validId = value => typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const validMac = value => typeof value === "string" && /^(?:[A-F0-9]{2}:){5}[A-F0-9]{2}$/.test(value);
const epoch = () => Math.floor(Date.now() / 1000);
const publicFields = "id, client_key, name, ip, reason, duration, operator, created_at, status, confirmed_at, expires_at, ended_at, error, end_operator";

async function body(request) {
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return null;
  const text = await request.text();
  if (text.length > 2048) return null;
  try { return JSON.parse(text); } catch { return null; }
}

export async function manualPortalStatus(request, db, device, url, json) {
  const headers = { "Cache-Control": "no-store" };
  if (request.headers.get("Origin") !== url.origin) {
    return json({ active: false }, 403, headers);
  }
  const data = await body(request);
  if (!data || !validMac(data.mac) || typeof data.ip !== "string" ||
      !/^10\.88\.50\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4])$/.test(data.ip)) {
    return json({ active: false }, 400, headers);
  }
  const row = await db.prepare(`SELECT 1 AS active FROM manual_access
    WHERE device = ? AND mac = ? AND ip = ? AND status = 'active'
      AND confirmed_at IS NOT NULL AND expires_at > ?`).bind(device, data.mac, data.ip, epoch()).first();
  return json({ active: Boolean(row) }, 200, headers);
}

export async function manualAdmin(request, db, device, url, json, { controlled = false, available = false } = {}) {
  const now = epoch();
  if (request.method === "GET" && url.searchParams.has("page")) {
    const pageSize = 20;
    const page = Number(url.searchParams.get("page"));
    const date = url.searchParams.get("date") || "";
    const time = url.searchParams.get("time") || "";
    const search = (url.searchParams.get("search") || "").trim();
    const headers = { "Cache-Control": "no-store" };
    if (!Number.isSafeInteger(page) || page < 1 || search.length > 100 ||
        (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) ||
        (time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) {
      return json({ error: "invalid_filter" }, 400, headers);
    }

    const conditions = ["device = ?"];
    const values = [device];
    if (date) {
      const start = Date.parse(date + "T00:00:00-03:00") / 1000;
      if (!Number.isFinite(start)) return json({ error: "invalid_filter" }, 400, headers);
      conditions.push("created_at >= ? AND created_at < ?");
      values.push(start, start + 86400);
    }
    if (time) {
      conditions.push("strftime('%H:%M', created_at, 'unixepoch', '-03:00') = ?");
      values.push(time);
    }
    if (search) {
      conditions.push("(instr(lower(name), lower(?)) > 0 OR instr(ip, ?) > 0)");
      values.push(search, search);
    }
    const where = " WHERE " + conditions.join(" AND ");
    const [count, open] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS total FROM manual_access" + where).bind(...values).first(),
      db.prepare("SELECT id, client_key, name, ip, status, expires_at FROM manual_access WHERE device = ? AND status IN ('pending','granting','active','revoking')").bind(device).all()
    ]);
    const pages = Math.max(1, Math.ceil(count.total / pageSize));
    const current = Math.min(page, pages);
    const showAll = url.searchParams.get("all") === "1";
    const ordered = "SELECT " + publicFields + " FROM manual_access" + where + " ORDER BY created_at DESC, id DESC";
    const { results } = await (showAll
      ? db.prepare(ordered).bind(...values)
      : db.prepare(ordered + " LIMIT ? OFFSET ?").bind(...values, pageSize, (current - 1) * pageSize)).all();
    return json({ items: results, open: open.results, page: showAll ? 1 : current,
      pages: showAll ? 1 : pages, total: count.total }, 200, headers);
  }
  if (request.method === "GET") {
    const { results } = await db.prepare(
      "SELECT " + publicFields + " FROM manual_access WHERE device = ? ORDER BY created_at DESC, id DESC LIMIT 100"
    ).bind(device).all();
    return json({ items: results });
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (request.headers.get("Origin") !== url.origin) return json({ error: "origin_not_allowed" }, 403);
  const data = await body(request);
  if (data?.action === "delete_all" && data.confirm === true) {
    const result = await db.prepare(`DELETE FROM manual_access
      WHERE device = ? AND status IN ('ended','expired','failed')`).bind(device).run();
    return json({ deleted: result.meta.changes });
  }
  if (!data || !validId(data.id)) return json({ error: "invalid_request" }, 400);
  if (data.action === "delete") {
    const deleted = await db.prepare(`DELETE FROM manual_access
      WHERE device = ? AND id = ? AND status IN ('ended','expired','failed') RETURNING id`)
      .bind(device, data.id).first();
    return deleted ? json(deleted) : json({ error: "access_not_deletable" }, 409);
  }
  if (data.action === "end") {
    const updated = await db.prepare(`UPDATE manual_access SET
      status = CASE WHEN status = 'pending' THEN 'ended' ELSE 'revoking' END,
      ended_at = CASE WHEN status = 'pending' THEN ? ELSE NULL END,
      claim = CASE WHEN status = 'granting' THEN claim ELSE NULL END,
      claimed_at = CASE WHEN status = 'granting' THEN claimed_at ELSE NULL END,
      end_operator = 'admin' WHERE device = ? AND id = ? AND status IN ('pending','granting','active')
      RETURNING id, status`).bind(now, device, data.id).first();
    return updated ? json(updated, 202) : json({ error: "access_not_open" }, 409);
  }
  if (data.action !== "grant" || !validId(data.client_key) || !Number.isInteger(data.duration) ||
      data.duration < 60 || data.duration > 86400 || typeof data.reason !== "string" || data.reason.length > 120) {
    return json({ error: "invalid_request" }, 400);
  }
  const existing = await db.prepare("SELECT id, status, client_key FROM manual_access WHERE device = ? AND id = ?")
    .bind(device, data.id).first();
  if (existing) return existing.client_key === data.client_key ? json({ id: existing.id, status: existing.status }, 202) : json({ error: "request_conflict" }, 409);

  if (controlled && !available) return json({ error: "mode_unavailable" }, 503);
  const snapshot = await db.prepare(`SELECT sampled_at, snapshot FROM dashboard_telemetry
    WHERE device = ? ORDER BY slot DESC LIMIT 1`).bind(device).first();
  const client = snapshot && now - snapshot.sampled_at <= 90 &&
    JSON.parse(snapshot.snapshot).clients.find(row => row.client_key === data.client_key);
  if (!client || client.access !== "portal" || !validMac(client.mac)) return json({ error: "client_not_waiting" }, 409);
  // Insert and mode check share a statement with the transition's D1.
  const row = await db.prepare(`INSERT OR IGNORE INTO manual_access
    (id, device, client_key, mac, ip, name, reason, duration, operator, created_at, status)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?, 'pending'
    WHERE NOT EXISTS (SELECT 1 FROM device_queue WHERE device_id = ? AND client_id = ? AND status IN ('pending','claimed'))
      ${controlled ? "AND EXISTS (SELECT 1 FROM flash_mode WHERE id=1 AND mode='paid')" : ""}
    RETURNING id, status`).bind(data.id, device, data.client_key, client.mac, client.ip, client.name || "",
      data.reason.trim(), data.duration, now, device, client.mac).first();
  // Keep idempotent POST retries even when another request won the insert.
  const saved = row || await db.prepare("SELECT id,status FROM manual_access WHERE device=? AND id=? AND client_key=?")
    .bind(device, data.id, data.client_key).first();
  return saved ? json(saved, 202) : json({ error: "access_conflict" }, 409);
}

export async function claimManual(db, device, { controlled = false, available = false } = {}) {
  const now = epoch();
  await db.batch([
    db.prepare(`UPDATE manual_access SET status = 'failed', ended_at = ?, error = 'router_unavailable'
      WHERE device = ? AND status = 'pending' AND created_at < ?`).bind(now, device, now - 120),
    db.prepare(`UPDATE manual_access SET status = 'ended', ended_at = ?, end_operator = 'sistema'
      WHERE device = ? AND status = 'pending' AND EXISTS (
        SELECT 1 FROM device_queue q WHERE q.device_id = manual_access.device
        AND q.client_id = manual_access.mac AND q.status IN ('pending','claimed'))`).bind(now, device),
    db.prepare(`UPDATE manual_access SET status = 'revoking', end_operator = 'sistema',
      claim = CASE WHEN status = 'granting' THEN claim ELSE NULL END,
      claimed_at = CASE WHEN status = 'granting' THEN claimed_at ELSE NULL END
      WHERE device = ? AND status IN ('granting','active') AND
        (expires_at <= ? OR EXISTS (SELECT 1 FROM device_queue q WHERE q.device_id = manual_access.device
          AND q.client_id = manual_access.mac AND q.status IN ('pending','claimed')))`).bind(device, now)
  ]);

  if (controlled) {
    // An unacknowledged grant is uncertain after its lease. Outside Paid recover it
    // by removal. This check is independent of the Event service binding.
    try {
      await db.prepare(`UPDATE manual_access SET status='revoking', end_operator='sistema'
        WHERE device=? AND status='granting' AND claimed_at<=?
          AND EXISTS (SELECT 1 FROM flash_mode WHERE id=1 AND mode<>'paid')`)
        .bind(device, now - 30).run();
    } catch {
      // The coordinator can fail independently of already requested removals.
    }
  }

  const revoke = await db.prepare(`UPDATE manual_access SET claim=?, claimed_at=?
    WHERE id=(SELECT id FROM manual_access WHERE device=? AND status='revoking'
      AND (claimed_at IS NULL OR claimed_at<=?) ORDER BY created_at,id LIMIT 1)
    RETURNING id,mac,ip,status,claim,expires_at,duration`)
    .bind(crypto.randomUUID(), now, device, now - 30).first();
  if (revoke || (controlled && !available)) return revoke;

  return db.prepare(`UPDATE manual_access SET status = 'granting',
    claim = ?, claimed_at = ?, expires_at = COALESCE(expires_at, ? + duration + 30)
    WHERE id = (SELECT m.id FROM manual_access m
      WHERE m.device = ? AND (m.status = 'pending' OR
        (m.status = 'granting' AND (m.claimed_at IS NULL OR m.claimed_at <= ?)))
        AND NOT EXISTS (SELECT 1 FROM manual_access r WHERE r.device = m.device AND r.status = 'revoking')
        AND NOT EXISTS (
        SELECT 1 FROM device_queue q WHERE q.device_id = m.device
          AND q.client_id = m.mac AND q.status IN ('pending','claimed'))
        ${controlled ? "AND EXISTS (SELECT 1 FROM flash_mode WHERE id=1 AND mode='paid')" : ""}
      ORDER BY m.created_at,m.id LIMIT 1)
    RETURNING id, mac, ip, status, claim, expires_at, duration`).bind(crypto.randomUUID(), now, now, device, now - 30).first();
}

export async function acknowledgeManual(request, db, device, json) {
  const data = await body(request);
  if (!data || !validId(data.id) || !validId(data.claim) ||
      !["applied","skipped","removed"].includes(data.result)) return json({ error: "invalid_request" }, 400);
  const now = epoch();
  const grantedUntil = data.result === "applied" ? data.expires_at : null;
  if (data.result === "applied" && (!Number.isSafeInteger(grantedUntil) ||
      grantedUntil < now - 120 || grantedUntil > now + 86405)) return json({ error: "invalid_expiry" }, 400);
  const row = await db.prepare(`UPDATE manual_access SET
      status = CASE
        WHEN status = 'revoking' AND ? = 'removed' THEN CASE WHEN expires_at <= ? THEN 'expired' ELSE 'ended' END
        WHEN status = 'granting' AND ? = 'applied' AND ? > ? THEN 'active'
        WHEN status = 'granting' AND ? = 'skipped' THEN 'failed'
        ELSE 'revoking' END,
      confirmed_at = CASE WHEN ? = 'applied' THEN COALESCE(confirmed_at, ?) ELSE confirmed_at END,
      expires_at = CASE WHEN ? = 'applied' THEN ? ELSE expires_at END,
      ended_at = CASE WHEN ? IN ('removed','skipped') THEN ? ELSE ended_at END,
      error = CASE WHEN ? = 'skipped' THEN 'client_changed_or_account_exists' ELSE error END,
      claimed_at = NULL
    WHERE device = ? AND id = ? AND claim = ?
      AND ((status = 'granting' AND ? IN ('applied','skipped')) OR status = 'revoking')
      AND (? IS NULL OR (? <= expires_at AND ? <= ? + duration + 5))
    RETURNING id, status`).bind(data.result, now, data.result, grantedUntil, now, data.result, data.result, now,
      data.result, grantedUntil, data.result, now, data.result, device, data.id, data.claim, data.result,
      grantedUntil, grantedUntil, grantedUntil, now).first();
  if (row) return json({ ok: true, ...row });
  const repeat = await db.prepare("SELECT id, status, expires_at FROM manual_access WHERE device = ? AND id = ? AND claim = ?")
    .bind(device, data.id, data.claim).first();
  const sameResult = repeat && (
    (repeat.status === "active" && data.result === "applied" && repeat.expires_at === grantedUntil) ||
    (repeat.status === "failed" && data.result === "skipped") ||
    (["ended","expired"].includes(repeat.status) && data.result === "removed")
  );
  return sameResult ? json({ ok: true, id: repeat.id, status: repeat.status }) :
    json({ error: "claim_not_found" }, 409);
}
