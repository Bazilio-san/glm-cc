:; SCRIPT="$(readlink -f "$0" 2>/dev/null || echo "$0")"; exec bash "$(dirname "$SCRIPT")/glm.sh" "$@" # Windows batch follows
@echo off
rem -------------------------------------------------------------------------
rem glm — launch claude with GLM env vars. Runs as a pure cmd.exe script so
rem that no intermediate node process sits between the caller (PTY / terminal)
rem and claude.exe. Critical for parent-PTY scenarios where the ConPty session
rem must reach claude directly for Ink-based raw-keyboard input to work.
rem
rem First line is a bash/batch polyglot:
rem   bash : `:` = no-op, `;` separator, `exec` replaces shell with glm.sh
rem   cmd  : `:;` = malformed label, skipped silently
rem -------------------------------------------------------------------------

setlocal DisableDelayedExpansion
if "%~2"=="" (
  if "%~1"=="-V" goto version
  if "%~1"=="--version" goto version
)
set "GLM_ARGS=%*"

rem --- glm-specific flags are delegated to the node helper ----------------
set "GLM_PAD= %GLM_ARGS% "
echo.%GLM_PAD%| findstr /I /C:" --glm-config " /C:" --glm-show " /C:" --glm-doctor " /C:" --glm-version " /C:" --glm-help " /C:" -c " >nul
if not errorlevel 1 goto config

rem --- First-time setup if env file is missing ----------------------------
set "GLM_ENV_FILE=%USERPROFILE%\.glm-claude-code.env"
if exist "%GLM_ENV_FILE%" goto launch

:setup
node "%~dp0glm-config.js" --setup
if errorlevel 1 exit /b 1

rem --- Load env vars from KEY=VALUE file ----------------------------------
:launch
for /f "usebackq eol=# delims=" %%L in ("%GLM_ENV_FILE%") do (
  set "%%L"
)

rem --- Tail-call claude directly. `claude.exe` becomes a child of the
rem     outer (PTY-attached) cmd.exe process, not of any node intermediate.
claude %*
exit /b %errorlevel%

:config
node "%~dp0glm-config.js" %*
exit /b %errorlevel%

:version
node "%~dp0glm-config.js" --version
if errorlevel 1 exit /b %errorlevel%
claude --version
exit /b %errorlevel%
