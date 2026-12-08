# Publica este projeto em produção: confere o git, envia ao GitHub e roda no servidor
# "git pull --ff-only && bash scripts/deploy.sh". Rode na pasta do projeto:
#   powershell -ExecutionPolicy Bypass -File deploy\publicar.ps1
#   powershell -ExecutionPolicy Bypass -File deploy\publicar.ps1 -Ensaio   (só confere)
# O servidor e a chave SSH vêm de %USERPROFILE%\.publicar-servidor, fora do git:
#   servidor=usuario@endereco
#   chave=C:\caminho\da\chave
param(
  [string]$Servidor,
  [string]$Chave,
  # Mostra o que seria feito, sem enviar nem publicar.
  [switch]$Ensaio
)
$ErrorActionPreference = "Stop"

# ---- deste projeto ----
$Nome = "o router"
$Ramo = "gabriel-router"
$Pasta = "~/gabriel-router"
# -----------------------

$root = Split-Path -Parent $PSScriptRoot

function Stop-Publish([string]$message) {
  Write-Host "`n$message" -ForegroundColor Red
  Write-Host "Nada foi publicado." -ForegroundColor Red
  exit 1
}

$config = Join-Path $env:USERPROFILE ".publicar-servidor"
if (Test-Path $config) {
  foreach ($line in Get-Content $config) {
    if ($line -match '^\s*servidor\s*=\s*(\S+)\s*$' -and -not $Servidor) { $Servidor = $Matches[1] }
    if ($line -match '^\s*chave\s*=\s*(.+?)\s*$' -and -not $Chave) { $Chave = $Matches[1] }
  }
}
if (-not $Servidor -or -not $Chave) { Stop-Publish "Falta o servidor ou a chave. Preencha $config ou passe -Servidor e -Chave." }
if (-not (Test-Path $Chave)) { Stop-Publish "Chave SSH não encontrada: $Chave" }

Write-Host "Publicando $Nome em $Servidor." -ForegroundColor Yellow

# O que vai ao ar é o que está commitado: mudança solta ficaria de fora sem ninguém notar.
$current = git -C $root rev-parse --abbrev-ref HEAD
if ($current -ne $Ramo) { Stop-Publish "Você está no ramo '$current'. A publicação sai do ramo '$Ramo'." }
$pending = git -C $root status --porcelain --untracked-files=no
if ($pending) {
  $pending | ForEach-Object { Write-Host "  $_" }
  Stop-Publish "Há mudanças sem commit. Commite (ou desfaça) antes de publicar."
}
$untracked = git -C $root ls-files --others --exclude-standard
if ($untracked) {
  Write-Host "`nAtenção, arquivos fora do git (não vão ao ar):" -ForegroundColor Yellow
  $untracked | Select-Object -First 10 | ForEach-Object { Write-Host "  $_" }
}

if ($Ensaio) {
  Write-Host "`nEnsaio: enviaria o ramo $Ramo e rodaria o deploy em $Pasta. Nada foi feito."
  exit 0
}

Write-Host "`n== Enviando ao GitHub" -ForegroundColor Cyan
git -C $root push origin $Ramo
if ($LASTEXITCODE -ne 0) { Stop-Publish "O envio ao GitHub falhou (se o remoto andou, faça git pull primeiro)." }

Write-Host "`n== Publicando no servidor" -ForegroundColor Cyan
$remote = "cd $Pasta && git pull --ff-only && bash scripts/deploy.sh"
ssh -i $Chave -o BatchMode=yes -o ServerAliveInterval=30 $Servidor $remote
if ($LASTEXITCODE -ne 0) {
  Write-Host "`nO deploy no servidor falhou. Leia as linhas acima." -ForegroundColor Red
  exit 1
}
Write-Host "`nPublicação concluída: $(git -C $root log --oneline -1)" -ForegroundColor Green
