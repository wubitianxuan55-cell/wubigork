param([string]$Dir)
$ErrorActionPreference = 'Stop'
Get-ChildItem -Path $Dir -File | ForEach-Object {
  $h = (Get-FileHash -Algorithm SHA256 $_.FullName).Hash
  '{0}  {1}  {2}' -f $h.Substring(0,16), $_.Length, $_.Name
}
