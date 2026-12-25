PATCH="from pathlib import Path\np=Path('worker.js')\ns=p.read_text(encoding='utf-8-sig')\ndef rep(a,b):\n global s\n assert s.count(a)==1,a\n s=s.replace(a,b)\nrep('SELECT id, price_cents, duration_seconds FROM plans WHERE id = ? AND active = 1','SELECT id, name, price_cents, duration_seconds FROM plans WHERE id = ? AND active = 1')\nrep(').bind(provider === \"bb\" ? bbPaymentReference(env, orderId) : null, orderId)\\n    ]);', ''').bind(provider === \"bb\" ? bbPaymentReference(env, orderId) : null, orderId),\n      env.DB.prepare(\n        \\x60INSERT OR IGNORE INTO order_contacts (order_id, payer_email, plan_name)\n         SELECT id, ?, ? FROM orders WHERE id = ? AND client_id = ? AND plan_id = ?\\x60\n      ).bind(payerEmail, plan.name, orderId, clientId, planId)\n    ]);''')\nrep('  <p id=\"status\" role=\"status\">Carregando planos', '''  <section aria-labelledby=\"export-title\">\n    <h2 id=\"export-title\">E-mails do checkout</h2>\n    <p><a href=\"/admin/exports/checkout-emails.csv?status=all\">Exportar todos (CSV)</a></p>\n    <p><a href=\"/admin/exports/checkout-emails.csv?status=paid\">Exportar s\\u00f3 pagantes (CSV)</a></p>\n  </section>\n  <p id=\"status\" role=\"status\">Carregando planos''')\nrep('async function admin(request, env, url) {', '''function csvCell(value) {\n  const text = String(value ?? \"\");\n  const safe = /^[\\\\s\\\\u0000-\\\\u001f]*[=+\\\\-@]|^[\\\\t\\\\r\\\\n]/.test(text) ? \"'\" + text : text;\n  return '\"' + safe.replaceAll('\"', '\"\"') + '\"';\n}\n\nasync function checkoutEmailExport(env, url) {\n  const filter = url.searchParams.get(\"status\") ?? \"all\";\n  if (filter !== \"all\" && filter !== \"paid\") return json({ error: \"invalid_filter\" }, 400);\n  const snapshot = await env.DB.prepare(\"SELECT COALESCE(MAX(rowid), 0) AS last_id FROM order_contacts\").bind().first();\n  const encoder = new TextEncoder();\n  let cursor = 0;\n  const stream = new ReadableStream({\n    start(controller) {\n      controller.enqueue(encoder.encode(\"\\\\uFEFFEmail;Data (UTC);Plano;Status do pagamento\\\\r\\\\n\"));\n    },\n    async pull(controller) {\n      const { results } = await env.DB.prepare(\n        \\x60SELECT c.rowid AS row_id, c.payer_email, o.created_at, c.plan_name,\n                CASE WHEN p.status = 'confirmed' THEN 'Pago'\n                     WHEN o.status = 'payment_expired' THEN 'Expirado'\n                     ELSE 'Pendente' END AS payment_label\n         FROM order_contacts c JOIN orders o ON o.id = c.order_id\n         JOIN payments p ON p.order_id = o.id\n         WHERE c.rowid > ? AND c.rowid <= ? AND (? = 0 OR p.status = 'confirmed')\n         ORDER BY c.rowid LIMIT 500\\x60\n      ).bind(cursor, snapshot.last_id, Number(filter === \"paid\")).all();\n      if (results.length) {\n        cursor = results.at(-1).row_id;\n        const lines = results.map(row => [row.payer_email, row.created_at, row.plan_name, row.payment_label].map(csvCell).join(\";\"));\n        controller.enqueue(encoder.encode(lines.join(\"\\\\r\\\\n\") + \"\\\\r\\\\n\"));\n      }\n      if (results.length < 500) controller.close();\n    }\n  });\n  return new Response(stream, { headers: {\n    \"Content-Type\": \"text/csv; charset=utf-8\",\n    \"Content-Disposition\": 'attachment; filename=\"flashwifi-emails-' + filter + '.csv\"',\n    \"Cache-Control\": \"private, no-store\",\n    \"Referrer-Policy\": \"no-referrer\",\n    \"X-Content-Type-Options\": \"nosniff\"\n  } });\n}\n\nasync function admin(request, env, url) {''')\nrep('  const fields = \"id, name, description, price_cents, duration_seconds, active\";','''  if (request.method === \"GET\" && pathname === \"/admin/exports/checkout-emails.csv\") {\n    return checkoutEmailExport(env, url);\n  }\n\n  const fields = \"id, name, description, price_cents, duration_seconds, active\";''')\np.write_bytes(s.encode())\n"
MIGRATION="CREATE TABLE IF NOT EXISTS order_contacts (order_id TEXT PRIMARY KEY REFERENCES orders(id), payer_email TEXT NOT NULL, plan_name TEXT NOT NULL);\n"
TEST="\ntest('checkout email is recorded once and the CSV is private and filterable', async () => {\n  const f = bbFixture();\n  const password = 'fixture-admin-password-12345';\n  f.env.FLASH_ADMIN_PASSWORD = password;\n  const auth = { Authorization: 'Basic ' + btoa('admin:' + password) };\n  const url = 'https://portal.invalid/admin/exports/checkout-emails.csv';\n  const exportCsv = (filter, headers = auth) => worker.fetch(new Request(url + '?status=' + filter, {headers}), f.env);\n  assert.equal((await exportCsv('all', {})).status, 401);\n  assert.equal((await f.start()).status, 200);\n  assert.equal((await f.create()).status, 200);\n  assert.equal((await f.create()).status, 200);\n  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM order_contacts').get().n, 1);\n  assert.match(await (await exportCsv('all')).text(), /fixture@example\\.com.*Pendente/);\n  assert.doesNotMatch(await (await exportCsv('paid')).text(), /fixture@example/);\n  f.db.exec(\"UPDATE payments SET status='confirmed'; UPDATE order_contacts SET plan_name='=1+1';\");\n  const csv = await exportCsv('paid');\n  assert.equal(csv.status, 200);\n  assert.match(csv.headers.get('Cache-Control'), /no-store/);\n  assert.match(await csv.text(), /fixture@example\\.com.*\"'\\=1\\+1\";\"Pago\"/);\n});\n"
import hashlib, json, pathlib, re, shutil, subprocess, tempfile, time

root = pathlib.Path(__file__).resolve().parent
worker = root / "worker.js"
tests = root / "worker.test.mjs"
migration = root / "order-contacts.sql"
files = {f: f.read_bytes() for f in (worker, tests)}
baseline = worker.read_text(encoding="utf-8-sig")
if '    if (path === "/debug-bb"' in baseline:
    start = baseline.index('    if (path === "/debug-bb"')
    end = baseline.index('    if (path === "/admin"', start)
    baseline = baseline[:start] + baseline[end:]
assert hashlib.sha256(baseline.encode()).hexdigest() == "60a99b9b51f016a64cab091af164ec870db11148145e7b53110a5d1ae6af046d"
with tempfile.TemporaryDirectory() as folder:
    tmp = pathlib.Path(folder)
    for name in ("worker.js", "worker.test.mjs", "schema-preview.sql", "plan-admin.sql", "checkout-windows.sql", "payment-reconciliation.sql"):
        shutil.copyfile(root / name, tmp / name)
    (tmp / worker.name).write_bytes(baseline.encode())
    (tmp / migration.name).write_bytes(MIGRATION.encode())
    t = tmp / tests.name
    lines = t.read_text(encoding="utf-8-sig").splitlines(keepends=True)
    i = next(i for i, line in enumerate(lines) if "payment-reconciliation.sql" in line)
    lines.insert(i + 1, '  db.exec(readFileSync(new URL("./order-contacts.sql", import.meta.url), "utf8"));\n')
    t.write_bytes(("".join(lines) + TEST).encode())
    subprocess.run(["python", "-c", PATCH], cwd=tmp, check=True)
    subprocess.run(["node", "--test", str(t)], cwd=tmp, check=True)
    candidate = {f: (tmp / f.name).read_bytes() for f in files}

def run(command):
    p = subprocess.run(["cmd.exe", "/d", "/c", "npx.cmd wrangler " + command + " --config wrangler.production.toml"],
                       cwd=root, capture_output=True, timeout=110)
    if p.returncode:
        raise RuntimeError("Wrangler falhou em " + command.split()[0])
    return p.stdout.decode(errors="replace")

def active():
    versions = max(json.loads(run("deployments list --json")), key=lambda row: row["created_on"])["versions"]
    assert len(versions) == 1 and versions[0]["percentage"] == 100
    return versions[0]["version_id"]

def bindings(version):
    rows = json.loads(run("versions view " + version + " --json"))["resources"]["bindings"]
    return {(row.get("name"), row.get("type")) for row in rows}

def response_status(path):
    response = subprocess.run(["curl.exe", "-sS", "--max-time", "10", "-o", "NUL", "-w", "%{http_code}",
                               "https://flashwifi-api.alberborges78.workers.dev" + path], capture_output=True)
    return response.stdout if response.returncode == 0 else b""

old = active()
expected = bindings(old)
assert {("FLASH_ADMIN_PASSWORD", "secret_text"), ("FLASH_DEVICE_TOKEN", "secret_text"), ("BB_RELAY_SECRET", "secret_text")} <= expected
if migration.exists():
    assert migration.read_bytes() == MIGRATION.encode()
else:
    migration.write_bytes(MIGRATION.encode())
run("d1 execute flashwifi-db --remote --file order-contacts.sql --yes")
backup = root / "before-checkout-email-export"
backup.mkdir(exist_ok=True)
for f, data in files.items():
    (backup / f.name).write_bytes(data)
version = None
attempt = False
try:
    for f, data in candidate.items():
        f.write_bytes(data)
    version = re.search(r"Worker Version ID:\s*([0-9a-f-]{36})", run("versions upload --keep-vars"))[1]
    assert bindings(version) == expected and active() == old
    attempt = True
    run("versions deploy " + version + "@100% --yes")
    for i in range(3):
        if response_status("/admin/exports/checkout-emails.csv?status=all") == b"401" and response_status("/plans") == b"200":
            break
        if i == 2:
            raise RuntimeError("Falha na verificacao de producao.")
        time.sleep(2)
    assert active() == version
    print("Exportacao publicada e autenticacao conferida.")
except BaseException:
    try:
        if attempt and active() == version:
            run("versions deploy " + old + "@100% --yes")
    finally:
        for f, data in files.items():
            f.write_bytes(data)
    raise
