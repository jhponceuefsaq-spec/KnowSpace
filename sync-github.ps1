# KnowSpace — Subida rápida a GitHub (dispara GitHub Actions -> App actualizada!)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host ""
  Write-Host "ERROR: No se encontro Git instalado en este equipo." -ForegroundColor Red
  Write-Host "Instala Git gratis desde: https://git-scm.com/download/win" -ForegroundColor Yellow
  Write-Host "(O usa GitHub Desktop desde https://desktop.github.com sin usar comandos)." -ForegroundColor Cyan
  exit 1
}

if (-not (Test-Path (Join-Path $root ".git"))) {
  Write-Host "Configurando repositorio Git por primera vez..." -ForegroundColor Cyan
  git init -b main
  $name = git config user.name
  if (-not $name) {
    $uName = Read-Host "Escribe tu nombre para Git (ej. Tu Nombre)"
    if ($uName) { git config user.name $uName }
  }
  $email = git config user.email
  if (-not $email) {
    $uMail = Read-Host "Escribe el correo de tu cuenta de GitHub"
    if ($uMail) { git config user.email $uMail }
  }
}

$remote = git remote get-url origin 2>$null
if (-not $remote) {
  Write-Host ""
  Write-Host "Conecta tu repositorio de GitHub (solo se pide esta vez):" -ForegroundColor Cyan
  $repoUrl = Read-Host "Pega la URL de tu repo (ej. https://github.com/tu-usuario/knowspace.git)"
  if (-not $repoUrl) {
    Write-Host "Operacion cancelada." -ForegroundColor Yellow
    exit 1
  }
  git remote add origin $repoUrl.Trim()
}

$status = git status --porcelain
if (-not $status) {
  Write-Host "No hay cambios nuevos por subir. Todo ya esta actualizado en GitHub." -ForegroundColor Green
  exit 0
}

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm"
git add -A
git commit -m "Actualizacion automatica KnowSpace ($stamp)"
Write-Host "Subiendo cambios a GitHub..." -ForegroundColor Cyan
git push -u origin main

Write-Host ""
Write-Host "LISTO! GitHub Actions publicara tu app actualizada en ~30 segundos." -ForegroundColor Green
