import {readFileSync} from 'node:fs'

// Local compiler only. No credentials, network, scheduler or import operations.
const source = file => readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r\n','\n')
function once(text,anchor,replacement) {
  if (text.split(anchor).length!==2) throw Error('Revisar contrato dos templates RouterOS')
  return text.replace(anchor,()=>replacement)
}
function section(text,start,end) {
  const i=text.indexOf(start), j=end?text.indexOf(end,i+1):text.length
  if(i<0||j<=i)throw Error('Bloco RouterOS ausente')
  return text.slice(i,j)
}

export function buildEdgeHml(){
  const edge=source('./flashwifi-edge.template.rsc')
  const old=source('../event-preview/nuvem/executor-bancada.rsc')
  let header=once(section(edge,'# FlashWiFi',':local hotspotPassword'),
    'flashwifi-api.alberborges78.workers.dev','flashwifi-api-homologacao.alberborges78.workers.dev')
  header=once(header,':local authHeader "Authorization:Bearer __FLASH_DEVICE_TOKEN__,User-Agent:FlashWiFi-Agent/1.0";',[
    ':local routerSerial [/system/routerboard/get serial-number];',
    ':if (($routerSerial ~ "^[a-zA-Z0-9]{6,32}\\$") = false) do={ :error "Serial RouterBOARD invalido" };',
    ':local routerHeader (",X-Flash-Router-ID:rb750r2-" . $routerSerial);',
    ':local authHeader ("Authorization:Bearer __FLASH_DEVICE_TOKEN__,User-Agent:FlashWiFi-Agent/1.0" . $routerHeader);',
    ':local recoveryHeader ("Authorization: Bearer __FLASH_EVENT_RECOVERY_TOKEN__,Content-Type: application/json" . $routerHeader);'
  ].join('\n'))
  let paid=section(edge,':local hotspotPassword')
  // Parameterize the existing paid provisioning instruction. Only guests pin an IP.
  const add=section(paid,'/ip/hotspot/user/add',';\n')
  const provision=once(add,'name=$saleMac','name=$account')
    .replace('comment=($salePrefix . $saleEnd)','comment=$tag')
  if(provision.includes('$salePrefix'))throw Error('Contrato de marca comercial mudou')
  paid=once(paid,add,'$provision $saleMac $saleMac $hotspotPassword $hotspotServer $userProfile $saleSeconds ($salePrefix . $saleEnd)')
  const paidQueue=section(paid,':local cloudReply ',':local queueData ')
  const queueFetch=section(paidQueue,'[/tool/fetch', ';')
  paid=once(paid,paidQueue,':local cloudReply [$claimNext $cloudUrl $authHeader false];\n')
  const eventFetch=once(queueFetch,'"/device/queue"','"/device/queue?source=event" . $queueOption')
    .replace('http-header-field=$authHeader','http-method=post http-data="{}" http-header-field=($authHeader . ",Content-Type:application/json")')
  if(!eventFetch.includes('http-method=post'))throw Error('Contrato de consulta mudou')
  const paidAck=section(paid,':local ackResult ',':local ackData ')
  const ackFetch=once(paidAck,'"/device/ack"','$ackPath')
  const helper=[
    ':local claimNext do={',
    '  :local cloudUrl $1; :local authHeader $2;',
    '  :if ($3 != false) do={ :local queueOption $3; :return '+eventFetch+'; };',
    '  :return '+queueFetch+';',
    '};',
    ':local sendAck do={',
    '  :local cloudUrl $1; :local authHeader $2; :local ackJson $3; :local ackPath $4;',
    ackFetch.trim(),
    '  :return $ackResult;',
    '};',
    ':local provision do={',
    '  :local account $1; :local saleMac $2; :local hotspotPassword $3; :local hotspotServer $4;',
    '  :local userProfile $5; :local saleSeconds $6; :local tag $7;',
    '  :if ($hotspotServer = "hotspot-bancada") do={',
    '    '+provision+' address=$8 disabled=yes;',
    '  } else={',
    '    '+provision+';',
    '  };',
    '};'
  ].join('\n')
  paid=once(paid,paidAck,':local ackResult [$sendAck $cloudUrl $authHeader $ackJson "/device/ack"];\n')
  // Preserve binding, DHCP proof, guest login, expiry and selective cut. No old transport.
  let guest=section(old,':local hotspotName',':local singleFlow')+
    ':local singleFlow true;\n'+section(old,':local now',':local headers ("Authorization: Bearer "')+
    ':local headers ($authHeader . ",Content-Type:application/json");\n'+
    ':local authorityHeaders $7;\n'+
    section(old,':local requestRecovery do={')
  for(const [operation,route] of Object.entries({
    claim:'queue',ack:'ack',recover:'recover',permit:'permit','single/claim':'queue?binding=claim',
    'single/prepared':'ack?binding=prepared','single/observed':'ack?binding=observed'
  })){
    const [path,query]=route.split('?')
    guest=once(guest,'"/device/events/'+operation+'"','"/device/'+path+'?source=event'+(query?'&'+query:'')+'"')
  }
  const oldQueue=section(guest,':local reply [/tool/fetch',':local payload ')
  guest=once(guest,oldQueue,':local reply [$claimNext $cloud $authHeader $queueQuery];\n')
  guest=once(guest,'"?replay=1"','"&replay=1"')
  guest=once(guest,'"?maintenance=1"','"&maintenance=1"')
  // Keep the existing shared ACK transport for Events; native standalone uses its own fetch.
  const ackFetchLine=section(guest,':local resultAck [/tool/fetch',';\n')
  guest=once(guest,ackFetchLine,':local resultAck [$sendAck $cloud $headers $ackData "/device/ack?source=event"]')
  // Pass the shared transport into the native ACK function, not ambient globals.
  guest=once(guest,':local headers $4;',':local headers $4; :local sendAck $5;')
  guest=guest.replaceAll(/(\$sendEventAck [^\]\n]+) \$cloud \$headers\]/g,'$1 $$cloud $$authHeader $$sendAck]')
  // Replace standalone provisioning with the shared original Paid helper.
  guest=once(guest,section(guest,':local provision do={',':local permitGrant do={'),'')
  // The authenticated GET is also the mode probe. Never cache a previous mode.
  paid=once(paid,':global flashWifiEdgeLastLog;',[
    ':local selected ($queueData->"mode");',
    ':if ($selected != "paid") do={ :return $selected; };',
    ':global flashWifiEdgeLastLog;'
  ].join('\n'))
  guest=once(guest,':local eventMode "event";',':local eventMode $6;')
  guest=once(guest,':local sendObservations true;',':local sendObservations ($eventMode = "event");')
  guest=once(guest,':local job;',':if (($eventMode != "event") and ($eventMode != "drain-event")) do={ :return 0; };\n:local job;')
  // Local expiry runs even if the mode lookup fails. No guest fetch in paid mode. A return in the paid block must not skip guests.
  const result=[header,helper,
    ':local paidCycle do={ :local cloudUrl $1; :local authHeader $2; :local provision $3; :local sendAck $4; :local claimNext $5;',
    paid,'};',
    ':local guestCycle do={ :local cloud $1; :local authHeader $2; :local provision $3; :local sendAck $4; :local claimNext $5;',
    ':if (([:jobname] != "flashwifi-edge") or ([/system/script/job/print count-only where script="flashwifi-eventos"] > 0)) do={ :return 0; };',
    guest,'};',
    ':local nextMode "none";',
    ':do { :set nextMode [$paidCycle $cloudUrl $authHeader $provision $sendAck $claimNext]; } on-error={ :log warning "FlashWiFi edge pago indisponivel"; };',
    ':do { $guestCycle $cloudUrl $authHeader $provision $sendAck $claimNext $nextMode $recoveryHeader; } on-error={ :log warning "FlashWiFi edge evento indisponivel"; };'
  ].join('\n')
  if(/__EVENT_|\/device\/events\/|flashwifi-api\.alber|\$deviceKey/.test(result)||
    result.split('__FLASH_DEVICE_TOKEN__').length!==2)throw Error('Transporte legado ou host inesperado')
  return result
}
