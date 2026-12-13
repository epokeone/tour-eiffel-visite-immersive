@echo off
cd /d "%~dp0"
set "DEMO_URL=http://127.0.0.1:8000/"

curl.exe -fsS --max-time 2 -o NUL "%DEMO_URL%" >NUL 2>NUL
if errorlevel 1 (
  where node >NUL 2>NUL
  if errorlevel 1 (
    echo Node.js est introuvable. Impossible de lancer le serveur local.
    pause
    exit /b 1
  )
  start "Tour Eiffel - serveur local" /min node "%~dp0serve-eiffel-demo.js"
  timeout /t 2 /nobreak >NUL
)

if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
  start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" "%DEMO_URL%"
) else (
  start "" "%DEMO_URL%"
)
