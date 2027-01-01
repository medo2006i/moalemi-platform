@echo off
rem Preview only: public hosting and student data remain on Cloudflare Pages and Supabase.
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to preview the site in Flex Preview.
  exit /b 1
)

rem Use Flex Preview's default port when available; otherwise choose a nearby free port.
for /f %%P in ('powershell -NoProfile -Command "$p=3000; while($p -lt 3025){try{$l=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$p);$l.Start();$l.Stop();break}catch{$p++}}; if($p -lt 3025){$p}"') do set "APP_PORT=%%P"
if not defined APP_PORT (
  echo No available preview port between 3000 and 3024.
  exit /b 1
)

set "MOALEMI_PORT=%APP_PORT%"
start "Muallimi local preview" /min node preview-server.js
powershell -NoProfile -Command "$base='http://127.0.0.1:%APP_PORT%/';$end=(Get-Date).AddSeconds(25);do{try{$r=Invoke-WebRequest -UseBasicParsing -Uri ($base+'_preview-health') -TimeoutSec 1;if($r.StatusCode -eq 200){Write-Output ('Preview URL: '+$base);Start-Process $base;exit 0}}catch{};Start-Sleep -Milliseconds 350}while((Get-Date)-lt $end);exit 1"
if errorlevel 1 echo The local preview did not become ready.
endlocal
