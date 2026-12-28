@echo off
cd /d "%~dp0"
node --disable-warning=ExperimentalWarning backend/server.mjs --open
if errorlevel 1 pause
