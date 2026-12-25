$ErrorActionPreference='Stop'
Set-Location 'C:\Users\Alecrim\Claude\Flashwifi'
$utf=New-Object System.Text.UTF8Encoding($false)
function Replace-Once($file,$old,$new){
 $p=Join-Path (Get-Location) $file
 $s=[IO.File]::ReadAllText($p)
 if(($s.Split(@($old),[StringSplitOptions]::None).Count -ne 2)){throw "Unexpected anchor: $file"}
 Copy-Item $p ($p+'.before-starlink') -ErrorAction Stop
 [IO.File]::WriteAllText($p,$s.Replace($old,$new),$utf)
}
Replace-Once 'worker.js' 'const DEVICE_ID = "FLASH-WIFI";' ('import { costsAdmin } from "./starlink-costs.mjs";'+"`n"+'const DEVICE_ID = "FLASH-WIFI";')
$p=Join-Path (Get-Location) 'worker.js'
$s=[IO.File]::ReadAllText($p)
$anchor='  if (pathname === "/admin/api/manual-access")'
if(!$s.Contains($anchor)){throw 'missing route anchor'}
[IO.File]::WriteAllText($p,$s.Replace($anchor,('  if (pathname === "/admin/api/starlink-costs") return costsAdmin(request, env.DB, url, json);'+"`n"+$anchor)),$utf)
$p=Join-Path (Get-Location) 'dashboard-page.mjs'
Copy-Item $p ($p+'.before-starlink')
$s=[IO.File]::ReadAllText($p)
$s='import { costOverview, costPanel, costScript } from "./starlink-ui.mjs";'+"`n"+$s
$s=$s.Replace('<article class="panel"><div class="panel-head"><div><h2>Uso da conexão</h2>','${costOverview}<article class="panel"><div class="panel-head"><div><h2>Uso da conexão</h2>')
$s=$s.Replace('</article></div></section>'+"`n"+'</main></div>','</article></div>${costPanel}</section>'+"`n"+'</main></div>')
$s=$s.Replace('</script>'+"`n"+'</html>', '${costScript}'+"`n"+'</script>'+"`n"+'</html>')
if(!$s.Contains('${costOverview}') -or !$s.Contains('${costPanel}') -or !$s.Contains('${costScript}')){throw 'UI anchor missing'}
[IO.File]::WriteAllText($p,$s,$utf)
$p=Join-Path (Get-Location) 'worker.test.mjs'
Copy-Item $p ($p+'.before-starlink')
$s=[IO.File]::ReadAllText($p)
$s=$s.Replace('.replace(''"./manual-access.mjs"'', JSON.stringify(new URL(''./manual-access.mjs'', import.meta.url).href));','.replace(''"./manual-access.mjs"'', JSON.stringify(new URL(''./manual-access.mjs'', import.meta.url).href))'+ "`n"+'  .replace(''"./starlink-costs.mjs"'', JSON.stringify(new URL(''./starlink-costs.mjs'', import.meta.url).href));')
[IO.File]::WriteAllText($p,$s,$utf)
node --check starlink-costs.mjs
node --check starlink-ui.mjs
node --check dashboard-page.mjs
node --check worker.js
