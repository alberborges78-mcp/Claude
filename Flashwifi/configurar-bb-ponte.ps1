$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object System.Windows.Forms.Form
$form.Text = 'FlashWiFi - Ponte BB Homologacao'
$form.Width = 500; $form.Height = 190; $form.StartPosition = 'CenterScreen'; $form.TopMost = $true
$label = New-Object System.Windows.Forms.Label
$label.Text = 'Senha A1 para configurar a ponte BB do FlashWiFi na Vercel:'
$label.SetBounds(15,15,455,35)
$box = New-Object System.Windows.Forms.TextBox
$box.UseSystemPasswordChar = $true; $box.SetBounds(15,55,450,25)
$ok = New-Object System.Windows.Forms.Button
$ok.Text = 'Configurar'; $ok.SetBounds(330,90,135,30); $ok.DialogResult = 'OK'
$form.Controls.AddRange(@($label,$box,$ok)); $form.AcceptButton = $ok
if ($form.ShowDialog() -ne 'OK') { $form.Dispose(); throw 'Cancelado.' }
$password = $box.Text; $box.Clear(); $form.Dispose()
$certificate = $null
try {
  $flags = [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::EphemeralKeySet -bor [Security.Cryptography.X509Certificates.X509KeyStorageFlags]::Exportable
  $certificate = [Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $PSScriptRoot 'certificados\paula pj 2026 2027 1009757742.pfx'), $password, $flags)
  if (!$certificate.HasPrivateKey) { throw 'Certificado sem chave privada.' }
  $chain = [Security.Cryptography.X509Certificates.X509Chain]::new()
  if (!$chain.Build($certificate)) { throw 'Cadeia do certificado nao validada.' }
  $collection = [Security.Cryptography.X509Certificates.X509Certificate2Collection]::new()
  $collection.Add($certificate) | Out-Null
  foreach ($element in ($chain.ChainElements | Select-Object -Skip 1)) { $collection.Add($element.Certificate) | Out-Null }
  $bundle = @{ password = $password; pfx = [Convert]::ToBase64String($collection.Export([Security.Cryptography.X509Certificates.X509ContentType]::Pfx, $password)) } | ConvertTo-Json -Compress
  $info = New-Object Diagnostics.ProcessStartInfo
  $info.FileName = 'C:\Python314\python.exe'
  $info.Arguments = '-u "' + (Join-Path $PSScriptRoot 'configurar-bb-ponte.py') + '"'
  $info.WorkingDirectory = $PSScriptRoot
  $info.UseShellExecute = $false
  $info.RedirectStandardInput = $true
  $process = [Diagnostics.Process]::Start($info)
  $bytes = [Text.UTF8Encoding]::new($false).GetBytes($bundle)
  $process.StandardInput.BaseStream.Write($bytes,0,$bytes.Length)
  $process.StandardInput.BaseStream.Close()
  [Array]::Clear($bytes,0,$bytes.Length)
  $password = $null; $bundle = $null
  $process.WaitForExit()
  if ($process.ExitCode -ne 0) { throw 'Configuracao nao concluida. Consulte o resultado acima.' }
  $process.Dispose()
} finally {
  $password = $null; $bundle = $null
  if ($certificate) { $certificate.Dispose() }
}
