@echo off
title KnowSpace — Auto-Subida Automatica a GitHub
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0auto-sync-watch.ps1"
pause
