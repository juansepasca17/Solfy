# Solfy

### Vista previa para Windows · Solfy y Vocalia

Solfy sigue abriendo en la biblioteca. En **Vocalia** puedes elegir Mi ruta, Explorar o Laboratorio. Prueba una nota sostenida, escucha un patrón y cántalo. Si al terminar una canción aparece una frase recomendada, puedes ensayarla o saltarla.

Para estudiar tu interpretación, guarda una toma y abre **Historial → Mis tomas → Comparar**. Necesitas una canción con voz separada y curva de tono. Alterna los audios y ajusta el inicio si hiciste pausas. La altura relativa permite estudiar la melodía en otra tonalidad. El ajuste temporal solo cambia el gráfico. Consulta el [estado de las pruebas](docs/ESTADO.md).

En **Práctica → Voces** elige si cantas todo, la parte principal o el coro. Si se detectan respuestas repetidas al abrir la canción, puedes oírlas, ajustar los límites y elegir «Descansar en estos tramos». Se mantiene la música y puedes oír al cantante durante los descansos. Para un dúo elige «Ambas voces». Si no aparece la sugerencia, marca el intervalo con A y B y añádelo como coro. En Ajustes puedes desactivar la detección.

Al terminar, **Practicar en Vocalia** propone una frase si hay suficientes lecturas fuera del margen. Escucha la voz original o el piano, repite las notas señaladas y vuelve al fragmento. El Laboratorio muestra los repasos recientes.

**Karaoke y solfeo con piano guía, 100 % en tu PC.**

Subes un MP3, M4A, Opus, Ogg, WAV o FLAC y Solfy separa la voz de la música, convierte la melodía del cantante en notas de piano y te deja cantar o solfear encima. Las notas que tienes que cantar aparecen como barras rojas que se acercan a una línea central. Tu voz se dibuja en verde encima de ellas. Al final de cada canción recibes un puntaje, y se guarda un historial con tus promedios.

Puedes seleccionar varios archivos. Solfy los procesa de uno en uno y conserva los trabajos pendientes al cerrar. En Biblioteca puedes pausar la cola o poner un archivo primero. En Ajustes puedes elegir el dispositivo y ajustar CPU y GPU por separado para las próximas canciones. CPU Silencioso limita los hilos y GPU Silencioso deja más tiempo entre cálculos de DirectML. M4A admite AAC y ALAC. El límite es de 15 minutos y 60 MiB por canción, o 256 MiB para WAV y FLAC.

> Solfy procesa y reproduce las canciones sin conexión. La búsqueda opcional de letras en PC abre el navegador externo con la consulta que revises. Consulta [Privacidad](PRIVACY.md).

## Buscar y corregir una letra en Windows

En Práctica elige **Buscar letra**, revisa el nombre de la canción y pulsa **Buscar en Google**. Al volver, pega el texto con Ctrl+V o selecciona **Abrir TXT o LRC**. También puedes entrar por **Pegar letra** sin abrir el navegador. Revisa el contenido antes de pulsar **Acomodar letra**. Los archivos LRC simples aportan tiempos de línea y Solfy estima la posición de las palabras. Puedes deshacer el último cambio desde el mismo cuadro mientras siga abierta la canción.

## Qué hace

- **Procesamiento local de audio.** La separación, el tono y la letra se calculan al importar. Al practicar se usan las pistas y notas ya guardadas.
- **Separación de voz** con Demucs (`htdemucs`) y **melodía** con CREPE.
- **Procesamiento con GPU (DirectML)** en cualquier GPU DirectX 12 de Windows (AMD, Intel o NVIDIA), unas 4 veces más rápido. Se elige en *Ajustes → Procesamiento de canciones* (ver [Rendimiento](#rendimiento)).
- **Dos dificultades:**
  - **Normal:** la melodía como la canta el artista.
  - **Aprendizaje:** una versión "redondeada". Las notas rápidas y los adornos se absorben en notas largas, los huecos pequeños se rellenan y todo se ajusta a la grilla de corcheas. Sirve para aprender la línea antes de pasar al modo Normal.
- **Escuchar guía** (el piano toca la melodía) y **Tu turno** (micrófono, rastro verde y puntaje).
- **Qué suena:** piano + instrumental, solo piano, solo instrumental, instrumental con el piano bajito, u **Original (con cantante)**, la canción como era, con un volumen propio para la voz.
- **Velocidad** del 50 al 100 % sin cambiar el tono, **transposición** de ±12 semitonos y **octava libre** (cantar una octava arriba o abajo cuenta como correcto). Al transponer, **la pista también cambia de tono** sin cambiar la velocidad (Signalsmith Stretch). **Bucle A-B** para repetir una frase.
- **Partitura** (*Barras / Partitura / Ambas*): tonalidad, compases, ligaduras, la clave según la voz, letra y nombres Do-Re-Mi bajo las notas. Un cursor sigue la canción y con un clic saltas ahí. Se exporta a MusicXML.
- **Llevar canciones a otro equipo:** *📱 Exportar* crea un paquete `.solfy` para el celular u otro PC ([formato](docs/FORMATO-SOLFY.md)). También abre **MIDI** (`.mid`, `.kar`) para practicar solo con piano. **Respaldo** completo de canciones e historial.
- **Editor básico:** borrar notas, subirlas o bajarlas un semitono, unirlas y escribir la letra por nota. Los cambios se guardan también en el MIDI, y siempre puedes restaurar la versión original.
- **MIDI** de cada canción (Normal y Aprendizaje), exportable con un clic.
- **Letra opcional:** se activa con la casilla "Transcribir letra" al subir la canción (usa Whisper large-v3-turbo, local). Es aproximada (en Gitana acierta ~89 % de las palabras), así que se puede corregir en el editor o con "📝 Pegar letra".
- **Nombres de notas** en Do-Re-Mi o en C-D-E. **Tema claro y oscuro.**
- **Historial:** todos tus intentos, promedio, mejor puntaje, promedio de los últimos 5 y promedio de las canciones completas.

## Instalar

1. Ve a [Releases](https://github.com/juansepasca17/Solfy/releases) y descarga `Solfy-Setup-x.y.z.exe`. Si quieres verificarlo, compara su huella con `SHA256SUMS.txt`.
2. El instalador **no está firmado**, así que Windows SmartScreen va a mostrar "Windows protegió su PC". Haz clic en *Más información → Ejecutar de todas formas*. Firmar el instalador requiere un certificado de pago.
3. Usa **audífonos** para cantar. Si no, el micrófono capta el piano y la música de los parlantes.

El instalador es grande (cientos de MB) porque trae adentro los modelos de IA. Así la app nunca tiene que conectarse a internet.

## Rendimiento

En *Ajustes → Procesamiento de canciones* hay tres opciones:

- **Automático (recomendado):** usa la GPU si hay una compatible; si no, la CPU.
- **Normal (CPU):** el modo de siempre, el más probado.
- **GPU (DirectML):** fuerza la GPU.

Si la GPU falla a mitad del proceso, la canción se termina en CPU sin que tengas que hacer nada. La tarjeta de cada canción indica cuánto tardó y con qué se procesó.

Tiempos medidos con *Gitana* (6:54) en una laptop Ryzen 5 7535HS con Radeon RX 6550M:

| Etapa | Normal (CPU) | GPU (DirectML) |
|---|---|---|
| Separación de voz | ~2.3 min | ~1.1 min |
| Detección de melodía | ~10.4 min | ~1.7 min |
| **Total** | **~13–14 min** | **~3 min** (con letra incluida) |

Las notas de los dos modos coinciden en un ~96 %. Las pequeñas diferencias vienen de redondeos numéricos distintos entre CPU y GPU. Con la letra activada, en modo GPU Whisper corre en la CPU al mismo tiempo que la GPU detecta la melodía.

Vulkan no sirve para esto: PyTorch solo lo soporta en celulares y los modelos no tienen versión Vulkan. En Windows, DirectML es la vía que funciona con GPUs AMD.

## Cómo funciona

```
Audio ─► Demucs ─► voz ─► CREPE (tono cada 10 ms) ─► limpieza ─► notes.json / notes_learning.json
            └──► instrumental.ogg                                            └─► melody.mid
```

`notes.json` usa este esquema:

```json
[{"note": "C4", "freq": 261.63, "start": 1.20, "end": 1.85}]
```

### Problemas de la voz real y cómo se resuelven

| Problema | Solución |
|---|---|
| Vibrato | Mediana suavizada, cuantización con histéresis y la **mediana** del segmento como nota final |
| Portamento / glissando | La pendiente se mide sobre ~0.2 s: el vibrato se cancela, el deslizamiento no. Los restos de menos de 80 ms se descartan |
| Errores de octava del detector | Los tramos cortos que saltan ±12 respecto del contexto se devuelven a la octava correcta |
| Grabaciones que no están en A440 (común en discos viejos) | Se calcula la desafinación global y se corrige. El piano se reproduce con esa misma desafinación para sonar afinado con la banda |
| Coros, metales o ruido que se cuelan en la voz separada | Umbrales de periodicidad y de energía. Lo que se escape se arregla en el editor |
| Notas diminutas y soneos rápidos | Modo Aprendizaje (notas de 0.25 s como mínimo, absorción de melismas, grilla de corcheas) |
| Tu rango de voz es distinto al del cantante | Transposición y "octava libre" |
| Latencia del micrófono | Ajuste manual o calibración con 8 clics (Ajustes) |

### Puntaje

Por cada lectura del micrófono dentro de una nota: ±50 cents vale 1 punto, ±100 cents vale 0.5 y fuera de eso vale 0. El puntaje (0–100) es el promedio de las notas ponderado por su duración. Una nota cuenta como **acertada** si más del 60 % de sus lecturas caen dentro de ±50 cents. Calificaciones: S ≥ 90, A ≥ 75, B ≥ 60, C ≥ 40.

## Desarrollo

Requisitos: Python 3.11 (con [uv](https://docs.astral.sh/uv/) o similar) y Node 22 o superior.

```bash
cd engine
uv venv --python 3.11 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements-dev.txt --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match
# modo GPU: onnxruntime-directml reemplaza al onnxruntime que trae faster-whisper
uv pip uninstall --python .venv/Scripts/python.exe onnxruntime
uv pip install --python .venv/Scripts/python.exe -r requirements-gpu.txt
.venv/Scripts/python -m pytest -q tests
cd ..
engine/.venv/Scripts/python scripts/fetch_models.py      # descarga los modelos a models/
engine/.venv/Scripts/python scripts/export_onnx.py       # exporta los modelos del modo GPU a models/onnx/
cd app && npm install && npm test && npm start
```

En desarrollo, la app usa `engine/.venv` directamente. Para probar el motor solo:

```bash
engine/.venv/Scripts/python scripts/make_test_song.py prueba.mp3
cd engine && .venv/Scripts/python -m solfy_engine process --input ../prueba.mp3 --out ../salida --models ../models --device auto
```

Cada canción procesada deja un `engine.log` en su carpeta con el tiempo de cada etapa y el dispositivo usado. Para comparar CPU y GPU con una canción: `scripts/bench_gpu.py cancion.mp3 carpeta_salida_cpu`.

### Build del instalador

```bash
cd engine && .venv/Scripts/pyinstaller solfy_engine.spec --noconfirm
cd ../app && npx electron-builder --win nsis --publish never
```

### Releases

Sube un tag `vX.Y.Z` que coincida con la versión de `app/package.json`. El workflow [release.yml](.github/workflows/release.yml) construye el instalador en GitHub Actions y lo publica en Releases junto con su SHA256.

## Estructura

```
engine/                       motor Python (separación, tono, notas) → solfy-engine.exe
engine/solfy_engine/backends  modo GPU: ONNX Runtime + DirectML
app/                          Electron + HTML/Canvas/JS nativo (sin frameworks)
scripts/                      descarga y exportación de modelos, benchmark, canción de prueba, ícono
```

## Aviso

Solfy es para uso personal y de estudio. Las canciones que subes y todo lo que se genera a partir de ellas (pistas, notas, MIDI) se quedan en tu PC. Respeta los derechos de autor: no redistribuyas ese material.

## Créditos

Partitura: [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) (BSD-3). Cambio de tono: [Signalsmith Stretch](https://signalsmith-audio.co.uk/code/stretch/) (MIT). Zip: [fflate](https://github.com/101arrowz/fflate) (MIT). Piano: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) de Alexander Holm (CC-BY 3.0). Separación: [Demucs](https://github.com/facebookresearch/demucs) (MIT). Tono: [torchcrepe](https://github.com/maxrmorrison/torchcrepe) (MIT). Letra: [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (MIT) con el modelo [Whisper large-v3-turbo](https://huggingface.co/openai/whisper-large-v3-turbo) de OpenAI (MIT). Licencia del proyecto: [MIT](LICENSE).

### Prueba de voz y letras en Windows

En Ajustes puedes habilitar el detector experimental Rust / WASM. Si el módulo no carga, Solfy conserva el detector JavaScript. «Probar micrófono y sostener una nota» reproduce el piano y evalúa dos segundos de voz sin guardar audio. El indicador central representa la altura de referencia. Los cents indican centésimas de semitono. Una lectura por debajo de cero corresponde a una nota grave respecto al objetivo. La dispersión resume cuánto se alejan las lecturas de su mediana. El ejercicio no sustituye la calibración de latencia.

En Práctica → Pegar letra puedes guardar un borrador sin sincronizar en el equipo. Revisa las entradas sugeridas antes de modificar una palabra. En el modo por líneas, las coincidencias estimadas son solo una ayuda para revisar. Los tiempos de cada palabra de un archivo LRC se interpolan.

Para compilar el núcleo opcional ver [pruebas de Rust y WebAssembly](dsp/README.md). Solo se distribuye el pequeño módulo local. El compilador se usa durante el desarrollo.
