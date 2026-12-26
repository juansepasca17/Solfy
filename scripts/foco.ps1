param(
  [ValidateSet('inicio','mapa','buscar','zona','bloque','test','check')]
  [string]$Accion='inicio',
  [string]$Ruta,
  [string]$Simbolo,
  [ValidateRange(1,1000000)][int]$Desde=1,
  [ValidateRange(1,60)][int]$Cantidad=20
)
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
  switch ($Accion) {
    'inicio' {
      Get-Content docs/RELEVO.md -TotalCount 5
      git status -sb -uno | Select-Object -First 5
      if ($Ruta) {
        $row=Select-String -LiteralPath docs/CONTEXTO-REDUCIDO.md -SimpleMatch -Pattern "| $Ruta |" | Select-Object -First 1
        if (!$row) { throw 'Rama desconocida. Consulta el arbol de docs/CONTEXTO-REDUCIDO.md' }
        $row.Line
      }
    }
    'mapa' {
      if (!$Ruta) { throw 'Indica un modulo' }
      Select-String -SimpleMatch -LiteralPath docs/MAPA.md -Pattern $Ruta |
        Where-Object { $_.Line -match '^- (app|android|engine|scripts|dsp)/' } | Select-Object -First 6 -ExpandProperty Line
    }
    'buscar' {
      if (!$Simbolo) { throw 'Indica archivo y simbolo' }
      Select-String -LiteralPath $Ruta -SimpleMatch -Pattern $Simbolo |
        Select-Object -First 8 | ForEach-Object { '{0} {1}' -f $_.LineNumber,$_.Line.Trim().Substring(0,[Math]::Min(140,$_.Line.Trim().Length)) }
    }
    'zona' {
      if (!$Simbolo) { throw 'Indica archivo y simbolo' }
      $match=Select-String -LiteralPath $Ruta -SimpleMatch -Pattern $Simbolo | Where-Object LineNumber -ge $Desde | Select-Object -First 1
      if (!$match) { throw 'Simbolo no encontrado en ese rango' }
      $start=$match.LineNumber
      "$Ruta L$start-$($start+$Cantidad-1)"
      & $PSCommandPath bloque $Ruta -Desde $start -Cantidad $Cantidad
    }
    'bloque' {
      $i=$Desde
      Get-Content -LiteralPath $Ruta -TotalCount ($Desde+$Cantidad-1) |
        Select-Object -Skip ($Desde-1) | ForEach-Object { '{0} {1}' -f $i++, $_.Substring(0,[Math]::Min(220,$_.Length)) }
    }
    { $_ -in 'test','check' } {
      $params = if ($Accion -eq 'check') { '--prefix','app','run','check' }
        elseif (!$Ruta) { '--prefix','app','test' }
        else {
          if ($Ruta -notmatch '^app/test/[a-zA-Z0-9._-]+\.test\.m?js$' -or !(Test-Path -LiteralPath $Ruta)) { throw 'Se espera app/test/nombre.test.mjs o .js' }
          '--test',$Ruta
        }
      $exe = if ($params[0] -eq '--test') {'node'} else {'npm.cmd'}
      $log = @(& $exe @params 2>&1 | ForEach-Object { "$_" })
      $code=$LASTEXITCODE
      if ($code) {
        $log | Select-String 'not ok|Error|fail|✖' | Select-Object -First 6 | ForEach-Object { $_.Line.Substring(0,[Math]::Min(160,$_.Line.Length)) }
        throw "Fallo $code en $Accion"
      }
      $log | Select-String '^[^a-zA-Z]*(tests|pass|fail|duration_ms|OK:) ' | Select-Object -Last 4 -ExpandProperty Line
    }
  }
} finally { Pop-Location }
