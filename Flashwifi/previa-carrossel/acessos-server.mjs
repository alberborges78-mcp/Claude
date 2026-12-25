import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { dashboardPage } from "../dashboard.mjs";
import { manualAdmin } from "../manual-access.mjs";

const device = "FLASH-WIFI";
const origin = "http://127.0.0.1:5183";
const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../manual-access.sql", import.meta.url), "utf8"));
const seed = sqlite.prepare(`INSERT INTO manual_access
  (id, device, client_key, mac, ip, name, reason, duration, operator, created_at, status)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const now = Math.floor(Date.now() / 1000);
const names = ["Samsung Galaxy", "iPhone", "Notebook", "Tablet"];
for (let i = 0; i < 45; i++) {
  seed.run(randomUUID(), device, randomUUID(), "02:00:00:00:00:" + i.toString(16).padStart(2, "0"),
    "10.88.50." + (200 + i), names[i % names.length], "Teste de prévia", 600, "admin",
    now - i * 900, i === 0 ? "active" : i % 3 === 0 ? "expired" : "ended");
}

const db = {
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return { bind(...params) {
      return {
        first: async () => stmt.get(...params),
        all: async () => ({ results: stmt.all(...params) }),
        run: async () => ({ meta: stmt.run(...params) })
      };
    } };
  }
};
function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    if (req.method === "GET" && url.pathname === "/admin/") {
      return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" })
        .end(dashboardPage(randomUUID()).replace("<title>", "<title>Prévia local · "));
    }
    if (req.method === "GET" && url.pathname === "/") {
      return res.writeHead(302, { Location: "/admin/#clients" }).end();
    }
    let response = json({ error: "not_found" }, 404);
    if (req.method === "GET" && url.pathname === "/admin/api/overview") {
      response = json({ sample: null, points: [], totals: null, now });
    }
    if (url.pathname === "/admin/api/manual-access") {
      const chunks = [];
      let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 2048) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const request = new Request(url, { method: req.method, headers: req.headers, body });
      response = await manualAdmin(request, db, device, url, json);
    }
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(await response.text());
  } catch {
    res.writeHead(500).end("Falha na prévia local.");
  }
}).listen(5183, "127.0.0.1", () => console.log("Prévia: " + origin + "/admin/#clients"));
