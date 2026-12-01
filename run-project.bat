@echo off
setlocal
title ShareBite BD - Smart Surplus Food Rescue Platform
color 0A

set "PROJECT_DIR=%~dp0"
if not exist "%PROJECT_DIR%package.json" (
    if exist "%PROJECT_DIR%sharebite-bd-frontend\package.json" (
        set "PROJECT_DIR=%PROJECT_DIR%sharebite-bd-frontend\"
    ) else if exist "%USERPROFILE%\Desktop\sharebite-bd-frontend\package.json" (
        set "PROJECT_DIR=%USERPROFILE%\Desktop\sharebite-bd-frontend\"
    )
)

if not exist "%PROJECT_DIR%package.json" (
    echo [ERROR] Could not find the ShareBite BD project.
    goto fail
)
cd /d "%PROJECT_DIR%" || goto fail

node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] ShareBite BD requires Node.js 22 or newer.
    echo Download Node.js LTS from https://nodejs.org
    goto fail
)

echo [*] Checking installed dependencies...
node scripts/launcher-state.mjs dependencies check
if not errorlevel 1 goto dependencies_ready
echo [*] Installing locked dependencies. Reusing the npm cache where possible...
call npm ci --prefer-offline --no-audit --no-fund
if errorlevel 1 goto fail

:dependencies_ready
if /i "%~1"=="--prepare-demo" goto prepare_demo

node scripts/database-setup-state.mjs check
if errorlevel 1 goto setup
goto launch

:setup
echo [*] Setting up the local database...
call npm run db:setup
if errorlevel 1 goto fail
node scripts/database-setup-state.mjs mark
if errorlevel 1 goto fail

:launch
if /i not "%~1"=="--dev" goto demo
node scripts/start-and-open.mjs
if errorlevel 1 goto fail
exit /b 0

:demo
node scripts/setup-pdf-worker.mjs
if errorlevel 1 goto fail
node scripts/launcher-state.mjs build check
if not errorlevel 1 goto demo_cached
node scripts/launcher-state.mjs build prepare
if errorlevel 1 goto fail
echo [*] Building ShareBite BD for the presentation. Please wait...
call npm run build
if errorlevel 1 goto fail
node scripts/launcher-state.mjs build mark
if errorlevel 1 goto fail
goto demo_launch

:demo_cached
echo [*] Reusing the unchanged production build. No rebuild needed.

:demo_launch
node scripts/start-and-open.mjs --demo
if errorlevel 1 goto fail
exit /b 0

:prepare_demo
if /i "%~2"=="--reset" (
    call npm run demo:reset
) else (
    call npm run demo:prepare
)
if errorlevel 1 goto fail
echo [*] Demo data is ready. Double-click run-project.bat to start ShareBite BD.
pause
exit /b 0

:fail
echo [ERROR] ShareBite BD could not start. See the message above.
pause
exit /b 1
