# KnowSpace — Vigilante de Auto-Subida Automatica a GitHub
# Detecta cualquier cambio guardado en HTML/CSS/JS/manifest y hace commit + push solo!
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Instala Git primero desde https://git-scm.com/download/win" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path (Join-Path $root ".git")) -or -not (git remote get-url origin 2>$null)) {
  Write-Host "Primero ejecuta subir-actualizacion.bat una vez para conectar tu repo de GitHub." -ForegroundColor Yellow
  exit 1
}

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " KnowSpace Auto-Sync ACTIVO" -ForegroundColor Green
Write-Host " Cualquier cambio guardado se subira solo a GitHub Pages." -ForegroundColor Cyan
Write-Host " Deja esta ventana abierta o minimizada (Ctrl+C para salir)" -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Cyan

$lastPush = [DateTime]::MinValue

while ($true) {
  Start-Sleep -Seconds 5
  try {
    $changes = git status --porcelain
    if ($changes) {
      # Wait 3 seconds to let multi-file edits settle
      Start-Sleep -Seconds 3
      $stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
      Write-Host "[$stamp] Cambios detectados. Subiendo a GitHub..." -ForegroundColor Yellow
      git add -A | Out-Null
      git commit -m "Auto-sync KnowSpace ($stamp)" | Out-Null
      git push origin main
      Write-Host "[$stamp] Subido! Tu app se actualizara en ~30s." -ForegroundColor Green
    }
  } catch {
    Write-Host "Aviso en auto-sync: $_" -ForegroundColor Red
  }
}
