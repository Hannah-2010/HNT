@echo off
title Ho so khoa hoc HCMUTE
cd /d "%~dp0"
echo Dang khoi dong website, vui long cho trong giay lat...
echo Khi thay chu "Ready", trinh duyet se tu mo. DE TAT: dong cua so nay.
start "" /min cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:3000"
call pnpm dev -p 3000
pause
