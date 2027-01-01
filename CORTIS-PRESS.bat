@echo off
title CORTIS-PRESS App Launcher
cd /d "%~dp0"
where pythonw >nul 2>nul
if %errorlevel%==0 (
  start "" pythonw "%~dp0launch_app.py"
) else (
  python "%~dp0launch_app.py"
)
