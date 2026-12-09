param(
  [string]$Payload = 'C:/AI/wubigrok/releases/gaea-fbbatch-20261209-faaf5676/payload',
  [string]$Install = 'C:/AI/gaea-app',
  [string]$BuildBin = 'C:/AI/wubigrok/build/bin'
)
$ErrorActionPreference = 'Stop'
$files = 'gaea.exe','onnxruntime.dll','sherpa-onnx-c-api.dll','sherpa-onnx-cxx-api.dll'
$fail = 0
foreach ($f in $files) {
  $h1 = (Get-FileHash -Algorithm SHA256 (Join-Path $Payload $f)).Hash
  $h2 = (Get-FileHash -Algorithm SHA256 (Join-Path $Install $f)).Hash
  $h3 = (Get-FileHash -Algorithm SHA256 (Join-Path $BuildBin $f)).Hash
  $ok = ($h1 -eq $h2) -and ($h2 -eq $h3)
  if (-not $ok) { $fail++ }
  '{0}  payload={1} install={2} buildbin={3}  {4}' -f $f, $h1.Substring(0,8), $h2.Substring(0,8), $h3.Substring(0,8), $(if ($ok) {'OK'} else {'MISMATCH'})
}
if ($fail -gt 0) { exit 1 } else { Write-Host 'three-way check: ALL OK' }
