@echo off
setlocal

call "%~dp0start-maintiq.bat" demo
if errorlevel 1 (
  echo Demo startup failed.
  pause
  exit /b 1
)

echo.
echo Demo accounts:
echo   admin@maintiq.test
echo   engineer@maintiq.test
echo   analyst@maintiq.test
echo   viewer@maintiq.test
echo Use the temporary password printed above for any role.
pause

endlocal
