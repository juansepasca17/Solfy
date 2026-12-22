param([switch]$FourSums, [switch]$JsControl)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$cache = (Resolve-Path eval/cache).Path
$rustc = "$cache/rust/rustup/toolchains/stable-x86_64-pc-windows-msvc/bin/rustc.exe"
if (!(Test-Path $rustc)) { $rustc = (Get-Command rustc -ErrorAction Stop).Source }
& $rustc --version
$name = 'yin'
$flags = @()
if ($FourSums) {
    $name = 'yin4'
    $flags = @('--cfg','four_sums')
}
& $rustc @flags --edition=2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols dsp/yin.rs -o "$cache/$name.wasm"
if ($LASTEXITCODE) { throw 'Error al compilar YIN' }
$baseline = @()
$prefix = $name
if ($JsControl) {
    $baseline = @('--js4')
    $prefix = "$name-js4"
}
$results = foreach ($song in 'gitana-motor-02','A-fuego-lento','botas-del-charro') {
    foreach ($rate in 44100,48000) {
        $report = "$cache/$prefix-$song-$rate.json"
        node app/scripts/bench-pitch.js "$cache/$song/vocals.ogg" "$cache/$name.wasm" $rate $report @baseline | Out-Host
        if ($LASTEXITCODE) { throw "Error de comparación en $song a $rate Hz" }
        $r = Get-Content $report -Raw | ConvertFrom-Json
        [PSCustomObject]@{Song=$song; Hz=$rate; Frames=$r.readings; JS=$r.medians[0]; WASM=$r.medians[1]; Reduction=[Math]::Round($r.reduction,2); Pass=$r.qualifies}
    }
}
$results | Format-Table
if ($results.Count -ne 6 -or $results.Pass -contains $false) { Write-Output 'Conservar JavaScript' }
else { Write-Output 'Candidato para pruebas de integración' }
