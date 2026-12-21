@echo off
echo Installing BinerCraft frontend dependencies...
cd /d %~dp0binercraft-frontend
call npm install
if errorlevel 1 exit /b 1
echo.
echo Frontend dependencies installed.
echo Run: npm run dev
echo The production API is PHP in ..\bapi and runs on the hosting account.
pause
