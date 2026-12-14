@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 22 LTS or newer. & pause & exit /b 1)
call npm install
if errorlevel 1 goto failed
call npm run android:setup
if errorlevel 1 goto failed
call npm run android:open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Build setup failed. Review the error above.
pause
exit /b 1
