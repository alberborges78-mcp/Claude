import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const executorName = 'fw80-eventos-hml';
const guardName = 'fw80-eventos-hml-guard';
const rollbackName = 'fw80-eventos-hml-rollback';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

function replace(text, anchor, value) {
  if (text.split(anchor).length !== 2) throw Error(`Fonte RouterOS mudou: ${anchor}`);
  return text.replace(anchor, () => value);
}

function between(text, start, end) {
  const first = text.indexOf(start);
  const last = end === undefined ? text.length : text.indexOf(end, first + start.length);
  if (first < 0 || first >= last) throw Error(`Bloco RouterOS ausente: ${start}`);
  return text.slice(first, last);
}

function dedicatedNames(text) {
  // The account prefix and comment prefix retain the lengths used by the shared engine.
  return text.replaceAll('event80-', 'evhml80-')
    .replaceAll('flash-event:', 'flash-evhml:')
    .replaceAll('fw80-journal-', 'fw80-hml-journal-')
    .replaceAll('fw80-deny-', 'fw80-hml-deny-')
    .replaceAll('fw80-(journal|deny)-', 'fw80-hml-(journal|deny)-')
    .replaceAll('flashWifiEvent', 'flashWifiEventHml')
    .replaceAll('flashwifi-event-guard', guardName);
}

const scope = String.raw`:if (([/system/routerboard/get model] != "RB750r2") or ([:len [/interface/vlan/find where name="vlan80-bancada" and vlan-id=80]] != 1) or ([:len [/ip/address/find where interface="vlan80-bancada" and address="10.88.80.1/24" and disabled=no]] != 1) or ([:len [/ip/hotspot/find where name="hotspot-bancada" and interface="vlan80-bancada"]] != 1) or ([:len [/ip/dhcp-server/find where name="dhcp-bancada" and interface="vlan80-bancada"]] != 1)) do={
    :error "Escopo da bancada HML divergente";
};`;

const modeRead = String.raw`:local eventMode "unknown";
:do {
    :local status [/tool/fetch url=($cloud . "/device/event-mode?source=event") http-method=get http-header-field=$headers output=user as-value check-certificate=yes http-max-redirect-count=0 duration=3s];
    :set eventMode ([:deserialize from=json value=($status->"data") options=json.no-string-conversion]->"mode");
} on-error={ :error "Modalidade HML indisponivel"; };
:if (($eventMode = "paid") or ($eventMode = "drain-paid")) do={
    :foreach row in=$liveRows do={
        :do {
            :local record [$journalRead $row];
            :if (($record->"phase") != "revoked") do={
                $cutJournal $record $guestProfile $ownedUser $ownedActive $journalPut $journalRead $sameIdentity;
            };
        } on-error={ :log warning "FlashWiFi HML: corte por modalidade em revisao"; };
    };
    :return 0;
};
:if (($eventMode != "event") and ($eventMode != "drain-event")) do={ :return 0; };
`;

export function buildEventExecutorHml() {
  const source = read('../event-preview/nuvem/executor-bancada.rsc');
  let engine = between(source, ':local now', ':local headers ("Authorization: Bearer "') +
    between(source, ':local requestRecovery do={', ':local prepareSingle do={') +
    modeRead +
    between(source, '# At most one recovery request per tick;');
  engine = replace(engine, ':local eventMode "event";\n', '');
  engine = replace(engine, between(engine, ':if ([:typeof $job] != "array") do={\n    :if (($eventMode', '$validateJob $job;'),
    ':if ([:typeof $job] != "array") do={ :return 0; };\n\n');
  engine = replace(engine, ':local queueQuery "?replay=1";', ':local queueQuery "&replay=1";');
  engine = replace(engine, ':if ($maintenance = true) do={ :set queueQuery "?maintenance=1"; };',
    ':if (($maintenance = true) or ($eventMode = "drain-event")) do={ :set queueQuery "&maintenance=1"; };');
  engine = replace(engine, '"/device/events/claim"', '"/device/queue?source=event"');
  engine = replace(engine, '"/device/events/ack" . "?strict=1"', '"/device/ack?source=event"');
  engine = replace(engine, '"/device/events/recover"', '"/device/recover?source=event"');
  engine = replace(engine, '"/device/events/permit"', '"/device/permit?source=event"');
  engine = replace(engine, ':local authorized $2;', ':local expectedHostAuthorization $2;');
  engine = replace(engine, 'authorized=$authorized', 'authorized=$expectedHostAuthorization');
  engine = replace(engine, 'if (([:len $methods] = 0) or ($methods ~ "cookie|trial|(^|[,;])mac([,;]|\\$)"))',
    'if (($serverProfile != "perfil-eventos-config-hml") or (($methods != "") and ($methods != "https")))');
  engine = replace(engine, 'if (([/ip/hotspot/user/profile/get $profileId add-mac-cookie])',
    'if (([/ip/hotspot/user/profile/get $profileId address-list] != "fw80-evento-final") or ([/ip/hotspot/user/profile/get $profileId add-mac-cookie])');

  const header = String.raw`# FlashWiFi Eventos HML. Source template. Credentials remain external until authorized staging.
:if (([:jobname] != "${executorName}") or ([/system/script/job/print count-only where script="${executorName}"] > 1)) do={ :return 0; };
${scope}
:local cloud "https://flashwifi-api-homologacao.alberborges78.workers.dev";
:local queueKey "__EVENT_QUEUE_KEY__";
:local recoveryKey "__EVENT_RECOVERY_KEY__";
:if ((($queueKey ~ "^[A-Za-z0-9_-]{32,128}\$") = false) or (($recoveryKey ~ "^[A-Za-z0-9_-]{32,128}\$") = false) or ($queueKey = $recoveryKey)) do={
    :error "Credenciais de Eventos HML ausentes ou invalidas";
};
:local routerSerial [/system/routerboard/get serial-number];
:if (($routerSerial ~ "^[A-Za-z0-9]{6,32}\$") = false) do={ :error "Serial RouterBOARD invalido"; };
:local routerHeader (",Content-Type: application/json,X-Flash-Router-ID:rb750r2-" . $routerSerial);
:local headers ("Authorization: Bearer " . $queueKey . $routerHeader);
:local authorityHeaders ("Authorization: Bearer " . $recoveryKey . $routerHeader);
:local hotspotName "hotspot-bancada";
`;
  return header + ':do {\n' + dedicatedNames(engine) + String.raw`} on-error={
    :global flashWifiEventHmlLastWarning;
    :local uptime [:tonsec [/system/resource/get uptime]];
    :if (([:typeof $flashWifiEventHmlLastWarning] != "num") or (($uptime - $flashWifiEventHmlLastWarning) >= 60000000000)) do={
        :set flashWifiEventHmlLastWarning $uptime;
        :log warning "FlashWiFi HML: ciclo do executor em revisao";
    };
};
`;
}

export function buildEventGuardHml() {
  const original = read('./flashwifi-event-guard.rsc');
  const sweep = replace(between(original, ':global flashWifiEventGuardTick;'),
    '(($profile != "fw80-evento-final") and ($profile != "default"))', '($profile != "fw80-evento-final")');
  return `# Guarda offline de Eventos HML. Mesmo proprietario do executor.\n` +
    `:if (([:jobname] != "${guardName}") or ([/system/script/job/print count-only where script="${guardName}"] > 1)) do={ :return 0; };\n` +
    scope + '\n' + dedicatedNames(sweep);
}

export function buildEventRollbackHml() {
  return String.raw`# Corte de contingencia. Executar somente na bancada e em janela autorizada.
:if (([:jobname] != "${rollbackName}") or ([/system/script/job/print count-only where script="${rollbackName}"] > 1)) do={ :return 0; };
${scope}
:local executor [/system/scheduler/find where name="${executorName}"];
:local guard [/system/scheduler/find where name="${guardName}"];
:if (([:len $executor] != 1) or ([:len $guard] != 1)) do={ :error "Agendadores de Eventos HML divergentes"; };
:if (([/system/scheduler/get [:pick $executor 0] on-event] != "${executorName}") or ([/system/scheduler/get [:pick $guard 0] on-event] != "${guardName}")) do={ :error "Agendadores de Eventos HML divergentes"; };
/system/scheduler/disable $executor;
:if ([/system/script/job/print count-only where script="${executorName}"] != 0) do={
    :error "Executor desagendado. Aguarde o fim do ciclo e repita o corte";
};
:local unsafe false;
:foreach userId in=[/ip/hotspot/user/find where server="hotspot-bancada" and name~"^evhml80-" and comment~"^flash-evhml:evhml80-"] do={
    :do {
        :local username [/ip/hotspot/user/get $userId name];
        :local marker [/ip/hotspot/user/get $userId comment];
        :local mac [/ip/hotspot/user/get $userId mac-address];
        :local ip [/ip/hotspot/user/get $userId address];
        :local deadline [:tonum [:pick $marker ([:len $username] + 13) [:len $marker]]];
        :if ((($username ~ "^evhml80-[A-Za-z0-9_-]{1,48}\$") = false) or ([:typeof $deadline] != "num") or ($marker != ("flash-evhml:" . $username . ":" . $deadline)) or ([/ip/hotspot/user/get $userId profile] != "fw80-evento-final") or (([:tostr $mac] ~ "^([0-9A-F]{2}:){5}[0-9A-F]{2}\$") = false) or (([:tostr $ip] ~ "^10[.]88[.]80[.][2-9][0-9]\$") = false)) do={
            :set unsafe true;
        } else={
            :do { /ip/hotspot/user/disable $userId; } on-error={ :set unsafe true; };
            :foreach row in=[/ip/hotspot/active/find where server="hotspot-bancada" and user=$username and mac-address=$mac and address=$ip] do={
                :do { /ip/hotspot/active/remove $row; } on-error={ :set unsafe true; };
            };
            :local denyName ("fw80-hml-deny-" . [:pick $username 8 [:len $username]]);
            :if ([:len [/ip/firewall/address-list/find where list=$denyName]] = 0) do={
                /ip/firewall/address-list/add list=$denyName address=$ip comment="Corte de contingencia HML";
            };
        };
    } on-error={ :set unsafe true; };
};
:local enabledUsers [/ip/hotspot/user/find where server="hotspot-bancada" and name~"^evhml80-" and comment~"^flash-evhml:evhml80-" and disabled=no];
:local activeSessions [/ip/hotspot/active/find where server="hotspot-bancada" and user~"^evhml80-"];
:if (($unsafe = true) or ([:len $enabledUsers] != 0) or ([:len $activeSessions] != 0)) do={
    :error "Corte HML incompleto; agenda da guarda preservada. Confira contas e sessoes";
};
/system/scheduler/disable $guard;
:log warning "FlashWiFi HML: agendadores desativados e sessoes proprias encerradas";
`;
}

export function eventHmlArtifacts() {
  const artifacts = {};
  for (const [name, body] of [
    [executorName, buildEventExecutorHml()],
    [guardName, buildEventGuardHml()],
    [rollbackName, buildEventRollbackHml()]
  ]) {
    artifacts[`${name}.source.rsc`] = body;
    artifacts[`${name}.dry-run.rsc`] = `# Parse only. The body cannot run.\n:if (false) do={\n${body}};\n`;
  }
  artifacts['SHA256SUMS.txt'] = Object.entries(artifacts)
    .map(([name, body]) => `${createHash('sha256').update(body).digest('hex')}  ${name}\n`).join('');
  return artifacts;
}

if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  if (process.argv.length !== 3) throw Error('Uso: node routeros/eventos-hml.mjs <pasta-nova>');
  const artifacts = eventHmlArtifacts();
  mkdirSync(process.argv[2]);
  for (const [name, body] of Object.entries(artifacts)) {
    writeFileSync(join(process.argv[2], name), body, { flag: 'wx' });
  }
}
