@echo off
setlocal

cd /d "%~dp0"

if not exist ".env" (
  echo Missing .env. Follow docs\setup.md to configure the project first.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Install Node.js 20.11 or newer, then try again.
  pause
  exit /b 1
)

if not exist "node_modules\.bin\tsx.cmd" (
  echo Node dependencies are missing. Run npm install from the project root.
  pause
  exit /b 1
)

if not exist "ml_service\.venv\Scripts\python.exe" (
  echo The ML service virtual environment is missing.
  echo Follow the Intelligence service setup in docs\setup.md, then try again.
  pause
  exit /b 1
)

node -e "const net=require('node:net');const server=net.createServer();server.once('error',()=>process.exit(1));server.listen(5173,'127.0.0.1',()=>server.close());"
if errorlevel 1 (
  echo Port 5173 is already in use. Stop the conflicting service and try again.
  pause
  exit /b 1
)

if /i "%~1"=="demo" call :seed_demo
if errorlevel 1 exit /b 1

start "MaintIQ Intelligence" /D "%~dp0ml_service" "%ComSpec%" /k ""%~dp0ml_service\.venv\Scripts\python.exe" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"
start "MaintIQ API" /D "%~dp0" "%ComSpec%" /k "npm run dev:api"
start "MaintIQ Frontend" /D "%~dp0" "%ComSpec%" /k "npm run dev:web"

echo Started MaintIQ services in separate command windows.
echo Frontend:    http://localhost:5173
echo Backend API: http://localhost:4000/api/v1/health/ready
echo Intelligence: http://localhost:8000/health/ready
echo Close the service windows to stop the project.
timeout /t 4 /nobreak >nul
start "" "http://localhost:5173"

endlocal
exit /b 0

:seed_demo
choice /C YN /N /M "This seeds or resets demo users in the database from .env. Only continue for an isolated development database. Continue? [Y/N] "
if errorlevel 2 (
  echo Demo seeding cancelled. No demo accounts were changed.
  exit /b 1
)

for /f "usebackq delims=" %%P in (`node -e "process.stdout.write('MaintIQ-' + require('node:crypto').randomBytes(16).toString('hex') + '9!')"`) do set "DEMO_SEED_PASSWORD=%%P"
if not defined DEMO_SEED_PASSWORD (
  echo Could not generate a temporary demo password.
  exit /b 1
)

call npm run db:seed:demo
if errorlevel 1 (
  echo Could not seed demo accounts. Check that the database is migrated and reachable.
  exit /b 1
)

echo.
echo Demo account login password for this run: %DEMO_SEED_PASSWORD%
echo The same password is set for all four local demo roles.
echo.
set "DEMO_SEED_PASSWORD="
exit /b 0
