@echo off
title KnowSpace — Subir actualizacion a GitHub
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-github.ps1"
echo.
pause
