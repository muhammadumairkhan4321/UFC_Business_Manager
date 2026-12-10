@echo off
title UMAIR FOREIGN CROCKERY (UFC) - Business Management Software
cd /d "%~dp0"
echo Starting UMAIR FOREIGN CROCKERY (UFC) Offline Server...
start "" http://127.0.0.1:4800
node server/src/index.js
pause
