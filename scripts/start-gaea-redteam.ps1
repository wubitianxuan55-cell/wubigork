# Gaea isolated red-team launcher. ASCII only (ps1 BOM rule).
# The mutable DSH packages and data live under <repo>\redteam. Nothing in this
# script points dsh-wubi at the main V5 host under <repo>\node_modules.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$island = Join-Path $root 'redteam'
$redteamHome = Join-Path $island 'home'
$base = Join-Path $island 'host\node_modules\@deepseek-ai'
$nodeDir = Join-Path $root 'runtime\node-v24.24.0-win-x64'
$node = Join-Path $nodeDir 'node.exe'

if (-not (Test-Path -LiteralPath $node -PathType Leaf)) {
  throw 'portable Node not found: ' + $node
}

# Reconcile the generated profile and installs before every start. Unchanged
# stamps make this a quick no-op.
& $node (Join-Path $root 'scripts\setup-gaea-redteam.mjs')
if ($LASTEXITCODE -ne 0) { throw 'red-team island provisioning failed' }

$markerFile = Join-Path $island 'island.json'
$marker = Get-Content -Raw $markerFile | ConvertFrom-Json
if ($marker.kind -ne 'gaea-redteam-island' -or ([IO.Path]::GetFullPath([string]$marker.root) -ne [IO.Path]::GetFullPath($island))) {
  throw 'red-team island identity check failed'
}
if (-not $marker.dshHome.StartsWith(([IO.Path]::GetFullPath($island) + '\'), [StringComparison]::OrdinalIgnoreCase) -or
    -not $marker.dshBase.StartsWith(([IO.Path]::GetFullPath($island) + '\'), [StringComparison]::OrdinalIgnoreCase)) {
  throw 'red-team paths escaped the island boundary'
}

$env:DSH_HOME = $redteamHome
$env:DSH_AGENTS_HOME = Join-Path $redteamHome 'agents'
$env:DSH_BASE = $base
$env:DSH_WUBI_ISOLATED_ROOT = $island
$env:DSH_WUBI_REQUIRE_ISLAND = '1'
$env:PATH = "$nodeDir;$env:PATH"
$port = if ($env:GAEA_REDTEAM_PORT) { $env:GAEA_REDTEAM_PORT } else { '3096' }
if ($port -eq '3094') { throw 'red-team instance must not reuse the main V5 port 3094' }
$env:DSH_WEB_PORT = $port
$bin = Join-Path $island 'host\node_modules\@deepseek-ai\dsh\lib\bin.js'

Write-Host "Gaea red-team isolated instance: http://127.0.0.1:$port"
Write-Host "  DSH_HOME = $redteamHome"
Write-Host "  DSH_BASE = $base"
Write-Host "  clean scope = $island only"
& $node $bin web --host 127.0.0.1 --port $port @args
