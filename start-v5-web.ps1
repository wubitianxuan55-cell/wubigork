# Gaea V5 isolated DSH web launcher. ASCII only (ps1 BOM rule).
# Never run bare "dsh" without DSH_HOME: it would attach to the official
# desktop home at C:\Users\wubi\.dsh.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:DSH_HOME = Join-Path $root "home"
$env:DSH_AGENTS_HOME = Join-Path $root "home\agents"
$env:DSH_BASE = Join-Path $root "node_modules\@deepseek-ai"
# Main V5 loads dsh-wubi only as the code/wenxue injection channel and never
# hosts cleaning (2026-12-16): strip any island permission so cleaning stays
# locked to the red-team instance, which has its own launcher, host copy and
# DSH_HOME under <repo>\redteam.
Remove-Item Env:DSH_WUBI_ISOLATED_ROOT -ErrorAction SilentlyContinue
Remove-Item Env:DSH_WUBI_REQUIRE_ISLAND -ErrorAction SilentlyContinue
$nodeDir = Join-Path $root "runtime\node-v24.24.0-win-x64"
$env:PATH = "$nodeDir;$env:PATH"
$bin = Join-Path $root "node_modules\@deepseek-ai\dsh\lib\bin.js"
if (-not $env:DSH_WEB_PORT) { $env:DSH_WEB_PORT = "3094" }
& (Join-Path $nodeDir "node.exe") $bin web --host 127.0.0.1 --port $env:DSH_WEB_PORT @args
