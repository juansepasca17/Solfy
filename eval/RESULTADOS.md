# Resultados de la Fase D

## Letras y edición 1.2.2

Comparación offline con dos paquetes en vivo y las letras aportadas por el usuario. Se cuentan palabras con parecido normalizado de al menos 0,6 y duración reconocida positiva. Es cobertura, no precisión temporal ni validación auditiva.

| Grabación | Palabras transcritas | Texto aportado | Texto evaluado | Con tiempo reconocido | Solapes finales |
|---|---:|---:|---:|---:|---:|
| Hotel California | 342 | 342 | 342 | 319 | 0 |
| Layla | 145 | 204 | 144 | 109 | 0 |

En la copia de prueba de Layla se aceptó la sugerencia de una repetición final en vez de cuatro consecutivas. La última línea pasó de 44,1 a 3,4 segundos. La decisión requiere revisión de oído. Las copias se reimportaron con identificadores propios y ambos audios idénticos byte a byte. Los huecos largos con notas incluyen 130 y 90 notas interiores al principio y final de Hotel California y 4 y 144 en Layla. Estas cifras no miden falsos positivos. Cada exclusión requiere decisión del cantante.

Pasaron 111 pruebas JS y 9 de Android. La prueba de escritorio con perfil temporal y micrófono simulado guardó una nota y su texto. La pregunta de importación se probó con cola pausada y tiempos de prueba, sin repetir la inferencia de IA.

## Rutinas y entrega local 1.2.0

Pasaron 105 pruebas de aplicación, análisis sintáctico de 48 archivos, 37 pruebas de motor y nueve pruebas Android por variante. Se verificaron las duraciones sumando todos los pasos, los límites de días, el recordatorio local y los intervalos instrumentales en los tres papeles. Se inspeccionaron capturas del temporizador en Windows y Android. El temporizador acepta pausa, navegación, finalización manual y descanso. Las comprobaciones no equivalen a completar un programa real de treinta días.

El ejecutable de Windows instalado coincide con la compilación por hash de app.asar. Acceso directo comprobado. En perfiles independientes pasaron la variante a 80 ppm (100/100, tres entradas, una pausa) y el recorrido con copia de Gitana, reproducción, partituras, comparación, historial, exportación y borrado de toma de prueba. Mayor retraso registrado del proceso principal instalado fuera de capturas, 117 ms. No atribuirlo a latencia física. El banco de Gitana usa 440 Hz y una introducción instrumental como control negativo, no valida el tono del cantante.

En Android se vio que el canvas tenía píxeles de ambas curvas mientras la captura seguía vacía. La interfaz Android muestra ahora una imagen local al actualizar la comparación. El primer recorrido con el emulador sufrió una espera agotada al consultar armónicos. La prueba separa con una pausa el juego y el laboratorio. No se usaron micrófonos reales. Antes del ajuste visual pasó el recorrido completo con señal simulada. Después, el emulador perdió la conexión durante el laboratorio en dos intentos. Se validó por separado la gráfica actualizada con una toma sintética de 440 Hz de cuatro segundos y la curva de Gitana. La captura final muestra la referencia roja, la toma verde y ambos ejes. El APK firmado 10200 se instaló y abrió en el emulador. Queda repetir el recorrido integral en hardware físico.

Estado: **Whisper large-v3-turbo adoptado en la 1.0** (2026-12-13). Referencia: la letra real de Gitana (551 palabras), dada por el usuario y guardada solo en `eval/casos/` (no se sube).

### Letra — Gitana (6:54), contra la letra real
| Sistema | Palabras correctas | WER | Tiempo | Tamaño |
|---|---|---|---|---|
| Whisper small (motor 0.3, GPU, en paralelo con CREPE) | 84.0 % | 16.7 % | 204 s todo el motor | 464 MB |
| Whisper turbo fp16 (GPU, en paralelo) | 88.4 % | 11.6 % | 211 s todo el motor | 1.6 GB |
| Whisper small, solo letra, CPU | 63.0 % | 18.9 % | 34 s | 464 MB |
| **Whisper turbo int8, solo letra, CPU** | **89.3 %** | **10.7 %** | 89 s | **814 MB** |

**Decisión:** turbo **int8** reemplaza a small. Comete ~35–45 % menos errores, tiene licencia MIT y cabe en el instalador (ganó la regla del plan). Cuesta ~1 minuto más sin GPU y nada con GPU. Se convierte en la build desde `openai/whisper-large-v3-turbo` con revisión fijada (`scripts/fetch_models.py --turbo`).

### Corte de notas por sílaba (`--split-syllables`)
Agrega 104 notas en Gitana (856 → 960). Sin notas de referencia corregidas no se puede saber si mejora: **sigue apagado**.

| Candidato | Licencia | Estado | Decisión |
|---|---|---|---|
| Corte de notas por sílaba (`--split-syllables`, D2) | propio | implementado, apagado por defecto | pendiente de medir |
| Whisper large-v3-turbo (int8) | MIT | integrado | **adoptado en la 1.0** |
| Mel-Band / BS-RoFormer, karaoke UVR | pesos sin licencia declarada | — | **descartado** (decisión 2 del usuario) |
| RMVPE | sin licencia declarada | — | **descartado** mientras no declare licencia |
| FCPE (tono) | por revisar | sin probar | pendiente |
| SOME / GAME (canto → MIDI) | MIT (SOME) | sin probar; exportar a ONNX sin confirmar | pendiente |
| Alineación CTC wav2vec2 español | debe ser Apache-2.0/MIT (no MMS, que es CC-BY-NC) | sin probar | pendiente |

## Tabla de mediciones
_(pegar aquí la salida de `python scripts/eval.py eval/casos --md ...`)_

## Solfy para Windows · 22 de diciembre de 2026

Base 7bf0721. Prueba local con Gitana (414,29 s), DirectML y transcripción. La nueva versión da contexto real a CREPE en los bordes de bloques de 20 s y calcula energía por lotes. Una ejecución por versión con otras tareas concurrentes.

| Medida | Base | Candidata |
|---|---:|---:|
| Tiempo total | 227,9 s | 224,4 s |
| Notas | 846 | 837 |
| Error de palabras (WER, referencia de 551 palabras) | 10,71 % | 10,71 % |

Coincidencia entre las dos guías por cuadros de tiempo del 92,64 %. Ninguna está anotada como verdad de referencia. La variación aleatoria del decodificador también puede cambiar la segmentación. Falta repetir con referencias anotadas antes de atribuir diferencias a los bordes de bloque.

### Rendimiento local

- Detector del micrófono, reproducción de voz aislada a 44,1 kHz. Tres tiempos en ms de 2037, 2014, 2012 frente a 1239, 1351, 1378. La mediana baja un 33 %. Coinciden exactamente las 17 842 lecturas de frecuencia, claridad, energía y tiempo. Repetir con node app/scripts/bench-pitch.js RUTA_VOCALS_OGG 7bf0721.
- Alineación de letra con 517 elementos reconocidos y 544 de entrada tras normalizar. Cuatro tiempos en ms de 281, 271, 271, 261 frente a 42, 28, 27, 28. Misma salida serializada. Este ensayo reutiliza otra transcripción local. Mide la alineación posterior a Whisper.

### Decodificación experimental

Ejecutar scripts/bench_decoder.py con la ruta a vocals.ogg desde el entorno del motor. Se comparan dos decodificaciones de las mismas probabilidades por método. Diez notas sintéticas con armónicos, 810 cuadros válidos. Error absoluto mediano y percentil 95 en cents de 7,42 y 20,81 con Viterbi estándar frente a 0,93 y 2,53 con refinamiento ponderado. Diferencia absoluta media entre repeticiones de 9,32 frente a 0 cents. En los segundos 30 a 40 de la pista separada, 575 cuadros, diferencia entre repeticiones de 9,06 frente a 0. Hay filtración instrumental en ese intervalo. Pendiente validar precisión en canto anotado, vibrato, saltos y ruido. El refinamiento permanece fuera del producto.

### Escucha comparada

Usar scripts/listen_notes.py CARPETA SEGUNDO ARCHIVO_PRIVADO.wav para oír cinco segundos de voz separada y luego las notas con una onda sinusoidal. Guardar solo en eval/cache. Evaluación auditiva del asistente sobre dos fragmentos de la segunda pasada.

- 30–35 s. Se percibe un instrumento de viento en la separación y la guía marca cuatro notas. Caso de posible falso positivo. La primera palabra detectada empieza a los 45,39 s. No eliminar por ausencia de letra, porque también podría haber vocalizaciones.
- 65–70 s. Voz cantada clara, frase con cambios cortos y final sostenido. La guía recoge el contorno general. Revisar la segmentación entre 66 y 67,4 s con una anotación musical independiente antes de suavizar.

Siguiente comparación propuesta. Contar notas instrumentales falsas y notas de canto perdidas por separado en fragmentos etiquetados. Incluir canto sin palabras, coros y entradas antes de la primera palabra.

## Dos canciones adicionales · 22 de diciembre de 2026

Motor empaquetado dev.2, DirectML en separación y tono, letra local. Una ejecución por MP3, con otras pruebas concurrentes. Resultados por pista, sin extrapolar rendimiento.

| Pista | Duración (s) | Proceso (s) | Notas | Aprendizaje | Palabras | Marcas para revisar |
|---|---:|---:|---:|---:|---:|---:|
| A fuego lento (archivo sin indicación de directo) | 300,42 | 176,2 | 627 | 308 | 243 | 5 |
| Botas del charro | 184,094 | 135,6 | 497 | 175 | 173 | 1 |

En ambas y en Gitana, node app/scripts/verify-package.js CARPETA ARCHIVO_NUEVO.solfy verificó reimportación aislada, igualdad de recuentos de notas y palabras e igualdad binaria de voz, base y ambos MIDI. Usar eval/cache para los archivos y perfiles privados.

Escucha del asistente, fragmentos 60–65 s frente a notas sintetizadas y primeros cinco segundos de A fuego lento. En la primera canción se aprecia una nota sostenida con pequeñas variaciones y la guía la divide en varios pasos. En la introducción se oye filtración instrumental y falta voz clara para la palabra de 0,08–1,86 s. En la segunda canción el primer ataque claro del fragmento coincide aproximadamente con la nota de 61,35 s, aunque la letra se anticipa a 60,14 s. El criterio inicial de falta de solapamiento detectaba solo el primer caso. scripts/eval.py CARPETA --review-words también marca inicios con más de 600 ms de adelanto respecto de la siguiente nota cuando ninguna cubre el inicio con margen de 150 ms. Ajustado con estas dos pistas, pendiente validar en material reservado. Son avisos del programa de evaluación, sin cambios en la letra. Sin anotaciones independientes para calcular WER, F1 o precisión temporal global.

### Cambio de altura conocido

scripts/bench_shift.py RUTA_VOCALS_OGG 60 compara los segundos 60–70 con la misma señal acelerada por 16/15 (+111,73 cents), con pasos de 160 y 150 muestras para alinear los centros. Confianza mínima 0,35 en ambas versiones. Error absoluto del cambio de tono, mediana y percentil 95 en cents.

| Pista | Cuadros | Actual | Experimental |
|---|---:|---:|---:|
| A fuego lento | 886 | 10,98 / 32,13 | 4,03 / 20,29 |
| Botas del charro | 754 | 11,93 / 30,68 | 3,55 / 16,17 |

Mejora la consistencia relativa en estos fragmentos. Un error de octava idéntico en ambas señales pasaría inadvertido. Conservar el decodificador actual hasta contrastar altura absoluta con voces anotadas.

## Detector del micrófono · Rust y WebAssembly · 22 de diciembre de 2026

Rust 1.100.1, destino wasm32-unknown-unknown. Banco local en Node con el código del AudioWorklet y reproducción de voces aisladas en bloques de 128 muestras. [Protocolo reproducible](../dsp/README.md). Cada par se calentó con diez segundos y se midió seis veces alternando orden. Las duraciones de la tabla son las medianas en milisegundos para procesar la pista entera fuera de tiempo real. El ahorro es relativo al control de cada serie.

| Pista | Hz | Lecturas | Secuencial frente a JS | JS actual (ms) | WASM cuatro sumas (ms) | Ahorro | Ahorro frente a JS de cuatro sumas |
|---|---:|---:|---:|---:|---:|---:|---:|
| Gitana | 44100 | 17842 | 6,17 % | 1132 | 777,5 | 31,32 % | 29,28 % |
| Gitana | 48000 | 19419 | 6,84 % | 1311,5 | 905,5 | 30,96 % | 30,36 % |
| A fuego lento | 44100 | 12938 | 4,71 % | 779 | 544,5 | 30,10 % | 28,43 % |
| A fuego lento | 48000 | 14082 | 5,07 % | 888,5 | 624 | 29,77 % | 28,88 % |
| Botas del charro | 44100 | 7928 | 6,11 % | 527,5 | 370 | 29,86 % | 29,48 % |
| Botas del charro | 48000 | 8629 | 4,41 % | 612,5 | 424,5 | 30,69 % | 28,51 % |

Las seis condiciones suman 80 838 lecturas por pasada. En cada comparación coincidieron exactamente frecuencia, claridad, RMS y tiempo. La traducción directa quedó por debajo del 15 % fijado. La variante de cuatro acumuladores superó el umbral en todos los casos. El control JS con el mismo orden de suma se ejecutó en una serie independiente.

Decisión. Probar la segunda variante dentro del AudioWorklet real con recuperación a JS. El módulo mide 3374 bytes. Los resultados no miden tiempo total de la app, latencia física, precisión frente a notas anotadas, energía, Android ni extracción de canciones. Verificar más señales cerca de los umbrales porque el cambio de orden puede afectar al redondeo.

## Integración de desarrollo en Electron

El AudioWorklet recibió las tres pistas vocales completas en un contexto de renderizado offline de Chromium. Para 44,1 y 48 kHz se compararon simultáneamente JS, Rust y un módulo inválido que obliga a recuperar JS. Se verificaron todas las lecturas de tiempo, frecuencia, RMS y claridad. Gitana 17842 y 19419 cuadros, A fuego lento 12938 y 14082, Botas del charro 7928 y 8629. Coincidencia exacta en los 80838 cuadros por variante. Esta comprobación fue anterior al indicador adicional de pico.

Micrófono virtual en la interfaz real, salida silenciada. La4 a 440 Hz dio 100 y 99 puntos en dos pruebas con 99 y 98 % de cobertura. El control en tiempo real que exigía siempre 100 falló en la segunda. Se mantuvo la regla de puntaje y se fijó la tolerancia de prueba entre 98 y 100, al menos 95 % de cobertura y centro correcto. Silencio y saturación produjeron mensajes sin calificación. No se usó el micrófono físico.

### Repetición con el detector integrado y medidor de pico

Se descartó una corrida mixta porque cambió el cálculo del pico tras el primer caso. Math.max y Math.abs por muestra resultaban costosos dentro del entorno aislado de Node. Se sustituyeron por comparaciones numéricas y se repitieron las seis condiciones sin cambiar la fuente. La marca de backend se valida tras limpiar la cola de la pasada anterior. Medianas por pista entera en ms, seis pasadas alternadas con el módulo incluido en la app de desarrollo.

| Canción | Hz | JS | WASM | Ahorro |
|---|---:|---:|---:|---:|
| Gitana | 44100 | 1471,5 | 1048 | 28,78 % |
| Gitana | 48000 | 1685 | 1209,5 | 28,22 % |
| A fuego lento | 44100 | 993,5 | 714 | 28,13 % |
| A fuego lento | 48000 | 1182,5 | 833,5 | 29,51 % |
| Botas del charro | 44100 | 694 | 498 | 28,24 % |
| Botas del charro | 48000 | 806 | 569 | 29,40 % |

Los 80 838 cuadros siguieron siendo iguales en frecuencia, claridad, RMS y tiempo. Los datos finales corresponden al código de desarrollo posterior al instalador 1.1.0-dev.3. No extrapolar a CPU de la app completa, teléfono o latencia de hardware.

### Vocalia en Windows 1.2.0-dev.1

En Electron de desarrollo, perfil vacío y sin micrófono, SOLFY_SMOKE_IDLE=1 con SOLFY_SMOKE=idle. Diez muestras por vista, a un segundo de intervalo, tras 1,5 s de espera. Biblioteca inicial 0,13 % CPU y 593,05 MiB, Vocalia 0,17 % y 598,01 MiB, biblioteca tras diez viajes 0,20 % y 596,35 MiB. Se suman los conjuntos residentes de procesos Electron, que pueden contar páginas compartidas varias veces. No equivale a memoria privada ni descarta fugas durante sesiones largas. La primera comprobación de recursos no detectó el módulo en el protocolo local. Se verificó en su lugar que se crea la navegación de Vocalia al abrirla.

Gitana y entrada simulada. Guardar, exportar, reproducir, comparar y borrar funcionaron. El máximo bloqueo observado fue de 15 ms. La comparación pasó de 414 cents a 17 al retirar la transposición y a 15 con alineación de contorno limitada a ±350 ms. Es un ejemplo de cómo la normalización puede ocultar errores, sin valor como medida de precisión del canto. Se mantiene el modo absoluto inicial. Probadas señales sintéticas con oscilación de 5,5 Hz y nivel relativo de 6,02 dB, además de nota plana y salto. Falta contrastar contra voces anotadas.

### Respuestas del coro y repaso de notas en Windows

El primer prototipo buscaba palabras repetidas y presencia de dos series armónicas. En A fuego lento devolvió seis intervalos, algunos incompletos y dos de la misma respuesta. La escucha de la pista vocal reveló dos tandas de cuatro respuestas intercaladas con el cantante. Se sustituyó la dependencia de la letra por coincidencia de huellas espectrales. Son ejemplos de desarrollo, sin valor de validación independiente.

La versión actual usa audio a 8 kHz. Compara 60 bandas cada 50 ms en ventanas de 2,2 s, exige indicios armónicos múltiples, al menos tres coincidencias separadas y variación temporal. Ajusta bordes por consenso. No identifica personas ni separa dos voces simultáneas. Un dúo repetido o una filtración instrumental pueden confundirse con un coro. Un unísono o una respuesta única pueden pasar inadvertidos.

| Ejemplo local | Resultado |
|---|---|
| A fuego lento | Ocho propuestas en Electron. En el ensayo con FFmpeg, inicios aproximados en 153,4 / 163,9 / 174,4 / 184,85 / 210,75 / 221,1 / 231,5 / 241,85 s. |
| Gitana | Ocho propuestas en Electron. Nueve con la decodificación externa, incluida una entrada parcial al final. El resultado cambia con el remuestreo y el canal. |
| Botas del charro | Ninguna propuesta en el ensayo externo. Esto no demuestra ausencia de coros. |

El diálogo de primera apertura se probó con perfil vacío y SOLFY_SMOKE_CHORUS=1. SOLFY_EXPECT_CHORUS=8 comprueba el conteo de A fuego lento. Se verificaron escucha, selección de principal, indicador de descanso, regreso de la guía, reapertura sin un nuevo aviso y restauración de ambas partes. Las pruebas unitarias comprueban ganancia de voz, corte de notas y exclusión del descanso del puntaje. SOLFY_SMOKE_VOCALIA=1 con Botas del charro y entrada de 440 Hz simulada verificó repaso, historial reciente, retorno y CSV. El criterio exige señal suficiente antes de recomendar. Se ordenan hasta tres notas por proporción fuera de tolerancia y se presentan en orden musical. Las explicaciones describen altura, sin inferir la causa fisiológica.

### Motor · memoria temporal al guardar una pista

Con 60 segundos de silencio estéreo float32 a 44,1 kHz, tracemalloc iniciado después de crear la entrada, el pico de asignaciones rastreadas al escribir OGG pasó de 40,375 MiB a 0,600 MiB. Se mantuvieron la codificación Vorbis y el tamaño de bloque de 32 768 muestras. Se recorta amplitud y se convierte a float32 por bloque. No se midió la memoria total del proceso, del codificador nativo ni de la GPU. En dos pruebas de regresión el audio decodificado coincidió muestra a muestra con el de la versión previa. El motor libera también la referencia a la voz estéreo tras generar la entrada mono. Falta medir el efecto durante una canción completa.

### Motor · perfil por etapas y decisión sobre Viterbi

Se volvió a escribir la pista de voz entera de Gitana, de 18 270 208 cuadros estéreo a 44,1 kHz. Pico temporal rastreado de 278,78 a 0,61 MiB. Las muestras decodificadas coincidieron en toda la pista. Los tiempos observados fueron 16,27 y 13,64 s, con otros procesos activos. La medición de memoria cubre las asignaciones temporales de Python y NumPy durante la escritura.

Misma mezcla MP3 de 32 s, reconstruida localmente a partir de las pistas de A fuego lento. Una pasada por configuración. Consultar `eval/cache/fase1b/*/engine.log`. Las pruebas concurrentes y el calentamiento de cachés afectan la comparación. Los valores residentes se tomaron en eventos de registro.

| Procesamiento observado | Separación | Escritura Ogg | Tono | Letra | Total |
|---|---:|---:|---:|---:|---:|
| DirectML | 13,9 s | 21,3 s | 13,6 s | — | 67,8 s |
| DirectML con letra | 11,8 s | 6,6 s | 11,2 s | 42,4 s solapados | 66,3 s |
| CPU | 22,9 s | 6,8 s | 98,2 s | — | 132,9 s |
| CPU con letra | 28,3 s | 6,5 s | 100,2 s | 56,7 s | 198,1 s |

El mayor valor residente anotado fue 1 400 MiB, con tono y letra en paralelo. Se añadió el pico residente del proceso y el tiempo de CPU al informe de nuevas pasadas. En la pasada GPU con letra, el conjunto de tono y letra tardó 42,5 s de pared. CREPE terminó antes de Whisper. El tiempo combinado se toma del reloj de pared.

Evaluación reproducible en `scripts/bench_pitch_batches.py`. Se reutilizan las probabilidades de CREPE, con inferencia en lotes de 512 cuadros. Comparación con Viterbi por lote, Viterbi por bloque y refinamiento ponderado por bloque. Se fija el centro de cada celda para los dos primeros métodos. Ventanas de ±100 ms alrededor de los cortes. Criterio de adopción de [PLAN-EJECUCION](../docs/PLAN-EJECUCION.md), ganancia de al menos dos puntos porcentuales y pérdida máxima de dos puntos por grupo suficientemente representado.

- Señal de 24 segundos con vibrato, saltos, portamento, pausas, ruido y fondo armónico débil. Precisión tonal a 50 cents de 99,72 % por lote y 99,54 % por bloque. Cerca de los cortes fue 95,0 % frente a 88,33 % con 60 cuadros. Con el umbral de confianza aislado del banco, el tono de fondo disparó cerca del 87 % de los cuadros sin voz en ambos métodos. La aplicación combina confianza, energía y segmentación.
- Tres fragmentos vocales separados de 24 segundos desde 2:33. Entre 5 267 cuadros con tono en ambos métodos hubo cuatro cambios de celda, todos cerca del corte y ninguno mayor de 50 cents. Se conserva el decodificador actual. La prueba de canciones propias mide la diferencia, sin anotar la melodía verdadera.
- CSD de Choi, Kim, Park, Yong y Nam, KAIST. Se recuperaron 24 miembros íntegros del ZIP local con CRC comprobado, correspondientes a ocho grabaciones con anotaciones. Son muestras de una sola cantante. La licencia CC BY-NC-SA 4.0 permite la evaluación local de investigación no comercial realizada aquí. Se excluyen los audios del producto y del repositorio. [Descripción y licencia del corpus](https://github.com/equal-singer/CSD#6-license).

Repetición en los primeros 16 s de cada grabación, cuatro en inglés y cuatro en coreano. Las tres variantes reciben las mismas probabilidades de DirectML. Se promedia por grabación. La afinación compara con el centro de las notas anotadas, quitando hasta 50 ms en cada borde. El F1 considera inicio con tolerancia de 50 ms y altura con 50 cents, sin exigir coincidencia de final.

| Idioma | Afinación por lote / por bloque / refinado | F1 por lote / por bloque / refinado |
|---|---|---|
| Inglés | 80,20 / 80,22 / 81,02 % | 50,25 / 50,25 / 50,36 % |
| Coreano | 89,31 / 89,31 / 89,90 % | 55,87 / 55,87 / 55,87 % |

El refinamiento no alcanzó la ganancia de dos puntos en afinación. El F1 individual de en040b bajó de 63,77 a 60,00 %. Se mantiene el método vigente. El corpus sirve para tono y notas de voz aislada. Quedan por validar referencias independientes en español, voz con acompañamiento y desfase de palabras. La primera ejecución CPU con grabaciones completas se detuvo para reducir el tiempo del banco. Resultados íntegros de la repetición en `eval/cache/fase1b/csd-16s-directml.json`.

### Procesamiento largo y formatos de la fase 1C

La aplicación de desarrollo procesó 6:54 de Gitana en un perfil temporal. Se usó un MP3 de prueba reconstruido a partir de las pistas locales, para poder repetir el recorrido completo. Separación y tono en DirectML, letra en CPU. Tiempo de pared del motor de 228,5 s, con 83,8 s de separación, 10,9 s de escritura y preparación de voz y 129,3 s con tono y letra solapados. Pico residente de 3 223 MiB del motor. El programa empaquetador estuvo activo durante parte de la prueba. El ensayo mide la finalización del flujo, no una aceleración sobre las pasadas previas ni el consumo de VRAM.

Los archivos M4A AAC y ALAC, Opus, Ogg Vorbis, WAV y FLAC se decodificaron localmente. WAV de 96 kHz se redujo a 48 kHz conservando duración. Electron procesó y exportó un M4A y un Opus del mismo lote. Un M4A dañado quedó en error y el lote continuó. También se verificó que la asignación de CPU en la cola prevalece sobre el ajuste global de GPU. El motor congelado procesó M4A en CPU con letra y dos hilos, y Opus en DirectML. La prueba no estima el consumo energético del perfil Ahorro.

La prueba larga terminó con `OK`. La aplicación confirmó el estado listo en unos 237 s y exportó el paquete en 108 ms. El mayor retraso observado del bucle de eventos del proceso principal fue de 57 ms. También pasaron reproducción, palabras y sílabas, piano y voz original, cambio de tono, partitura, edición de notas, grabación simulada y manejo de tomas.

Comparación consecutiva de perfiles con el mismo fragmento MP3 de 32 s y letra, después de terminar la compilación y la prueba larga. Una ejecución por perfil.

| Perfil | Pared | Tiempo acumulado de CPU | Pico residente | Tono / letra |
|---|---:|---:|---:|---:|
| Equilibrado | 55,2 s | 192,9 s | 2 189 MiB | 9,7 / 36,1 s |
| Ahorro | 72,5 s | 140,3 s | 2 147 MiB | 9,6 / 56,0 s |

Ahorro redujo un 27 % el tiempo de CPU y aumentó un 31 % el tiempo de pared en este clip. Las letras y sus marcas coincidieron. La concordancia entre las versiones fue del 96,5 % de cuadros activos en las notas normales y del 84,0 % en aprendizaje. Los perfiles coincidieron en los cuadros con voz y la diferencia de sus curvas tuvo mediana de 8 cents y máximo de 36. La conversión estándar de CREPE tiene un componente aleatorio. Estas cifras comparan salidas de dos pasadas, sin representar precisión contra una referencia. Faltan repeticiones con archivos largos y medición de energía o VRAM.

Control de lote DirectML sobre el mismo archivo vocal, mismos dos hilos y semilla NumPy 37 restablecida en cada pasada. Con lotes de 1 024 y 256, todas las frecuencias fueron idénticas y la diferencia máxima de periodicidad fue de 0,00000072. El tamaño de lote no introdujo un cambio de frecuencia en este control. La variación entre pasadas completas merece evaluación separada.

### Controles separados de CPU y GPU

El perfil Ahorro de la sección anterior corresponde a la configuración anterior. La versión nueva permite elegir por separado hilos de CPU y pausas entre llamadas a DirectML. En un perfil de prueba se seleccionó Silencioso en ambos controles. Opus completó separación y tono por DirectML con `quiet` y dos hilos. M4A completó el proceso en CPU con dos hilos. Pasaron apertura, exportación y recuperación del fallo de un archivo dañado.

Mismo fragmento vocal de 16 s, misma semilla y dos hilos en las tres corridas de tono. Se observó 5,94 s en GPU Máximo, 5,94 s en Medio y 7,88 s en Silencioso. Frecuencia y periodicidad coincidieron lectura por lectura. El tiempo de preparación en CPU puede cubrir parte de la pausa. Estas medidas son tiempos de procesamiento de un solo fragmento. Temperatura, consumo y ruido del ventilador quedan pendientes de comprobación física.

### Informe vocal, comparación y vista previa

Tres notas sintéticas de dos segundos con una desviación central de +30 cents, oscilación de 5,5 Hz y entradas 100 ms tarde tras descansos. Las tres entradas coincidieron con 100 ms de retraso, el centro se mantuvo dentro de 2 cents del objetivo y la oscilación medida fue de 5,5 Hz. La entrada desapareció si se simulaba un salto, el nivel desapareció al activar ganancia automática y el silencio produjo únicamente 0 % de voz clara. La estabilidad se calcula dentro de notas con suficiente señal sostenida. Estas pruebas comprueban el cálculo de las métricas en casos controlados.

- En Windows, instalación limpia de la vista previa dev.5 en una carpeta de prueba y recorrido de sesión guiada, partitura y armónicos con el ejecutable instalado. El ejecutable empaquetado dev.6 completó Gitana sobre el perfil aislado previo, con informe, comparación antes de guardar, escucha, exportación y borrado de una toma. Mayor retraso observado del proceso principal de 79 ms, excluyendo capturas. La actualización con NSIS se detuvo con código 2 al retirar los archivos previos.
- En Android, el emulador importó Gitana por el selector del sistema. Reinstalar la última compilación conservó canción e informe. La prueba recorrió reproducción, ruta guiada, El impostor y laboratorio. Una señal simulada de 440 Hz dio 100/100 para La4. Se abrió el informe, se comparó una toma en memoria con la original y se comprobó que Atrás cerrara primero la comparación. Véanse las capturas en `eval/cache/android-preview-validado`. El manifiesto combinado permite grabación y ajustes de audio, sin permiso de Internet.
- 98 pruebas de la app, revisión de 45 archivos, 37 pruebas del motor y 9 pruebas JVM de Android. Quedan pruebas de canto real, batería, latencia física, mediciones de portamentos y finales de frase, y revisión auditiva del alineamiento.

Artefactos locales. El instalador Windows de vista previa está sin firma y el APK de vista previa está firmado para depuración.

| Archivo | SHA-256 |
|---|---|
| `app/dist/windows-report/Solfy-Vista-Previa-1.2.0-dev.6.exe` | `5A51C6FE80C7A18D4B7D391202358961E8F7A764CB544146BDB42992BA96E767` |
| `eval/cache/Solfy-Vista-Previa-Android.apk` | `135131C0399B2C09FEADBED500BC9DF5DA9A17BC5DB9BBDA9689A20FF4DB8673` |

### Rutas de actualización y carga de ONNX Runtime

El desinstalador NSIS 3.04 de dev.5 mueve primero los archivos para poder restaurarlos si falla. Su manifiesto no declara rutas largas. Una prueba con archivos de texto y la misma versión de NSIS confirmó que puede mover desde y hacia rutas de 259 caracteres, y falla a partir de 260 en cualquiera de los extremos. El archivo más largo de la instalación anterior medía 264 caracteres. El ajuste de rutas largas de Windows estaba activo durante la prueba.

Se excluyeron las herramientas de ONNX Runtime ajenas a la inferencia. El paquete congelado de ONNX Runtime pasó de 317 a 7 archivos y de 70 164 600 a 66 433 647 bytes. Conserva las bibliotecas de inferencia y avisos de licencia. La ruta más larga proyectada para la misma carpeta de prueba pasó de 264 a 259 caracteres. Una ubicación de instalación corta deja margen para otros nombres de carpeta. Los desinstaladores ya generados conservan sus propias limitaciones.

El ejecutable congelado detectó DirectML y encontró los modelos locales. Procesó un clip Opus en GPU silenciosa y otro AAC en CPU con transcripción y dos hilos. En los dos casos, separación y tono usaron el dispositivo solicitado y se produjeron nueve notas. Esta prueba comprueba el empaquetado y las rutas de ejecución.

Se reempaquetaron dev.5 y dev.6 con una identidad independiente de la vista previa habitual. La primera instalación y la actualización pasaron por NSIS con una carpeta de instalación corta. El archivo de aplicación coincidió con cada compilación. Las huellas de la voz y el historial del perfil de prueba coincidieron antes y después. La instalación actualizada completó el recorrido de Gitana con entrada simulada, partitura, cambios de tono, edición y tomas. El mayor retraso observado en el proceso principal fue 15 ms, con las capturas excluidas. El motor reducido se comprobó por separado, en el ejecutable congelado.

### Controles de Android y captura de referencia

El lienzo del piano roll tuvo píxeles dibujados comprobables y la captura nativa del emulador mostró barras, cuadrícula y línea central. La captura del depurador de WebView dejó el lienzo en gris en el mismo tramo. Quedaron las tres capturas en `eval/cache/android-controles`.

El recorrido de emulador verificó que abrir Más controles pausa la canción, Atrás cierra el panel y reanuda al venir de Escucha, y detener explícitamente conserva la pausa al cerrar el panel. Al hacer una pasada junto con el empaquetado de Windows, la prueba de nota simulada dio 89/100 frente al intervalo esperado de 98–100. Al repetir después de la actualización y el empaquetado, dio 100/100 para La4 y pasó el recorrido completo, con canción e informe preservados al reinstalar. Se conserva el umbral.

APK verificado en `eval/cache/android-controles/Solfy-Vista-Previa-Android.apk` y SHA-256 `6416F37796C8C7B3C4D4B1F8C56234AB70C936DF27604BF4DC6FCBDAD19E4B96`.

### Vocalia · Transferencia de pulso y pausas

Las lecciones Cuatro pulsos, Deja un espacio y La entrada ahora demuestran un patrón a 64 u 80 pulsos por minuto. La nota grave mantiene el pulso durante la demostración y en la respuesta. El patrón se ilumina con el reloj de audio. Las variantes desplazan o incorporan silencios. El resultado indica las entradas a tiempo, el sentido del desvío en milisegundos y las pausas respetadas. El centro de la nota no cambia el puntaje de ritmo.

El marcador es el inicio de voz con tono claro. Cada nota corta requiere al menos 65 ms de voz. El margen es ±200, ±150 o ±100 ms según el nivel. La captura incompleta y la falta de voz se indican sin guardar un puntaje. La ruta exige una nueva variante de pulso para esas tres lecciones porque los resultados anteriores medían afinación dentro del pulso. El historial conserva los intentos y usa tempo, nivel y tipo de ejercicio al ofrecer una comparación.

Las pruebas sintéticas cubren las seis secuencias a los dos tempos, entradas antes y después, voz durante una pausa, nota sostenida, falta de voz y cortes de captura. En Electron, la variante de Cuatro pulsos se completó con un oscilador de 220 Hz, con tres entradas a tiempo y una pausa respetada. Revisar con voz real el margen de detección y la claridad pedagógica según [la lista para Astra](../docs/REVISION-ASTRA.md).

En el emulador Android, la misma variante a 64 ppm obtuvo 100/100 con tres entradas y una pausa correctas, y La4 sostenida obtuvo 100/100. El recorrido completo también abrió y comparó una toma simulada sobre Gitana. La reinstalación conservó la canción y sus informes. APK de prueba en `eval/cache/android-pulso/Solfy-Vista-Previa-Android.apk`, SHA-256 `C94D8733B1ED75FDBF496D90B8CD7AAEE6B444350588DCF8001DDF8954B38B46`.

En Windows se instaló la edición local 1.2.0-dev.7, con motor reducido y acceso directo de escritorio verificado contra el ejecutable instalado. Desde ese ejecutable se repitieron la variante de Cuatro pulsos a 80 ppm y la prueba de Gitana, ambas con perfil y entrada simulados. La variante obtuvo 100/100. Gitana completó práctica, partitura, comparación, exportación y borrado de tomas. El mayor retraso registrado en el proceso principal fue 55 ms, excluidas las capturas.

Instalador local sin firma en `app/dist/windows-vocalia/Solfy-y-Vocalia-1.2.0-dev.7.exe`, SHA-256 `5E127E555592E9DD3DA6A3723711899A7744F4A145573D55139E315233AA0537`.
## Revisión independiente de dev.7

En 938f55c pasaron 101 pruebas de app, 37 de motor y el chequeo de 46 archivos. Escucha local de tres canciones y revisión de capturas en docs/REVISION-ASTRA.md. Las ocho respuestas grupales de A fuego lento son plausibles por frase. Gitana 30,41–33,85 s constituye un contraejemplo para la selección automática de repaso. No inferir precisión general de estas muestras.

## 1.3 · Letra y notas en desarrollo

Reproducción local con `node app/scripts/medir-letra.mjs paquete.solfy [letra.txt]`. El TXT se alinea con las palabras del paquete. Sin TXT se evalúan las palabras ya guardadas. Orden de columnas por modo · normal palabras, normal sílabas, aprendizaje palabras, aprendizaje sílabas.

| Caso | Palabras | Por revisar | Palabras solo en el reloj por modo | Barras con 4+ elementos antes → ahora |
|---|---:|---:|---|---|
| Layla completa | 204 | 60 | 8 / 9 / 44 / 51 | 2 / 2 / 5 / 6 → 0 en todos |
| Layla revisada | 144 | 0 | 8 / 9 / 44 / 51 | 0 / 0 / 2 / 3 → 0 en todos |
| Hotel California completa | 342 | 5 | 60 / 63 / 155 / 163 | 2 / 2 / 16 / 18 → 0 en todos |
| Hotel California revisada | 342 | 0 | 60 / 63 / 157 / 165 | 2 / 2 / 16 / 18 → 0 en todos |

El reloj incluye también las palabras asociadas a barras. Una palabra sin barra puede compartir el tono de otra. Los recuentos son de asignación, no garantizan legibilidad ni sincronía. Las 60 de Layla son dos bloques repetidos sin suficiente respaldo. Se conservan para revisión. La comprobación en Electron con SOLFY_SMOKE_TEXT y SOLFY_SMOKE_TIME=143.2 pegó el texto, guardó, exportó, reimportó y reabrió la canción. Coincidieron el texto del área de entrada y el recuperado. Se comprobó el resaltado a 02:23. La primera captura mostraba una frase adelantada. Tras permitir saltos de estrofa completa, el resaltado corresponde a la entrada oída. Falta medir inicios con anotaciones independientes. No se modificó el detector de altura y no se atribuye una mejora de F1 a esta prueba.

## 1.3 · Reataques, pulso y evidencia de voz

**Decisión.** Mantener el motor anterior por defecto. En Biblioteca, «Repeticiones y pulso (experimental)» solo afecta a nuevos audios en PC. La opción busca valles de energía dentro de notas largas, descarta oscilaciones periódicas y colas débiles y ajusta entradas hasta 51 ms solo ante pulso concentrado. El texto pegado no crea notas. La variante que usa inicios de Whisper queda en el banco.

Reproducción local desde la raíz con el Python del motor. Ejecutar `scripts/bench_notes13.py --extract --words` y después `scripts/bench_notes13.py --extract --extra`. Omitir --extract si ya existen las curvas. DirectML, CREPE por lotes con centrado determinista, Whisper turbo local. No iniciar dos procesos GPU a la vez. Cambiar de modelo o corpus exige una caché nueva. No subir muestras, textos ni caché.

CSD, ocho grabaciones de una cantante en inglés y coreano. Promedio de las métricas por fragmento, emparejamiento uno a uno con mir_eval, inicio ±50 ms y altura ±50 cents sin exigir final. Cada fila usa exactamente el mismo audio en sus variantes. La columna base incluye corrección de afinación. El histórico de 53,06 % se reprodujo sin esa corrección. La prueba compara la segmentación con alturas fijadas, no separación de mezcla.

| Tramo por archivo | Notas | Base F1 | Energía F1 | Energía + Whisper F1 | Energía + pulso P / R / F1 |
|---|---:|---:|---:|---:|---:|
| 0–16 s, desarrollo | 242 | 53,70 | 60,05 | 60,26 | 64,29 / 62,17 / 62,74 |
| 24–56 s, primera reserva | 464 | 51,15 | 56,85 | 57,13 | 60,62 / 60,77 / 60,45 |
| 16–24 s, segunda reserva | 131 | 50,05 | 59,88 | — | 63,19 / 61,55 / 62,08 |
| 56–88 s o fin de archivo, segunda reserva | 252 | 54,17 | 58,61 | — | 61,02 / 59,49 / 59,70 |

Los 16 fragmentos adicionales promedian 52,11 → 60,89 (+8,78 puntos a partir de las filas redondeadas). En total pasaron de 178 a 219 aciertos, con 349 y 397 predicciones respectivamente. Por ello hay 7 falsos positivos más aunque sube la precisión. Un tramo solo tiene tres notas. No generalizar a cantantes nuevos. La reserva inicial se consultó antes de proponer el pulso. La segunda se midió después de fijar el algoritmo. Tras añadir el veto de eco se repitió el banco sin cambio en estos resultados. Faltan una reserva externa y la evaluación ciega.

En 24–56 s las repeticiones acertadas pasan de 37/154 a 80/154. El apoyo de Whisper sin pulso solo suma 0,28 puntos frente a energía y empeora dos fragmentos. Este ensayo usa inicios de palabra automáticos, no evalúa el beneficio de una letra correcta aportada por el usuario.

### Diagnóstico para un salto mayor

Antes del ajuste al pulso, con 464 notas, se obtuvieron 271 pares a 50 ms, 360 a 100 ms y 379 a 150 ms sin variar la altura. Con 50 ms y 150 cents se obtuvieron 297. Son análisis de sensibilidad. Mantener ±50 ms y ±50 cents para aprobar. Priorizar un estimador de ataques que distinga consonante, vocal, transición y eco, contrastando el pulso del acompañamiento con el de la voz. Medir expresividad y síncopa por separado. Comparar el alineamiento fonético local con Whisper y reglas, sin imponer una sílaba por nota. Para dúos, evaluar varias curvas simultáneas con seguimiento por continuidad y opción de abstenerse. Replantear el separador solo si el mismo detector gana claramente sobre voz limpia frente al stem.

### Controles de mezcla aportados por el usuario

Escucha dirigida de cuatro extractos de 20 s antes de consultar las guías. Control aproximado sobre la curva guardada a 20 ms y voz OGG, distinto del banco de 10 ms. En 14 huecos marcados a oído se contaron inicios, no notas de referencia. No usar estos recuentos como F1.

| Inicio en la fuente | Notas base → candidata | Entradas en huecos base → candidata | Observación |
|---|---:|---:|---|
| A fuego lento en vivo 95 s | 61 → 65 | 4 → 5 | A 112,31 s hay una reentrada junto al límite. La etiqueta de silencio es dudosa. |
| Juanes y Mon Laferte 85 s | 60 → 63 | 1 → 1 | Hay intervenciones habladas y turnos cortos. No asumir coro. |
| La cura 65 s | 56 → 59 | 3 → 3 | A 66,81 s se oye una cola vocal. El veto quitó un corte adicional. |
| Mr. Roboto 95 s | 42 → 43 | 1 → 1 | Comprobar la articulación próxima a 113,25 s. |

No se cumplió la reducción de falsos positivos instrumentales. En Gitana siguen apareciendo notas de instrumento entre 30 y 34 s. Las cuatro extracciones terminaron. En La cura, DirectML informó 887A0006 con otra inferencia simultánea y pasó a CPU (179,1 s, pico 2143 MiB). La concurrencia es una hipótesis, no una causa comprobada. Repetir en serie antes de comparar rendimiento. La comprobación de estos extractos no reemplaza las 30 comparaciones ciegas ni una anotación humana de tiempos.
## Letra previa y ataques de nota

Se comparó la misma curva tonal y el mismo detector con reataque y pulso en 32 ventanas de ocho canciones del banco CSD local. Son 1.089 notas de referencia, mezcla de inglés y coreano y voz aislada. La transcripción y los tiempos estimados se calcularon con Whisper turbo int8, tres hilos y sin conexión. En el tercer modo el texto sin tiempos reforzó frases con tres coincidencias exactas como mínimo. Solo se admitieron nuevos cortes respaldados por un valle acústico. Las anotaciones de notas entraron exclusivamente en la medición.

| Ventanas (s) | Sin letra P / R / F1 | Whisper P / R / F1 | Letra previa P / R / F1 |
|---|---|---|---|
| 0–16 | 64,29 / 62,17 / 62,74 | 64,04 / 62,17 / 62,63 | 64,29 / 62,17 / 62,74 |
| 16–24 | 63,19 / 61,55 / 62,08 | 62,91 / 62,07 / 62,25 | 63,19 / 61,55 / 62,08 |
| 24–56 | 60,62 / 60,77 / 60,45 | 60,63 / 61,32 / 60,73 | 60,62 / 60,77 / 60,45 |
| 56–88 | 61,02 / 59,49 / 59,70 | 60,93 / 59,76 / 59,81 | 61,13 / 59,76 / 59,90 |

Tolerancias de ±50 ms y ±50 cents. Promedio macro F1 61,24 sin letra, 61,36 con Whisper y 61,29 con letra previa. La letra previa suma un acierto y una nota estimada. Whisper suma cinco aciertos y nueve notas estimadas. Los tiempos acumulados fueron 953 s de Whisper y 780 s adicionales de alineación. En 23 inicios de palabra coreanos emparejables en ambos modos, las medianas por ventana de la letra previa estuvieron entre 141 y 278 ms. La muestra de palabras compartidas favorece los casos fáciles y no mide cobertura de sílabas. Las anotaciones inglesas usan fonemas y requieren su propio mapeo.

La variante ligera que usa la letra para confirmar tiempos ya calculados por Whisper añadió menos de 0,1 s al banco y quedó en 61,19 F1. Sumó un acierto y cuatro notas estimadas. La coincidencia textual por sí sola no aporta evidencia suficiente para mover ataques.

Decisión. Conservar el detector actual. El ensayo no acredita reducción de notas falsas en instrumentales ni recuperación de melismas. Para un salto grande, separar evidencia de voz e instrumento y localizar ataques silábicos con ventanas acústicas cortas, usando el texto solo allí donde concuerda con el audio. Repetir con ejemplos anotados de salsa, acústico y dúos.

Reproducción local con `engine/.venv/Scripts/python.exe scripts/bench_lyrics13.py --extract`. Omitir `--extract` si ya están las pistas del ensayo en `eval/cache/lyrics13`.

## Dos alturas en mezclas controladas

Se mezclaron cuatro pares de fragmentos anotados de CSD y se probó la función de Dos alturas en ventanas de 260 ms. Medimos solo ventanas alejadas de transiciones. El acierto exige las dos alturas MIDI exactas, sin asignar identidad a un cantante.

| Mezcla | Ventanas con dos alturas de referencia | Pares propuestos | Pares exactos |
|---|---:|---:|---:|
| Voces al mismo nivel RMS | 65 | 29 | 28 |
| Segunda voz aproximadamente 7 dB más baja | 65 | 22 | 22 |

En 213 ventanas de control con una pista de voz no se propuso ningún par. De las 65 ventanas con dos voces, 17 tienen intervalos que el método actual excluye por diseño, incluidos unísonos y octavas. El banco no representa un dúo grabado en la misma sala. La detección sirve para ofrecer candidatos en el editor. Para automatizar el seguimiento haría falta cubrir esos intervalos, medir errores de asignación al cruzarse ambas voces y probar con instrumentos. Reproducción con `engine/.venv/Scripts/python.exe scripts/bench_duet13.py`.

### Cribado de notas instrumentales

Se comparó la energía y la similitud espectral cerca de los cinco primeros armónicos entre la voz aislada y el acompañamiento, en ventanas de 55 ms. En el tramo instrumental de Gitana (30–40 s), tres de las cuatro notas falsas eran de 30 a 39 dB más fuertes en la pista etiquetada como voz. Su similitud se solapó con notas de los controles de Botas del charro (56–63 s) y A fuego lento (151–163 s). Tampoco una regla de similitud alta es suficiente. El intervalo de A fuego lento cerca de 160,94 s da 0,88 y aún necesita verificación perceptiva. Se descarta este filtro como criterio automático de borrado. Los tres tramos sirven para probar un detector que sí distinga timbres.
## 1.3 · Identidad vocal por timbre

`scripts/bench_voices13.py` compara agrupamiento de dos timbres y clasificación con dos ejemplos de voz. Usa descriptores espectrales de 80 ms, sin frecuencia fundamental como variable de identidad. En el agrupamiento, los ejemplos solo fijan la correspondencia entre etiquetas y voces para medir. En el método guiado, los ejemplos sí intervienen en la asignación. Los turnos reservados quedan fuera de esos ejemplos.

Cuatro pares de CSD. Turnos alternados con voces grabadas por separado, mezclas a nivel similar y con la segunda voz a 0,45 de amplitud, y controles de una sola voz con dos ejemplos del mismo cantante. Umbrales estándar y estricto. Se exige un mínimo de tres votos de timbre compatibles para emitir una etiqueta por segundo. Las cifras miden identidad, no aciertos de notas ni calidad de los stems.

| Método | Turnos alternados correctos / asignados | Cobertura de alternados | F1 macro de identidad | Abstención en mezclas | Falsa voz 2 en solista |
|---|---:|---:|---:|---:|---:|
| Agrupamiento estándar | 22/40 | 40/49 | 48,6 % | 7/32 | 10/23 |
| Agrupamiento estricto | 9/15 | 15/49 | 28,0 % | 25/32 | 5/23 |
| Dos ejemplos estándar | 25/34 | 34/49 | 60,2 % | 21/32 | 4/23 |
| Dos ejemplos estricto | 1/1 | 1/49 | 3,7 % | 32/32 | 0/23 |

- **Amárrame.** Con ejemplos de 11–13 y 40–43 s, el método guiado estándar asignó bien 2/6 segundos reservados, se abstuvo en los otros cuatro y se abstuvo en 4/4 segundos de superposición anotada. El agrupamiento asignó uno de los seis segundos solistas correctamente y etiquetó tres de cuatro segundos superpuestos. Al invertir el conjunto de ejemplos, la ventana 86–89 s solo aportó cinco cuadros de nota útiles y el método guiado se abstuvo. Por sí sola, esta ventana no prueba una confusión de timbre.
- **A fuego lento.** El control original de 158–162 s incluía el final del coro. Con referencias corregidas de 159–160,5 y 160,5–162 s, el agrupamiento atribuyó un segundo del conjunto de 188–190 s a una sola persona. Las dos variantes guiadas se abstuvieron en ambos segundos. El control instrumental inicial quedó sin etiqueta.
- **Revisión auditiva.** En Amárrame, 90–95 s da 32 cuadros útiles frente a cinco en 86–89 s. Usando 123–126 y 90–95 como referencias, el método guiado acertó 4/5 segundos solistas y atribuyó a una sola persona los cuatro segundos de superposición. Al invertir referencias y prueba acertó 3/8 y se abstuvo en los cuatro segundos superpuestos. Es un contraste exploratorio. La tabla CSD se mantiene independiente. Se corrigió el conteo estricto con la diagonal de la matriz (5 + 4 aciertos).
- **Tiempo local del ensayo inicial.** 6,68 s para los cuatro pares CSD y los dos stems de canciones, con dos hilos de OpenBLAS. Incluye decodificación y cálculo de matrices. No mide separación ni transcripción.

**Decisión para la 1.3.** La asignación por timbre permanece en evaluación. El mejor F1 observado fue 60,2 % y una de cada seis ventanas del control solista recibió una segunda voz con esa configuración. El modo estricto casi elimina la cobertura. Se conservan el editor y las exportaciones manuales por voz. Volver a evaluar una representación de identidad específica para canto, con licencia libre, uso local y varios ejemplos independientes por cantante. Propuesta de aceptación en material reservado: ≥90 % de precisión entre asignaciones, ≥50 % de cobertura en turnos solistas, ≥80 % de abstención en superposiciones que no se puedan descomponer y ≤5 % de falsas segundas voces en solistas.
