# Guarda o login da conta de conferência, criptografado para este usuário do Windows (DPAPI).
# Uso, no terminal da própria pessoa:  pwsh -File salvar-login.ps1 -Url https://app.exemplo.com
# -Ler é usado só pelo conferir.mjs. Nunca rode com -Ler num terminal ou sessão de agente: imprime a senha.
param(
  [Parameter(Mandatory)][uri]$Url,
  [switch]$Ler
)
$ErrorActionPreference = 'Stop'
$local = $Url.Host -in 'localhost', '127.0.0.1'
if ($Url.Scheme -ne 'https' -and -not $local) { throw 'Use um endereço https.' }
$dir = Join-Path $env:LOCALAPPDATA 'conferir-telas'
$file = Join-Path $dir ("{0}-{1}.xml" -f $Url.Host, $Url.Port)

if ($Ler) {
  if (-not [Console]::IsOutputRedirected) { throw 'A leitura é só para o conferir.mjs.' }
  if (-not (Test-Path -LiteralPath $file)) { exit 3 }
  $saved = Import-Clixml -LiteralPath $file
  [Console]::OutputEncoding = [Text.Encoding]::UTF8
  @{ user = $saved.UserName; password = $saved.GetNetworkCredential().Password } | ConvertTo-Json -Compress
  return
}

$user = Read-Host "Usuário ou e-mail da conta de conferência em $($Url.Host)"
$password = Read-Host 'Senha' -AsSecureString
if (-not $user -or $password.Length -eq 0) { throw 'Usuário e senha são obrigatórios. Nada foi salvo.' }
New-Item -ItemType Directory -Force $dir | Out-Null
[pscredential]::new($user, $password) | Export-Clixml -LiteralPath $file -Force
"Login salvo e criptografado para $($Url.Host)."
