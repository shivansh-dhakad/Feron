@echo off
setlocal

call "%~dp0start-feron.bat" demo
if errorlevel 1 (
  echo Demo startup failed.
  pause
  exit /b 1
)

echo.
echo Demo accounts:
echo   admin@feron.test
echo   engineer@feron.test
echo   analyst@feron.test
echo   viewer@feron.test
echo Use the temporary password printed above for any role.
pause

endlocal
