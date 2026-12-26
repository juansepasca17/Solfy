$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$files = @(git -C $root ls-files -- app/renderer/js app/lib engine/solfy_engine dsp android/app/src/main/java scripts)
$lines = [System.Collections.Generic.List[string]]::new()
$lines.Add('# Mapa local')
$lines.Add('')
$lines.Add('Generado con scripts/mapa-local.ps1. Consultar símbolos concretos en el archivo indicado.')
$lines.Add('')
$files = @($files + 'scripts/foco.ps1' | Sort-Object -Unique -CaseSensitive)
$lines.Add('## Atajos desde la raíz con ./scripts/foco.ps1')
$lines.Add('- inicio letra · relevo, estado y rama de docs/CONTEXTO-REDUCIDO.md. mapa letra.js · localizar módulo.')
$lines.Add('- zona app/renderer/js/letra.js alinearLetra -Cantidad 12 · primer rango. buscar · coincidencias.')
$lines.Add('- bloque app/renderer/js/letra.js -Desde 81 -Cantidad 12 · rango numerado.')
$lines.Add('- test app/test/reloj.test.mjs · prueba puntual. test · suite de app. check · sintaxis.')
$lines.Add('- Regenerar con ./scripts/mapa-local.ps1 al cambiar módulos. El mapa enumera hasta cinco símbolos por archivo.')
$lines.Add('')
foreach ($file in $files) {
  if ($file -match '\.(js|py|rs|kt|ps1)$') {
    $symbols = @(Select-String -LiteralPath (Join-Path $root $file) -Pattern '^\s*(?:export\s+)?(?:async\s+)?(?:function|class|def|fn|fun|struct)\s+\w+' | Select-Object -First 5 | ForEach-Object { ($_.Line.Trim() -replace '\s*\{.*$','' -replace '\(.*$','') })
    $lines.Add("- $file" + $(if ($symbols.Count) { ' · ' + ($symbols -join ', ') } else { '' }))
  }
}
$lines | Set-Content -Encoding utf8 (Join-Path $root 'docs/MAPA.md')
