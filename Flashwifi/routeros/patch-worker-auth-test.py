from pathlib import Path

path = Path(r"C:\Users\Alecrim\Claude\Flashwifi\worker.test.mjs")
source = path.read_text(encoding="utf-8")
old = '''test("credencial temporaria anterior permite rotacao sem derrubar o roteador", async () => {
  const { env } = fixture();
  env.FLASH_DEVICE_TOKEN_PREVIOUS = "device-previous-test";
  const ping = token => worker.fetch(new Request("https://portal.invalid/device/ping", {
    headers: token ? { Authorization: "Bearer " + token } : {}
  }), env);
  assert.equal((await ping("device-test")).status, 200);
  assert.equal((await ping("device-previous-test")).status, 200);
  assert.equal((await ping("wrong-device-token")).status, 401);
  assert.equal((await ping()).status, 401);
  env.FLASH_DEVICE_TOKEN_PREVIOUS = env.FLASH_DEVICE_TOKEN;
  assert.equal((await ping("device-test")).status, 200);
});'''
new = '''test("credenciais anteriores em lista permitem rotacao gradual dos scripts RouterOS", async () => {
  const { env } = fixture();
  env.FLASH_DEVICE_TOKEN_PREVIOUS = " device-old-edge ,device-old-manual,, device-old-telemetry ";
  const ping = token => worker.fetch(new Request("https://portal.invalid/device/ping", {
    headers: token ? { Authorization: "Bearer " + token } : {}
  }), env);
  assert.equal((await ping("device-test")).status, 200);
  assert.equal((await ping("device-old-edge")).status, 200);
  assert.equal((await ping("device-old-manual")).status, 200);
  assert.equal((await ping("device-old-telemetry")).status, 200);
  assert.equal((await ping("wrong-device-token")).status, 401);
  assert.equal((await ping()).status, 401);
  env.FLASH_DEVICE_TOKEN_PREVIOUS = "device-test, device-old-edge";
  assert.equal((await ping("device-test")).status, 200);
  assert.equal((await ping("device-old-edge")).status, 200);
  assert.equal((await ping("device-old-manual")).status, 401);
});'''
if source.count(old) != 1:
    raise SystemExit("expected_test_block_not_unique")
path.write_text(source.replace(old, new), encoding="utf-8")
print("test_block_updated_once")
