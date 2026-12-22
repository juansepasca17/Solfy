# Núcleo acústico compartido

Objetivo de la prueba inicial. Reducir el tiempo de cálculo del período YIN conservando exactamente las salidas del detector de Solfy. Una instancia por flujo reutiliza la misma memoria para las muestras y las diferencias. No se carga código de red en Solfy.

## Prueba reproducible

Con Rust estable y el destino wasm32-unknown-unknown, desde la raíz del proyecto y con eval/cache creado, ejecutar en PowerShell

```powershell
rustc --edition=2021 --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols dsp/yin.rs -o eval/cache/yin.wasm
node app/scripts/bench-pitch.js RUTA_DE_VOCALS_OGG eval/cache/yin.wasm 44100
node app/scripts/bench-pitch.js RUTA_DE_VOCALS_OGG eval/cache/yin.wasm 48000
```

Requiere FFmpeg y Node. El comparador reproduce bloques de 128 muestras, calienta ambas variantes durante diez segundos de audio y alterna el orden durante seis pasadas. Compara frecuencia, claridad, energía RMS y tiempo de todas las lecturas. El tiempo excluye decodificación de OGG, compilación e inicialización. La memoria compartida con JavaScript pertenece únicamente a la instancia de prueba.

## Decisión previa

Considerar integración experimental solo con igualdad de lecturas y reducción de al menos 15 % de la mediana en los tres temas a ambas frecuencias. Después validar en AudioWorklet de Electron y WebView de Android, medir arranque, memoria, tiempos por bloque y cortes con micrófono físico. Mantener alternativa JS. La rapidez de procesamiento fuera de línea no mide la latencia que percibe quien canta.

Para futuras funciones, medir por separado análisis espectral, armónicos, estabilidad y comparación de curvas. Mantener el reloj y las reglas de puntuación compartidas entre interfaces. Evitar llamadas individuales a WebAssembly por cada operación aritmética sencilla.

## Ejecución local en el equipo de pruebas

Rustup 1.29.3 verificado con el catálogo de Windows. La herramienta y su destino estable están en eval/cache/rust. El compilador se invoca por ruta completa. Abrir PowerShell en la raíz del proyecto y ejecutar una orden a la vez.

```powershell
./dsp/compare.ps1
./dsp/compare.ps1 -FourSums
./dsp/compare.ps1 -FourSums -JsControl
```

La primera variante es la traducción secuencial. La segunda divide los 512 términos en cuatro acumuladores y luego suma pares. El control compara la segunda variante con una implementación de cuatro acumuladores en JS. El redondeo de punto flotante puede variar al cambiar el orden, de ahí la comprobación estricta de cada lectura. Los informes yin-, yin4- y yin4-js4- quedan en eval/cache. Se necesitan las pistas vocals.ogg locales de gitana-motor-02, A-fuego-lento y botas-del-charro. Ninguna se incluye en el repositorio.

En Windows, Ajustes permite probar el detector Rust/WASM al iniciar el micrófono. JavaScript sigue siendo la opción predeterminada y se usa si el módulo local falla. El banco mide el cálculo de tono. La separación de instrumentos y la transcripción de letras siguen en el motor de Python.
