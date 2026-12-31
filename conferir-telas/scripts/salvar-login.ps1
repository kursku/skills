# Guarda o login da conta de conferência, criptografado para este usuário do Windows (DPAPI).
# Uso, no terminal da própria pessoa:  pwsh -File salvar-login.ps1 -Url https://app.exemplo.com
# Só grava. Quem lê o arquivo é o conferir.mjs.
param(
  [Parameter(Mandatory)][uri]$Url
)
$ErrorActionPreference = 'Stop'
# Fora do Windows o Export-Clixml grava a senha sem criptografia.
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { throw 'Só funciona no Windows. Nada foi salvo.' }
if (-not $Url.IsAbsoluteUri -or [string]::IsNullOrEmpty($Url.IdnHost)) { throw 'Use um endereço absoluto com host.' }
if ($Url.UserInfo) { throw 'O endereço não pode levar usuário e senha.' }
$local = $Url.IdnHost -in 'localhost', '127.0.0.1', '::1'
if ($Url.Scheme -ne 'https' -and -not ($Url.Scheme -eq 'http' -and $local)) { throw 'Use um endereço https (http só neste computador).' }
$dir = Join-Path $env:LOCALAPPDATA 'conferir-telas'
$file = Join-Path $dir ("{0}-{1}.xml" -f ($Url.IdnHost -replace '[^\p{L}\p{N}.-]', '_'), $Url.Port)

$user = Read-Host "Usuário ou e-mail da conta de conferência em $($Url.Host)"
$password = Read-Host 'Senha' -AsSecureString
if (-not $user -or $password.Length -eq 0) { throw 'Usuário e senha são obrigatórios. Nada foi salvo.' }
New-Item -ItemType Directory -Force $dir | Out-Null
[pscredential]::new($user, $password) | Export-Clixml -LiteralPath $file -Force
"Login salvo e criptografado para $($Url.Host)."
