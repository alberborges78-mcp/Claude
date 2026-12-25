$ErrorActionPreference='Stop'
$dir='C:\Users\Alecrim\Claude\Flashwifi\local-certs'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$cert=New-SelfSignedCertificate -Subject 'CN=localhost' -DnsName 'localhost','127.0.0.1' -CertStoreLocation 'Cert:\CurrentUser\My' -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(2) -FriendlyName 'FlashWiFi Local Development'
$rsa=[System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($cert)
$key=[Convert]::ToBase64String($rsa.ExportPkcs8PrivateKey())
$keyLines=($key -split '(.{64})' | Where-Object {$_}) -join [Environment]::NewLine
$cert64=[Convert]::ToBase64String($cert.RawData)
$certLines=($cert64 -split '(.{64})' | Where-Object {$_}) -join [Environment]::NewLine
[IO.File]::WriteAllText((Join-Path $dir 'localhost-key.pem'),('-----BEGIN PRIVATE KEY-----'+[Environment]::NewLine+$keyLines+[Environment]::NewLine+'-----END PRIVATE KEY-----'),[Text.Encoding]::ASCII)
[IO.File]::WriteAllText((Join-Path $dir 'localhost-cert.pem'),('-----BEGIN CERTIFICATE-----'+[Environment]::NewLine+$certLines+[Environment]::NewLine+'-----END CERTIFICATE-----'),[Text.Encoding]::ASCII)
$cer=Join-Path $dir 'localhost-root.cer'
[IO.File]::WriteAllBytes($cer,$cert.RawData)
Import-Certificate -FilePath $cer -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null
Write-Output ('Certificate thumbprint: '+$cert.Thumbprint)
Write-Output ('Trusted in CurrentUser Root. Files created in '+$dir)