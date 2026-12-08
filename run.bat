@echo off
title STRANGE Launcher

echo =====================================
echo       S.T.R.A.N.G.E Launcher
echo =====================================
echo.

:: Terminal 1 - Ollama model list
start "Ollama Models" cmd /k "ollama list"

:: Terminal 2 - Backend server (untouched core runtime on port 3000)
start "STRANGE Backend" cmd /k "cd /d "%~dp0backend" && node --watch src/server.js"

:: Terminal 3 - Frontend server (Holographic HUD + Fast TTS on port 3001)
start "STRANGE Frontend" cmd /k "cd /d "%~dp0frontend" && node server.js"

:: Launch standalone S.T.R.A.N.G.E desktop frontend window once server is ready
node "%~dp0frontend\launch-window.mjs"

echo.
echo S.T.R.A.N.G.E. Backend and Frontend Window launched.
exit
