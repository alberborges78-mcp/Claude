import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { eventHmlArtifacts } from './eventos-hml.mjs';

const artifacts = eventHmlArtifacts();
const executor = artifacts['fw80-eventos-hml.source.rsc'];
const guard = artifacts['fw80-eventos-hml-guard.source.rsc'];
const rollback = artifacts['fw80-eventos-hml-rollback.source.rsc'];

test('candidato HML só chama os cinco endpoints de Eventos e separa os dois tokens', () => {
  assert.deepEqual(executor.match(/https?:\/\/[^"]+/g), ['https://flashwifi-api-homologacao.alberborges78.workers.dev']);
  const fetches = executor.split('\n').filter(line => line.includes('/tool/fetch'));
  assert.equal(fetches.length, 5);
  const expected = new Map([
    ['queue', ['post', 'headers']],
    ['ack', ['post', 'headers']],
    ['event-mode', ['get', 'headers']],
    ['recover', ['post', 'authorityHeaders']],
    ['permit', ['post', 'authorityHeaders']]
  ]);
  for (const line of fetches) {
    const route = line.match(/"\/device\/([a-z-]+)\?source=event"/)?.[1];
    assert.ok(expected.has(route), line);
    const [method, headers] = expected.get(route);
    assert.ok(line.includes(`http-method=${method} http-header-field=$${headers}`), line);
    assert.match(line, /check-certificate=yes http-max-redirect-count=0/);
    expected.delete(route);
  }
  assert.equal(expected.size, 0);
  assert.match(executor, /:local headers \("Authorization: Bearer " \. \$queueKey \. \$routerHeader\)/);
  assert.match(executor, /:local authorityHeaders \("Authorization: Bearer " \. \$recoveryKey \. \$routerHeader\)/);
  assert.match(executor, /X-Flash-Router-ID:rb750r2-/);
  assert.match(executor, /"\?source=event"|\?source=event" \. \$queueQuery/);
  assert.match(executor, /:local queueQuery "&replay=1"/);
  assert.match(executor, /\$eventMode = "drain-event"\)\) do=\{ :set queueQuery "&maintenance=1"/);
  assert.ok(executor.indexOf('# Complete local revocation') < executor.indexOf('/device/event-mode'));
  assert.ok(executor.indexOf('/device/event-mode') < executor.indexOf('/device/queue'));
  assert.doesNotMatch(executor, /device\/events|binding=|FLASH_DEVICE_TOKEN|prepareSingle|fw80-vinculo|flashwifi-edge|flashwifi-manual|perfil-flash|\/system\/scheduler\//);
});

test('escopo e propriedade precedem alterações em todas as fontes RouterOS', () => {
  for (const source of [executor, guard, rollback]) {
    assert.match(source, /\[:jobname\]/);
    assert.match(source, /\/system\/routerboard\/get model\] != "RB750r2"/);
    assert.match(source, /where name="vlan80-bancada" and vlan-id=80/);
    assert.match(source, /where interface="vlan80-bancada" and address="10\.88\.80\.1\/24" and disabled=no/);
    assert.match(source, /where name="hotspot-bancada" and interface="vlan80-bancada"/);
    assert.match(source, /where name="dhcp-bancada" and interface="vlan80-bancada"/);
    assert.match(source, /10\[\.\]88\[\.\]80\[\.\]\[2-9\]\[0-9\]/);
    assert.match(source, /evhml80-/);
    assert.doesNotMatch(source, /"event80-|flash-event:|fw80-journal-|fw80-deny-|\/ip\/firewall\/filter\//);
  }
  assert.match(executor, /where server="dhcp-bancada" and address=\$jobIp and status="bound"/);
  assert.match(executor, /:local expectedHostAuthorization \$2;/);
  assert.match(executor, /where server="hotspot-bancada" and address=\$jobIp and mac-address=\$jobMac and authorized=\$expectedHostAuthorization and bypassed=no/);
  assert.doesNotMatch(executor, /authorized=\$authorized/);
  assert.match(executor, /active-mac-address/);
  assert.match(executor, /\$serverProfile != "perfil-eventos-config-hml"/);
  assert.match(executor, /get \$profileId address-list\] != "fw80-evento-final"/);
  assert.match(executor, /:local permitUntil \[\$permitGrant/);
  assert.ok(executor.indexOf(':local permitUntil [$permitGrant') < executor.indexOf('/ip/hotspot/active/login'));
  assert.match(guard, /flashWifiEventHmlGuardTick/);
  assert.match(guard, /fw80-hml-journal-/);
  assert.doesNotMatch(guard, /\/tool\/fetch|password/);
  assert.match(rollback, /\/system\/scheduler\/disable \$executor/);
  assert.match(rollback, /\/system\/scheduler\/disable \$guard/);
  assert.match(rollback, /fw80-hml-deny-/);
  assert.match(rollback, /where server="hotspot-bancada" and user=\$username and mac-address=\$mac and address=\$ip/);
  assert.match(rollback, /\/ip\/hotspot\/user\/disable \$userId; \} on-error=\{ :set unsafe true;/);
  assert.match(rollback, /\/ip\/hotspot\/active\/remove \$row; \} on-error=\{ :set unsafe true;/);
  assert.ok(rollback.indexOf('/ip/hotspot/active/remove $row') < rollback.indexOf('/ip/firewall/address-list/add'));
  assert.match(rollback, /\(\[:len \$enabledUsers\] != 0\) or \(\[:len \$activeSessions\] != 0\)/);
  assert.ok(rollback.indexOf('Corte HML incompleto') < rollback.indexOf('/system/scheduler/disable $guard'));
  assert.doesNotMatch(rollback, /\/tool\/fetch|\/ip\/hotspot\/user\/remove|\/ip\/firewall\/address-list\/remove/);
});

test('artefatos de parser sem execução preservam os corpos exatos e hashes', () => {
  const rows = artifacts['SHA256SUMS.txt'].trimEnd().split('\n');
  assert.equal(rows.length, 6);
  for (const row of rows) {
    const [hash, name] = row.split('  ');
    const text = artifacts[name];
    assert.equal(createHash('sha256').update(text).digest('hex'), hash);
    if (name.endsWith('.dry-run.rsc')) {
      assert.equal(text, '# Parse only. The body cannot run.\n:if (false) do={\n' +
        artifacts[name.replace('.dry-run.rsc', '.source.rsc')] + '};\n');
    }
    const commands = text.replace(/"(?:\\.|[^"\\])*"|#[^\n]*/g, '');
    const stack = [];
    for (const char of commands) {
      if ('([{'.includes(char)) stack.push(char);
      if (')]}'.includes(char)) assert.equal(stack.pop(), '([{'[')]}'.indexOf(char)], name);
    }
    assert.equal(stack.length, 0, name);
  }
});
