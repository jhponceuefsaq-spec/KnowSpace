@echo off
title KnowSpace — Servidor Local + Audio TTS
echo Iniciando KnowSpace en http://localhost:8765/ ...
start "" "http://localhost:8765/"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1"
pause
