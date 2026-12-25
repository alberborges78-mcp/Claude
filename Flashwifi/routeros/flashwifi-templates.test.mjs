import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('./' + name + '.template.rsc', import.meta.url), 'utf8');
const edge = read('flashwifi-edge');
const manual = read('flashwifi-manual');
const telemetry = read('flashwifi-telemetry');
const templates = { edge, manual, telemetry };

test('os três templates usam o endpoint de produção cadastrado', () => {
  for (const [name, source] of Object.entries(templates)) {
    assert.match(source, /https:\/\/flashwifi-api\.alberborges78\.workers\.dev/, name);
  }
});

test('cada template tem um placeholder de token e nenhum Bearer real', () => {
  for (const [name, source] of Object.entries(templates)) {
    assert.equal((source.match(/__FLASH_DEVICE_TOKEN__/g) || []).length, 1, name);
    assert.doesNotMatch(source, /Authorization:\s*Bearer\s+(?!__FLASH_DEVICE_TOKEN__)[A-Za-z0-9_-]{24,}/i, name);
  }
});

test('somente executores comercial e manual recebem senha MAC', () => {
  assert.equal((edge.match(/__FLASH_HOTSPOT_MAC_PASSWORD__/g) || []).length, 1);
  assert.equal((manual.match(/__FLASH_HOTSPOT_MAC_PASSWORD__/g) || []).length, 1);
  assert.equal((telemetry.match(/__FLASH_HOTSPOT_MAC_PASSWORD__/g) || []).length, 0);
});

test('fila comercial mantém contrato de claim e ACK', () => {
  assert.match(edge, /\/device\/queue/);
  assert.match(edge, /\/device\/ack/);
  assert.match(edge, /claim_token/);
  assert.match(edge, /access_expires_at/);
  assert.match(edge, /ackData->"ok"/);
});

test('fila manual mantém contrato independente de concessão e revogação', () => {
  assert.match(manual, /\/device\/manual-queue/);
  assert.match(manual, /\/device\/manual-ack/);
  assert.match(manual, /granting/);
  assert.match(manual, /revoking/);
  assert.match(manual, /expires_at/);
});

test('telemetria publica snapshot sem depender das filas comerciais', () => {
  assert.match(telemetry, /\/device\/telemetry/);
  assert.match(telemetry, /client_key|clientCount|client_count/);
  assert.doesNotMatch(telemetry, /\/device\/(?:queue|ack|manual-queue|manual-ack)/);
});

test('templates não instalam nem alteram schedulers', () => {
  for (const [name, source] of Object.entries(templates)) {
    assert.doesNotMatch(source, /\/system\/scheduler\/(?:add|set|remove)/, name);
  }
});
