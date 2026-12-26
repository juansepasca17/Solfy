$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$files = @(git -C $root ls-files -- app/renderer/js app/lib engine/solfy_engine dsp android/app/src/main/java scripts)
$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add('# Mapa local')
$lines.Add('')
$lines.Add('Generado con scripts/mapa-local.ps1. Consultar símbolos concretos en el archivo indicado.')
$lines.Add('')
foreach ($file in $files) {
  if ($file -match '\.(js|py|rs|kt|ps1)$') {
    $symbols = @(Select-String -LiteralPath (Join-Path $root $file) -Pattern '^\s*(?:export\s+)?(?:async\s+)?(?:function|class|def|fn|fun|struct)\s+\w+' | Select-Object -First 5 | ForEach-Object { ($_.Line.Trim() -replace '\s*\{.*$','' -replace '\(.*$','') })
    $lines.Add("- $file" + $(if ($symbols.Count) { ' · ' + ($symbols -join ', ') } else { '' }))
  }
}
$lines | Set-Content -Encoding utf8 (Join-Path $root 'docs/MAPA.md')
