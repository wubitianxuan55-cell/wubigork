# Gaea V5 isolated DSH web launcher. ASCII only (ps1 BOM rule).
# Never run bare "dsh" without DSH_HOME: it would attach to the official
# desktop home at C:\Users\wubi\.dsh.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:DSH_HOME = Join-Path $root "home"
$env:DSH_AGENTS_HOME = Join-Path $root "home\agents"
$env:DSH_BASE = Join-Path $root "node_modules\@deepseek-ai"
# dsh-wubi hard isolation: the cleaning plugin must never touch anything outside
# this tree (personal .dsh / official desktop / the V4 stack stay out of reach).
$env:DSH_WUBI_ISOLATED_ROOT = $root
$nodeDir = Join-Path $root "runtime\node-v24.24.0-win-x64"
$env:PATH = "$nodeDir;$env:PATH"
$bin = Join-Path $root "node_modules\@deepseek-ai\dsh\lib\bin.js"
if (-not $env:DSH_WEB_PORT) { $env:DSH_WEB_PORT = "3094" }
& (Join-Path $nodeDir "node.exe") $bin web --host 127.0.0.1 --port $env:DSH_WEB_PORT @args
