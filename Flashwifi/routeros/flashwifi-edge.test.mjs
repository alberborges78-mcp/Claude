import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEdgeHml } from './edge-eventos-hml.mjs';

const source = readFileSync(new URL('./flashwifi-edge.template.rsc', import.meta.url), 'utf8');

test('HML preserva o corpo Pago e executa Pago antes de Eventos com erros isolados', () => {
  const candidate = buildEdgeHml();
  const original = source.replaceAll('\r\n', '\n');
  const expected = original.slice(original.indexOf(':local hotspotPassword'))
    .replace(':global flashWifiEdgeLastLog;',':local selected ($queueData->"mode");\n:if ($selected != "paid") do={ :return $selected; };\n:global flashWifiEdgeLastLog;')
    .replace(/:local cloudReply .+;/, ':local cloudReply [$claimNext $cloudUrl $authHeader false];')
    .replace(/\/ip\/hotspot\/user\/add .+;/, '$provision $saleMac $saleMac $hotspotPassword $hotspotServer $userProfile $saleSeconds ($salePrefix . $saleEnd);')
    .replace(/:local ackResult .+;/, ':local ackResult [$sendAck $cloudUrl $authHeader $ackJson "/device/ack"];');
  const paid = candidate.split(':local paidCycle do={')[1].split('\n};\n:local guestCycle')[0];
  assert.equal(paid.slice(paid.indexOf(':local hotspotPassword')), expected);
  const calls = candidate.split('\n').filter(line => /^:do \{ .*\$\w+Cycle /.test(line));
  assert.equal(calls.length, 2);
  assert.match(calls[0], /^:do \{ :set nextMode \[\$paidCycle .* on-error=\{ :log warning /);
  assert.match(calls[1], /^:do \{ \$guestCycle .* on-error=\{ :log warning /);
});

test('template nativo não contém credenciais reais e mantém placeholders únicos', () => {
  assert.equal((source.match(/__FLASH_DEVICE_TOKEN__/g) || []).length, 1);
  assert.equal((source.match(/__FLASH_HOTSPOT_MAC_PASSWORD__/g) || []).length, 1);
  assert.doesNotMatch(source, /Authorization:Bearer\s+[A-Za-z0-9_-]{32,}/);
});

test('executor aponta para a API comercial e usa a fila autenticada', () => {
  assert.match(source, /https:\/\/flashwifi-api\.alberborges78\.workers\.dev/);
  assert.match(source, /\/device\/queue/);
  assert.match(source, /\/device\/ack/);
  assert.match(source, /Authorization:Bearer __FLASH_DEVICE_TOKEN__/);
});

test('executor valida pedido e limita duração antes de provisionar', () => {
  assert.match(source, /saleSeconds < 1/);
  assert.match(source, /saleSeconds > 86400/);
  assert.match(source, /saleMac ~/);
  assert.match(source, /saleOrder/);
  assert.match(source, /saleClaim/);
});

test('executor identifica propriedade e não reaproveita conta divergente', () => {
  assert.match(source, /Pedido FlashWiFi com cadastro divergente/);
  assert.match(source, /Conflito de cadastro FlashWiFi/);
  assert.match(source, /Pedido FlashWiFi desativado/);
});

test('executor tem rotina local de expiração e encerra sessões vencidas', () => {
  assert.match(source, /flashwifi:\[a-fA-F0-9-\]\{36\}:/);
  assert.match(source, /tagEnd <= \$epochNow/);
  assert.match(source, /\/ip\/hotspot\/active\/remove/);
  assert.match(source, /tagEnd \+ 900/);
});

test('executor confirma concessão com vencimento absoluto no ACK', () => {
  assert.match(source, /access_expires_at/);
  assert.match(source, /saleEnd/);
  assert.match(source, /ackData->"ok"/);
});

test('templates ativos do agente e telemetria preservam placeholders sem segredo', () => {
  for (const name of ['flashwifi-edge', 'flashwifi-manual', 'flashwifi-telemetry']) {
    const template = readFileSync(new URL('./' + name + '.template.rsc', import.meta.url), 'utf8');
    assert.equal((template.match(/__FLASH_DEVICE_TOKEN__/g) || []).length, 1, name);
    assert.doesNotMatch(template, new RegExp('Authorization: *Bearer +(?!__FLASH_DEVICE_TOKEN__)[A-Za-z0-9_-]{32,}'), name);
  }
  const manual = readFileSync(new URL('./flashwifi-manual.template.rsc', import.meta.url), 'utf8');
  assert.equal((manual.match(/__FLASH_HOTSPOT_MAC_PASSWORD__/g) || []).length, 1);
  const telemetry = readFileSync(new URL('./flashwifi-telemetry.template.rsc', import.meta.url), 'utf8');
  assert.ok(telemetry.includes('/device/telemetry'));
});

test('HML restringe host, chamadas e argumentos ao contrato de bancada',()=>{
  const s=buildEdgeHml()
  const urls=s.match(/https?:\/\/[^"]+/g)
  assert.ok(urls.length===1 && urls[0]==='https://flashwifi-api-homologacao.alberborges78.workers.dev')
  assert.match(s,/:local routerSerial \[\/system\/routerboard\/get serial-number\]/)
  assert.match(s,/:local routerHeader \(",X-Flash-Router-ID:rb750r2-" \. \$routerSerial\)/)
  assert.equal(s.split(' . $routerHeader);').length,3)
  const fetches=s.split('\n').filter(line=>line.includes('/tool/fetch'))
  assert.equal(fetches.length,8)
  assert.ok(fetches.every(line=>line.includes('check-certificate=yes') &&
    line.includes('http-max-redirect-count=0') && /url=\(\$cloud(?:Url)? \. /.test(line)))
  assert.ok(!/\/system\/scheduler|\/device\/events\/|__EVENT_/.test(s))
  const stack=[]
  for(const c of s.replace(/"(?:\\.|[^"\\])*"|#[^\n]*/g,'')){
    if('([{'.includes(c))stack.push(c)
    if(')]}'.includes(c))assert.equal(stack.pop(),'([{'[')]}'.indexOf(c)])
  }
  assert.equal(stack.length,0)
  const signatures={claimNext:[3,3],sendAck:[4,4],provision:[7,8],paidCycle:[5],
    guestCycle:[7],prepareSingle:[3]}
  for(const [name,counts] of Object.entries(signatures)){
    assert.equal(s.split(':local '+name+' do={').length,2)
    const calls=[...s.matchAll(new RegExp('(?:^|[\\[{])\\s*\\$'+name+' ([^;\\]\\n]+)(?=;|\\])','gm'))]

    const sizes=calls.map(m=>m[1].replace(/}$/, '').replace(/\([^()]+\)/g,'arg').trim().split(/\s+/).length)
    assert.ok(sizes.length>0 && sizes.every(size=>counts.includes(size)),name+' '+sizes)
  }
  assert.ok(s.includes('Identidade divergente') && s.indexOf('Identidade divergente')<s.indexOf(':foreach userId in=$owned'))
  assert.ok(s.includes('server="hotspot-bancada" and profile=$guestProfile and mac-address=$jobMac and address=$jobIp and comment=$marker'))
})

test('simulação de relógio virtual mede a prioridade e os ciclos comerciais perdidos',()=>{
  const src=buildEdgeHml()
  assert.ok(src.includes('script="flashwifi-edge"] > 1'))
  const idle=Number(src.match(/idle-timeout=(\d+)s/)[1])*1000
  const tick=5000, paid=100, lookup=100, binding=100, apply=50, ack=100
  // Ten gaps between actual starts. A scheduled tick during a running job is skipped.
  for(const [name,cost,expected] of [
    ['Pago',0,5000],['ocioso',lookup+binding,5000],
    ['grant',lookup+apply+ack,5000],['timeout',idle,10000],
    ['ACK perdido',lookup+apply+idle+ack,10000],
    ['dois ACKs perdidos',lookup+apply+2*idle,15000]
  ]){
    let free=0,missed=0
    const starts=[]
    for(let ms=0;starts.length<11;ms+=tick){
      if(ms<free){missed++;continue}
      starts.push(ms)
      free=ms+paid+cost
    }
    const gaps=starts.slice(1).map((t,i)=>t-starts[i])
    assert.ok(gaps.every(g=>g===expected))
    assert.equal(missed,10*(expected/tick-1))
    console.info('SIM',name,'ocupacao_ms',paid+cost,'intervalo_ms',Math.max(...gaps),'pulos',missed)
  }
})

import {trialSource,policy,cycle,simulate} from './latencia-eventos.sim.mjs'

test('ensaio de latência mantém transporte Pago, guarda, concessão e corte seletivo',()=>{
  const base=buildEdgeHml(), proposed=trialSource()
  const paid=s=>s.slice(s.indexOf(':local paidCycle'),s.indexOf(':local guestCycle'))
  assert.ok(paid(base)===paid(proposed))
  for(const block of ['cutJournal','applyGrant']) { const body=s=>s.slice(s.indexOf(':local '+block+' do={'),s.indexOf('\n};',s.indexOf(':local '+block+' do={'))); assert.equal(body(base),body(proposed)); }
  const lines=s=>s.split('\n').filter(l=>l.includes('idle-timeout=5s')&&!l.includes('?source=event'))
  assert.deepEqual(lines(proposed),lines(base))
  assert.equal((proposed.match(/duration=1s/g)||[]).length,6)
  assert.equal((proposed.match(/\/system\/script\/job\/print/g)||[]).length,3)
  assert.ok(!/\/system\/scheduler|:execute\b|\/system\/script\/run/.test(proposed))
  assert.ok(proposed.split('\n').filter(l=>l.includes('/tool/fetch')).every(l=>
    l.includes('check-certificate=yes')&&l.includes('http-max-redirect-count=0')))
  assert.equal(policy(proposed).maxObserved,1)
})

test('cinco minutos virtuais por cenário com timeout, perda de ACK e respostas lentas',()=>{
  const before=policy(buildEdgeHml()), after=policy(trialSource())
  const lost=Infinity
  for(const [name,work,oldMs,newMs] of [
    ['ocioso',{},300,300],
    ['grant',{acks:[100]},350,350],
    ['timeout',{queue:lost},5100,1100],
    ['ack1',{acks:[lost,100]},5350,1350],
    ['ack2',{acks:[lost,lost]},10250,2250],
    ['lento',{stream:true,queue:18000},18200,1100],
    ['vinculos',{observations:[900,900,900,900,900,900],queue:900,binding:900,prepare:900},8200,3700],
    ['pago-lento',{paid:4000,queue:lost},9000,5000],
    ['residual',{paid:4200,queue:lost},9200,5200]
  ]){
    const results=[before,after].map((p,i)=>{
      const ms=cycle(p,work).ms
      assert.equal(ms,[oldMs,newMs][i])
      const result=simulate(p,()=>work)
      const gap=Math.ceil(ms/5000)*5000
      assert.equal(result.maxGap,gap)
      assert.equal(result.polls,Math.ceil(300000/gap))
      return [ms,result.maxGap,result.polls,result.skipped]
    })
    console.info('LAT',name,JSON.stringify(results))
  }
  assert.equal(cycle(after,{acks:[lost,100]}).state,'confirmed')
  assert.equal(cycle(after,{acks:[lost,lost]}).state,'ack-uncertain')
  assert.equal(cycle(after,{observations:[200,200]}).sent,1)
  // Tradeoff: a legitimate 1.2 s response would become uncertain.
  assert.equal(cycle(before,{queue:1200}).state,'no-session-job')
  assert.equal(cycle(after,{queue:1200}).state,'queue-uncertain')
})

test('dez minutos de indisponibilidade e um minuto de recuperação sem executor paralelo',()=>{
  const outage=t=>t<600000?{queue:Infinity}:{acks:[100]}
  const a=simulate(policy(buildEdgeHml()),outage,660000)
  const b=simulate(policy(trialSource()),outage,660000)
  assert.deepEqual(a,{polls:72,skipped:60,maxGap:10000})
  assert.deepEqual(b,{polls:132,skipped:0,maxGap:5000})
})


test('edge exclusivo relê o modo em cada ciclo e impede fetch de Eventos durante Pago',()=>{
  const s=buildEdgeHml()
  const guest=s.slice(s.indexOf(':local guestCycle'))
  const gate=guest.indexOf(':if (($eventMode != "event") and ($eventMode != "drain-event")) do={ :return 0; };')
  assert.ok(s.includes(':local nextMode "none";'))
  assert.ok(s.indexOf(':if ($selected != "paid")')<s.indexOf(':local sale ($queueData'))
  assert.ok(guest.includes(':local eventMode $6;'))
  assert.ok(guest.includes(':local sendObservations ($eventMode = "event");'))
  assert.ok(guest.indexOf('$cutJournal $record')<gate && gate>0)
  assert.ok(gate<guest.indexOf(':local reply [$claimNext'))
  assert.ok(guest.indexOf(':if (($eventMode = "event") and ($totalRows > 0) and (($maintenance = false) or ($existingOnly = true)))')<guest.indexOf(':local payload [$requestRecovery'))
  assert.match(guest,/:local requestRecovery do=\{[\s\S]*\/device\/recover\?source=event/)
  assert.ok(guest.indexOf(':if (($eventMode != "event") or ($maintenance = true)) do={ :return 0; };')<guest.indexOf('binding=claim'))
})

test('diário precede criação, login e ACK; sessão existente não reinicia contadores',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  const candidate=buildEdgeHml()
  for(const s of [native,candidate]){
    const grant=s.slice(s.indexOf(':local applyGrant do={'),s.indexOf(':local prepareSingle do={'))
    const active=grant.slice(0,grant.indexOf(':if ([$present $job false]'))
    assert.match(active,/activeOwned/)
    assert.match(active,/\$journalPut \$job "applied"/)
    assert.doesNotMatch(active,/reset-counters|\/ip\/hotspot\/user\/add|active\/login/)
    assert.ok(grant.indexOf('$journalPut $prepared "prepared"')<grant.indexOf('$provision $guestUser'))
    assert.ok(grant.indexOf('reset-counters')<grant.indexOf('active/login'))
    assert.ok(grant.indexOf('active/login')<grant.lastIndexOf('$journalPut $job "applied"'))
    assert.match(grant,/limit-uptime=\(\(\$expiresAt - \$checkTime - 3\)/)
    assert.match(s,/ACK do evento incerto; conta e sessao preservadas/)
    const cut=s.slice(s.indexOf(':local cutJournal do={'),s.indexOf(':local sendEventAck do={'))
    assert.ok(cut.indexOf('$journalPut $j "revoking"')<cut.indexOf('/ip/hotspot/user/disable'))
    assert.ok(cut.indexOf('/ip/hotspot/user/remove')<cut.indexOf('$journalPut $j "revoked"'))
    assert.match(s,/Grant bloqueado por tombstone/)
    const persist=s.slice(s.indexOf(':local journalPut do={'),s.indexOf(':local ownedUser do={'))
    assert.doesNotMatch(persist,/password|timeout=/)
    assert.match(persist,/Diario nao confirmado/)
    assert.match(s,/Politica sensitive indisponivel/)
    assert.match(s,/\$present \$record false/)
    assert.match(s,/Recuperacao divergente/)
  }
})

test('ACK HML usa o cabeçalho recebido pela função em reaplicação, grant e revoke',()=>{
  const script=buildEdgeHml()
  const start=script.indexOf(':local sendEventAck do={')
  const ack=script.slice(start,script.indexOf(':local guestProfile',start))
  assert.match(ack,/:local headers \$4; :local sendAck \$5;/)
  assert.match(ack,/\[\$sendAck \$cloud \$headers \$ackData "\/device\/ack\?source=event"\]/)
  assert.doesNotMatch(ack,/\$authHeader/)
  const calls=script.match(/\$sendEventAck [^\]\n]+/g)
  assert.equal(calls.length,3)
  for(const call of calls)assert.match(call,/\$cloud \$authHeader \$sendAck$/)
})

test('recuperação inválida ou indisponível entrega o ciclo à fila sem promover o job',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  for(const script of [native,buildEdgeHml()]){
    const start=script.indexOf('# At most one recovery request')
    const queue=script.indexOf(':local reply [',start)
    const recovery=script.slice(start,queue)
    assert.match(recovery,/:while \(\(\$pos < \$totalRows\) and \(\$recoveryAttempted = false\)\)/)
    assert.match(recovery,/:do \{\s+:local record \[\$journalRead \$row\]/)
    assert.match(recovery,/\$validateJob \$candidate;[\s\S]*\$sameIdentity \$candidate \$record[\s\S]*:set job \$candidate;/)
    assert.match(recovery,/on-error=\{\s+:set job false;/)
    assert.match(recovery,/:if \(\[:typeof \$job\] != "array"\) do=\{\s*:local queueQuery/)
  }
})

test('origem DHCP e Hotspot deve ser inequívoca antes de autorizar o IP',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  for(const script of [native,buildEdgeHml()]){
    const presence=script.slice(script.indexOf(':local present do={'),script.indexOf(':local cutJournal do={'))
    assert.match(presence,/host\/find where server="hotspot-bancada" and address=\$jobIp\]/)
    assert.match(presence,/\[:len \$hosts\] != 1/)
    assert.match(presence,/mac-address=\$jobMac and authorized=\$authorized and bypassed=no/)
    assert.match(presence,/\[:pick \$hosts 0\] = \[:pick \$matching 0\]/)
  }
})

test('revoked requer que conta e sessão estejam ausentes após a remoção',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  for(const script of [native,buildEdgeHml()]){
    const cut=script.slice(script.indexOf(':local cutJournal do={'),script.indexOf(':local sendEventAck do={'))
    const afterRemoval=cut.slice(cut.indexOf('/ip/hotspot/user/remove'))
    assert.match(afterRemoval,/\$ownedUser \$j \$guestProfile/)
    assert.match(afterRemoval,/\$ownedActive \$j/)
  }
})

test('prazo do grant é conferido após reset dos contadores e novamente antes do login',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  for(const script of [native,buildEdgeHml()]){
    const grant=script.slice(script.indexOf(':local applyGrant do={'),script.indexOf(':local prepareSingle do={'))
    const afterCounters=grant.slice(grant.indexOf('/ip/hotspot/user/reset-counters'))
    assert.match(afterCounters,/:set checkTime .*\n\s*:if .*claim_until[\s\S]*limit-uptime/)
    assert.match(afterCounters,/limit-uptime=.*\n\s*:if .*\$present \$job false.*\n\s*:set checkTime .*\n\s*:if .*claim_until.*permitUntil[\s\S]*\/ip\/hotspot\/user\/enable .*\n\s*:do \{\s*:if .*permitUntil.*\n\s*\/ip\/hotspot\/active\/login/)
  }
})

test('guarda local de boot e expiração opera sem Worker e só usa contas do evento',()=>{
  const guard=readFileSync(new URL('./flashwifi-event-guard.rsc',import.meta.url),'utf8')
  assert.doesNotMatch(guard,/\/tool\/fetch|Authorization|hotspot-flash|\/system\/script\/run/)
  assert.match(guard,/\[:jobname\] != "flashwifi-event-guard"/)
  assert.match(guard,/:local boot \(\[:typeof \$flashWifiEventGuardTick\] != "num"\)/)
  assert.match(guard,/ntp\/client\/get status\] = "synchronized"/)
  assert.match(guard,/server="hotspot-bancada" and name~"\^event80-" and comment~"\^flash-event:event80-"/)
  assert.match(guard,/\$boot = false.*\$clockReady = true.*\$deadline > \(\$now \+ 3\)/)
  assert.match(guard,/\$phase != "confirmed"[\s\S]*\$until > \$now/)
  assert.match(guard,/\/ip\/hotspot\/user\/disable[\s\S]*\/ip\/hotspot\/active\/remove/)
})

test('edge mantém fila revogatória sob guarda inativa, corrupção ou capacidade esgotada',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  for(const script of [native,buildEdgeHml()]){
    assert.match(script,/\$journalHealthy = false.*\[\$guardReady\] = false/)
    assert.match(script,/count-only where list~"\^fw80-\(journal\|deny\)-"\] >= 512/)
    assert.match(script,/and comment!~.*revoked/)
    assert.match(script,/maintenance = true\) do=\{ :set queueQuery "[?&]maintenance=1"/)
    assert.match(script,/\$cutJournal \$job .* \$sameIdentity true;/)
    assert.match(script,/fw80-deny-[\s\S]*Quarentena do diario nao confirmada/)
    assert.doesNotMatch(script,/address-list\/remove[^\n]*fw80-(journal|deny)-/)
  }
})

test('boot incompleto mantém quarentena e guarda valida evento e claim',()=>{
  const guard=readFileSync(new URL('./flashwifi-event-guard.rsc',import.meta.url),'utf8')
  assert.match(guard,/\(\$boot = false\) or \(\$healthy = true\).*:set flashWifiEventGuardTick/)
  assert.match(guard,/\$rec->2.*\$rec->6/)
  assert.doesNotMatch(guard,/:tomac /)
})

test('permit ainda válido após enable e novo vínculo após a espera de rede',()=>{
  for(const script of [buildEdgeHml(),readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')]){
    const body=script.slice(script.indexOf(':local permitUntil'),script.indexOf('/ip/hotspot/active/login'))
    assert.match(body,/\$permitGrant .*\n\s*\$journalPut .*\n\s*:if .*\$present .*active\/find[\s\S]*reset-counters/)
    assert.match(body,/user\/enable[\s\S]*\$permitUntil <= .*:timestamp/)
  }
})

test('no teto, ACK e recuperação de conta existente mantêm fila de manutenção',()=>{
  const script=buildEdgeHml()
  assert.match(script,/\$maintenance = false\) or \(\$existingOnly = true\)/)
  assert.match(script,/\$existingOnly = false.*\[:len \$owned\] = 1.*\$present \$record false/)
  assert.match(script,/\$phase != "confirmed".*disabled.*\$present \$record true/)
  assert.match(script,/\$maintenance = true\) and \(\$recovering = false\)/)
  assert.match(script,/\$existingOnly = true\) and \(\[:len \$owned\] != 1\)/)
})

test('edge e standalone preservam o claim antes do permit e publicam pendência antes da disputa com a guarda',()=>{
  const native=readFileSync(new URL('../event-preview/nuvem/executor-bancada.rsc',import.meta.url),'utf8')
  const guard=readFileSync(new URL('./flashwifi-event-guard.rsc',import.meta.url),'utf8')
  assert.match(guard,/:set flashWifiEventGuardAccount \$userId;[\s\S]*\$flashWifiEventPending->\$username[\s\S]*:set flashWifiEventGuardAccount ""/)
  for(const script of [buildEdgeHml(),native]){
    const start=script.indexOf(':local applyGrant do={')
    const grant=script.slice(start,script.indexOf(':local requestRecovery do={',start))
    assert.match(grant,/\$journalPut \$prepared "prepared"[\s\S]*\$permitGrant \$job[\s\S]*\$journalPut \$job "prepared".*true/)
    assert.match(grant,/:set \(\$flashWifiEventPending->\$guestUser\)[\s\S]*\$flashWifiEventGuardAccount = \$userId[\s\S]*\/ip\/hotspot\/user\/enable/)
    assert.match(grant,/active\/login[\s\S]*\$journalPut \$job "applied".*true[\s\S]*on-error=\{\s*\/ip\/hotspot\/user\/disable/)
  }
})

test('relógio adiantado não impede o corte de identidade exata solicitado pelo D1',()=>{
  const script=buildEdgeHml()
  assert.match(script,/\(\(\$action = "grant"\) and \(\$claimUntil <= \$checkTime\)\)/)
  assert.match(script,/\$action = "revoke"[\s\S]*\$cutJournal \$job[\s\S]*\$sendEventAck \$job "removed"/)
})
