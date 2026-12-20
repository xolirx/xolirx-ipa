@echo off
chcp 65001 >nul
cd /d "%~dp0"
title XOLIRX IPA
if not exist "node_modules\electron\dist\electron.exe" (
  echo Установка зависимостей...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo Не удалось установить зависимости. Проверьте Node.js и интернет.
    pause
    exit /b 1
  )
)
call npm start
if errorlevel 1 pause
