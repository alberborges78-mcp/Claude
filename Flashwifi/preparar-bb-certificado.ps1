$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$root = $PSScriptRoot
$pfx = Join-Path $root 'certificados\paula pj 2026 2027 1009757742.pfx'
$chain = Join-Path $root 'certificados\bb-cadeia-publica.pem'
$openssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
if (!(Test-Path $pfx) -or !(Test-Path $chain)) { throw 'Arquivo de certificado ausente.' }
$form = New-Object System.Windows.Forms.Form
$form.Text = 'FlashWiFi - Certificado BB'
$form.Width = 460; $form.Height = 180; $form.StartPosition = 'CenterScreen'; $form.TopMost = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = 'Digite a senha do certificado A1 para configurar o FlashWiFi:'
$label.SetBounds(15,15,420,30)
$inputBox = New-Object System.Windows.Forms.TextBox
$inputBox.UseSystemPasswordChar = $true; $inputBox.SetBounds(15,50,410,25)
$ok = New-Object System.Windows.Forms.Button
$ok.Text = 'Continuar'; $ok.SetBounds(310,85,115,30); $ok.DialogResult = 'OK'
$form.Controls.AddRange(@($label,$inputBox,$ok)); $form.AcceptButton = $ok
if ($form.ShowDialog() -ne 'OK') { $form.Dispose(); throw 'Operacao cancelada.' }
$password = $inputBox.Text; $inputBox.Clear(); $form.Dispose()
$work = Join-Path $env:LOCALAPPDATA ('Flashwifi-BB-' + [guid]::NewGuid().ToString('N'))
try {
  New-Item -ItemType Directory -Path $work | Out-Null
  $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  & icacls.exe $work /inheritance:r /grant:r "${identity}:(OI)(CI)F" '*S-1-5-18:(OI)(CI)F' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Falha protegendo pasta temporaria.' }
  $key = Join-Path $work 'private.pem'
  $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  try {
    $validation = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new($pfx, $password, ([System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet -bor [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::Exportable))
    if (!$validation.HasPrivateKey) { throw 'Sem chave privada.' }
    $transferPassword = [guid]::NewGuid().ToString('N')
    $transferPfx = Join-Path $work 'transfer.pfx'
    [IO.File]::WriteAllBytes($transferPfx, $validation.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $transferPassword))
    $validation.Dispose()
  } catch { throw 'A senha informada nao abriu este PFX no Windows. Tente novamente com a mesma senha validada antes.' }
  $info = New-Object System.Diagnostics.ProcessStartInfo
  $info.FileName = $openssl
  $info.Arguments = 'pkcs12 -in "' + $transferPfx + '" -nocerts -nodes -out "' + $key + '" -passin env:FLASHWIFI_CERT_TRANSFER_PASSWORD'
  $info.EnvironmentVariables['FLASHWIFI_CERT_TRANSFER_PASSWORD'] = $transferPassword
  $info.UseShellExecute = $false
  $info.CreateNoWindow = $true
  $info.RedirectStandardInput = $true
  $info.RedirectStandardOutput = $true
  $info.RedirectStandardError = $true
  $process = [System.Diagnostics.Process]::Start($info)

  $process.StandardInput.Close()
  $outputTask = $process.StandardOutput.ReadToEndAsync()
  $errorTask = $process.StandardError.ReadToEndAsync()
  $process.WaitForExit()
  $outputTask.GetAwaiter().GetResult() | Out-Null
  $conversionError = $errorTask.GetAwaiter().GetResult()
  if ($process.ExitCode -ne 0) { throw ('Falha de conversao: ' + $conversionError) }
  $process.Dispose()
  $password = $null; $transferPassword = $null
  Set-Location $root
  $env:CLOUDFLARE_ACCOUNT_ID = '25d568322ce00fab6da4e52ba223f66f'
  & npx.cmd --yes wrangler mtls-certificate upload --cert $chain --key $key --name flashwifi-bb-2026 --config wrangler.bb.preview.toml
  if ($LASTEXITCODE -ne 0) { throw 'Upload nao concluido. Nenhum Worker foi publicado.' }
  Write-Output 'Certificado enviado. Nenhum Worker foi publicado.'
} finally {
  $password = $null; $transferPassword = $null
  if (Test-Path $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
