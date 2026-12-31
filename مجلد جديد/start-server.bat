@echo off
rem تشغيل محلي بنقرة واحدة: جرّب Python أولاً، ثم افتح HTML مباشرة كحل احتياطي.
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if not errorlevel 1 (
  py -3 --version >nul 2>nul
  if not errorlevel 1 (
    set "PY_CMD=py -3"
    goto choose_port
  )
)
where python >nul 2>nul
if not errorlevel 1 (
  python --version >nul 2>nul
  if not errorlevel 1 (
    set "PY_CMD=python"
    goto choose_port
  )
)
echo Python 3 could not be started.
echo Opening the interface in browser-only mode. Changes will be kept in this browser.
start "Muallimi local interface" "%~dp0static\index.html"
exit /b 0
:choose_port
rem اختر منفذاً متاحاً داخل نطاق محلي صغير ثم انتظر /api/health قبل فتح المتصفح.
for /f %%P in ('powershell -NoProfile -Command "$p=8765; while($p -lt 8790){try{$l=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$p);$l.Start();$l.Stop();break}catch{$p++}}; if($p -lt 8790){$p}"') do set "APP_PORT=%%P"
if not defined APP_PORT (
  echo No available port between 8765 and 8789.
  pause
  exit /b 1
)
set "MOALEMI_PORT=%APP_PORT%"
start "Muallimi SQLite server" /min %PY_CMD% server.py
powershell -NoProfile -Command "$base='http://127.0.0.1:%APP_PORT%/';$health=$base+'api/health';$end=(Get-Date).AddSeconds(25);do{try{$r=Invoke-WebRequest -UseBasicParsing -Uri $health -TimeoutSec 1;if($r.StatusCode -eq 200){Start-Process $base;exit 0}}catch{};Start-Sleep -Milliseconds 350}while((Get-Date)-lt $end);exit 1"
if errorlevel 1 echo The local server did not become ready. Check the Python window and selected port.
endlocal
