@echo off
rem Gaea V5 isolated DSH web launcher. ASCII only (ps1 BOM rule).
rem Never run bare "dsh" without DSH_HOME: it would attach to the official
rem desktop home at C:\Users\wubi\.dsh.
setlocal
set "GAEA_V5_ROOT=%~dp0"
set "DSH_HOME=%GAEA_V5_ROOT%home"
set "DSH_AGENTS_HOME=%GAEA_V5_ROOT%home\agents"
set "DSH_BASE=%GAEA_V5_ROOT%node_modules\@deepseek-ai"
set "DSH_NODE=%GAEA_V5_ROOT%runtime\node-v24.24.0-win-x64\node.exe"
set "PATH=%GAEA_V5_ROOT%runtime\node-v24.24.0-win-x64;%PATH%"
if not defined DSH_WEB_PORT set "DSH_WEB_PORT=3094"
"%DSH_NODE%" "%GAEA_V5_ROOT%node_modules\@deepseek-ai\dsh\lib\bin.js" web --host 127.0.0.1 --port %DSH_WEB_PORT% %*
