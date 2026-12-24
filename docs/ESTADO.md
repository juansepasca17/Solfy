# Estado de Solfy y Vocalia · 23 de diciembre de 2026

## Edición y letras 1.2.2

Windows pregunta por la letra al elegir o arrastrar un solo audio. La pregunta se puede desactivar y las colas de varios archivos siguen sin interrupciones. Pegar texto activa la transcripción local y guarda un borrador. Al terminar el análisis, antes de guardar el MIDI, Solfy compara el texto con los tiempos de la voz. Si hay posibles repeticiones sobrantes o muy pocas coincidencias, conserva la transcripción y avisa. En Pegar letra se puede recuperar el borrador y revisar la propuesta antes de reemplazar la letra.

En PC y Android, Voces → Revisar tramos sin letra propone intervalos con notas. Oír permite comprobarlos antes de Excluir → Aplicar. Restaurar recupera el tramo. Los candidatos no se eliminan del MIDI y pueden incluir improvisaciones. La referencia no cambia la extracción de tono.

Elige palabras o sílabas antes de abrir Editar notas. Selecciona una barra, pulsa Editar letra o usa las flechas para el tono y guarda. El editor muestra todas las voces temporalmente para evitar sobrescribir las notas ocultas. Una corrección de tono conserva los tiempos de la letra.

## Entrega local 1.2.0

La instalación de Windows pasó de dev.7 a 1.2.0. Se conservaron la identidad propia y el acceso directo. El código del instalador coincide con la configuración de app/electron-vocalia.cjs usando SOLFY_FROZEN_ENGINE=../eval/cache/nsis-engine-check/dist/solfy-engine. El APK de distribución tiene versión 10200 y firma verificada. La [guía de uso](ENTREGA-1.2.0.md) explica el calentamiento, las rutinas y cómo excluir un fragmento instrumental. Estas funciones sustituyen el estado de diseño descrito en la auditoría anterior. La entrega es local y no modifica las publicaciones del repositorio.

Rama codex/solfy-motor. Vista previa conjunta de Solfy y Vocalia para Windows y Android. El plan maestro privado sigue en docs/PLAN-MAESTRO-Solfy-Vocalia.md. Consultar el [orden de fases](PLAN-EJECUCION.md) y las [mediciones](../eval/RESULTADOS.md). Las secciones fechadas conservan el recorrido histórico.

## Qué se puede probar

1. Abrir **Solfy y Vocalia** desde su acceso directo de Windows o instalar `eval/cache/android-pulso/Solfy-Vista-Previa-Android.apk` e importar una copia .solfy. La práctica abre en Solfy.
2. Activar Tu turno, cantar varias frases con auriculares y detener la sesión. Revisar afinación, cobertura, estabilidad, entradas aproximadas y posible vibrato en el informe. Ajustes permite desactivarlo.
3. Usar Comparar con el cantante desde el resultado para alternar ambos audios y estudiar las curvas de tono. La toma está en memoria hasta que se guarda. Para repasar, abrir el fragmento que propone Vocalia y volver a la canción.
4. En Vocalia, abrir Mi ruta para una sesión de 5 o 12 minutos, Juegos para probar El impostor o Laboratorio para probar nota sostenida y armónicos. En Explorar → Cuatro pulsos, escuchar la demo, cantar «ta» y probar la variante con una pausa.

## Trabajo y evidencia

- Se recuperó Python 3.11.14 para el entorno local. Se priorizó el coste medido en la detección y la alineación de letra. Bun y la migración a TypeScript quedan pendientes de una ventaja medible frente al empaquetado actual.
- Procesamiento por bloques con contexto en CPU y DirectML, energía por lotes y detección en vivo optimizada. Dos pasadas completas de Gitana. Comparación local de tonos y escucha de dos fragmentos en el chat por autorización del usuario. Los archivos privados permanecen fuera de Git. La aplicación no incluye un servicio de envío de audio.
- 61 pruebas de la app, revisión de 34 archivos y 29 pruebas del motor superadas. Desde app usar npm test y npm run check. Desde la raíz ejecutar engine/.venv/Scripts/python.exe -m pytest engine/tests -q.
- Prueba de interfaz en perfil aislado con dispositivo simulado y salida silenciada. Búsqueda simulada, LRC, deshacer, zoom, palabras y sílabas, cuenta atrás, partitura, mezclas, editor, grabación, reproducción, exportación y borrado. Transposición de 440 a 879 Hz al subir una octava. Bloqueo máximo observado del proceso principal de 20 ms en la última pasada. Quedan pendientes el navegador externo y el portapapeles real.
- El motor empaquetado completó el MP3 sintético pero registró errores 0xc0000008 al consultar la memoria. Corregida la anchura del identificador del proceso de Windows y añadida prueba. Descartar la compilación dev.1.
- El evaluador de nota sostenida está probado de forma aislada. Aún no tiene interfaz. Tampoco está activo el decodificador experimental.

## Siguiente trabajo

Completar las pruebas físicas y revisar los casos de escucha agrupados para Astra. Usar la referencia del piano roll y los recuentos del plan para medir el rediseño.

## Entrega local de Windows y Android

- **Solfy y Vocalia 1.2.0-dev.7** quedó instalada para el usuario con acceso directo en el escritorio y perfil propio. El instalador local de Windows está en `app/dist/windows-vocalia/Solfy-y-Vocalia-1.2.0-dev.7.exe`. Se probaron Gitana y Cuatro pulsos desde el ejecutable instalado con perfiles separados. Esta edición cierra el trabajo de la semana.
- Windows dev.5 se instaló y actualizó a dev.6 con una identidad separada y una ruta corta. La copia de la biblioteca y el historial conservó los archivos comprobados. El programa instalado completó el recorrido de Gitana con informe, comparación, edición y tomas. El desinstalador de la compilación anterior falló con la carpeta profunda de la primera prueba. El nuevo empaquetado del motor elimina herramientas de ONNX Runtime ajenas a la inferencia y reduce la ruta máxima en esa carpeta de 264 a 259 caracteres.
- El APK de depuración de Android conserva el perfil en la reinstalación y mantiene el permiso de micrófono. La identidad de la edición de prueba es `io.github.juansepasca17.solfy.preview`. El emulador comprobó Gitana, reproducción, cierre de Más controles con Atrás, ruta, juego, laboratorio con una señal de 440 Hz, almacenamiento del informe y acceso a la comparación. Quedan el micrófono físico y el consumo.
- El informe se calcula localmente contra la guía. Da prioridad a las lecturas claras, omite entradas si hubo saltos y oculta la dinámica si la ganancia automática impide interpretarla. La oscilación detectada se presenta como posible vibrato. Las mediciones individuales entran al Historial y al CSV como resúmenes.

## Comprobación de la compilación local

La repetición con el motor corregido y el MP3 sintético terminó en CPU en 98,8 s, con 32 notas y sin excepciones en el registro de memoria. Coincide el SHA-256 del motor probado con el de la carpeta empaquetada. Esta prueba se ejecutó sin transcripción y durante la compresión del instalador. Para probar en Windows usar Solfy-Setup-1.1.0-dev.2.exe, compilación de desarrollo sin firma. El instalador se genera con la versión sobreescrita solo para la prueba local, conservando el número de versión del proyecto.

## Seguimiento de fases 1 y 1B · 22 de diciembre de 2026

Base db2242c. Se probaron dos canciones completas adicionales con el motor dev.2. Ambas se exportaron con voz e instrumental y se reimportaron en perfiles temporales. Ver tabla, escucha, limitaciones y comandos en [RESULTADOS](../eval/RESULTADOS.md). Los archivos quedan en eval/cache. No se actualizó el instalador.

- scoring.js y practice.js comparten la compensación temporal con las pruebas. nota-sostenida.js emplea el puntaje de Solfy y conserva la distinción entre silencio y captura incompleta. Prueba de dos segundos a 44,1 y 48 kHz desde el detector, con nota correcta, baja, octava y silencio. Desfase de 60, 180 y 320 ms a velocidades 0,5, 1 y 1,25 dentro del margen de dos puntos con compensación. El primer control con signo invertido se quedaba sin muestras al inicio. Se amplió la señal de prueba antes y después del intervalo.
- npm test 65 aprobadas, npm run check 34 archivos, pytest engine/tests 30 aprobadas. Se añadieron verify-package.js, bench_shift.py y revisión de intervalos en eval.py. El detector experimental y los avisos de letra siguen fuera de la interfaz.
- Pendiente contrastar contra anotaciones independientes, validar micrófono y latencia física, completar medición de recursos y probar interfaz de nota individual. Siguiente paso de letra, presentar los intervalos para escuchar y corregir voluntariamente sin modificar el original.

## Revisión de entradas en la interfaz · Fase 1B

Práctica → Pegar letra → Revisar entradas. El botón aparece si hay avisos. Se emplean los tiempos de las notas normales, incluso en modo aprendizaje. El diálogo permite escuchar la voz separada desde 650 ms antes del inicio elegido, editar el tiempo y usar una sugerencia solo cuando cabe en la palabra. Guardar modifica una entrada. En Pegar letra se puede deshacer el último cambio antes de cambiar de canción. No se rectifica la transcripción automáticamente.

Pruebas en perfiles aislados con SOLFY_SMOKE_REVIEW igual al número de avisos esperado. A fuego lento dio 5 avisos, se navegó entre ellos y se probó un ajuste manual de 0,08 a 0,09 s exclusivamente como prueba de guardado. Botas del charro dio 1 aviso y se probó la sugerencia de 60,14 a 61,35 s. En ambos casos se comprobó el reloj del audio silenciado, el contenido guardado y la restauración exacta de la letra. Captura de pantalla revisada. 66 pruebas de la aplicación y 30 del motor aprobadas, revisión de 34 archivos correcta.

Prueba local de desarrollo con eval/cache/Probar-Solfy.cmd y dos paquetes importados en eval/cache/revision-local. El lanzador depende de este directorio del proyecto. No sustituye la instalación habitual. El instalador dev.2 no incluye esta interfaz. Pendiente escuchar con salida física y validar en Android, comprobar sincronía de frases completas y medir precisión de los avisos en canciones reservadas.

## Núcleo matemático y acústico · experimento en curso

Se añadió el prototipo dsp/yin.rs y se amplió app/scripts/bench-pitch.js. Ver [protocolo y umbral de decisión](../dsp/README.md). La aplicación conserva el detector JS activo. Las 66 pruebas JS pasaron y la revisión de sintaxis de 34 archivos y del comparador nuevo fue satisfactoria. Control JS contra JS en Botas del charro a 48 kHz, 8 629 lecturas iguales por pasada. Ninguna medición de WASM todavía.

Bloqueo. El equipo no tiene rustc ni rustup en el PATH. La revisión de instalación aislada de Rust agotó dos veces el tiempo antes de ejecutar el comando. Pendiente autorización para instalar el compilador y el destino wasm32-unknown-unknown bajo eval/cache/rust, sin modificar el PATH permanente. Después compilar y comparar las tres canciones a 44,1 y 48 kHz. No incluir binarios ni audios en Git.

## Rust instalado y comparación terminada · 22 de diciembre de 2026

Resuelto el bloqueo de descarga. Rustup 1.29.3 con hash verificado por WinGet, Rust 1.100.1 estable y wasm32-unknown-unknown instalados en eval/cache/rust. Invocación local, sin añadir Rust al PATH permanente. La primera descarga sin versión fijada no se ejecutó. No borrar eval/cache/rust si se quiere conservar el compilador.

Ejecutadas las tres variantes de dsp/compare.ps1, con informes locales en eval/cache. Ver [resultados](../eval/RESULTADOS.md), [instrucciones](../dsp/README.md) y [orden de ejecución](PLAN-EJECUCION.md). Candidato yin4.wasm con ahorro de 29,77 a 31,32 % en el banco frente al detector vigente. Solfy sigue usando JS. Próxima prueba de fase 1, cargar el módulo solo al activar el detector de desarrollo en Electron, comprobar recuperación a JS, inicio, tiempo por bloque, pérdidas, uso de memoria y latencia. Reservar pruebas físicas de PC y Android antes de cualquier cambio predeterminado.

## Primera integración de Rust, nota de dos segundos y letra

La opción experimental de Windows está en Ajustes. El módulo WASM local se carga bajo demanda al activar el micrófono con esa opción. JavaScript sigue por defecto y funciona como alternativa. El ejercicio de nota permite elegir el objetivo, oír el piano, comprobar el nivel, observar la desviación y consultar centro, dispersión y cobertura. Al salir se liberan los recursos. Se puede guardar un borrador de letra privado de Windows por canción y recuperar los saltos de línea sincronizados.

Pruebas en perfiles aislados. 69 pruebas JS y comprobación de 35 archivos. Gitana completó el recorrido de práctica, partitura, mezcla, letra LRC, edición y tomas. Bloqueo máximo registrado de 15 ms. Ver RESULTADOS para los límites del ensayo de voz y la comparación de tres detectores. Pendientes el micrófono físico, mediciones de consumo, referencias musicales independientes y Android. Conservar la versión independiente de Solfy antes de ampliar la interfaz.

## Primera conexión de Solfy y Vocalia en Windows

El instalador de Solfy independiente 1.1.0-dev.3 se generó localmente sin firma, revisión e532d1c. SHA-256 96AE37B165F1880908A5B33E3D436F0B9C9837B211C61442924D84100162F576. Se comprobó el núcleo y los tres archivos de captura en el app.asar. Pendiente instalación en equipo limpio. La optimización posterior de pico, Vocalia y CSV solo pertenecen a la siguiente compilación.

La copia de desarrollo incluye carga diferida de Vocalia, ruta, doce ejercicios con variantes, exploración libre, laboratorio inicial, registro de 300 intentos locales, recomendación de frase voluntaria y exportación CSV de Solfy. El aviso descarta señal insuficiente, no modifica el objetivo y puede desactivarse. Revisión de la frase pendiente de validar con una persona. Las prácticas con silencios comprueban ausencia de tono claro, sin puntuar precisión temporal fina. Los ejercicios son motivos originales aún sin revisión docente. Queda ampliar juegos, piezas completas, personalización y catálogo avanzado.

Prueba de interfaz con copia de Botas del charro y audio simulado. Resultado de La4 sobre La4-Si4 de 50 puntos, una nota acertada de dos. La4 sostenida dio 100 en la segunda prueba de integración. Regreso al segundo 58,59 de la recomendación y CSV verificado en perfil temporal. Pruebas automáticas de lecciones y variantes a tres alturas, saltos de señal y silencio correctas.

## Windows 1.2.0-dev.1

Instalador local sin firma de 1 278 010 264 bytes. SHA-256 E617A829FC87144BF4941E2893319095567611340ABED6561D6A22494570C866. Verificados ocho archivos del paquete frente al código fuente. Comparación en Historial → Mis tomas con alternancia de audio, altura relativa y ajuste temporal opcional. Fragmentos de hasta ocho segundos. Revisar los tiempos manualmente después de pausas, saltos y cambios de velocidad. El laboratorio describe la oscilación de una nota y la variación del nivel si la ganancia automática consta desactivada. No deduce la técnica respiratoria. 79 pruebas de aplicación y 30 del motor. Sigue pendiente instalar en Windows limpio.

## Windows 1.2.0-dev.3 · Turnos y repaso

Se recomienda esta vista previa frente a dev.2. El análisis de coros se basa en la pista de voz y funciona sin letra. Instalador local sin firma de 1 278 016 004 bytes, SHA-256 D8EC0246106F3506EA208D34A2E3A15B95C57D3A031E2E2234534C33E0CF2740. Comparados 19 archivos del paquete con los fuentes. El lanzador local de pruebas usa un perfil aislado con tres canciones. No se ha modificado la instalación habitual. Los instaladores de desarrollo comparten identidad con la app de escritorio.

- Práctica → Voces permite mantener ambas partes, cantar la principal o el coro. Con «Descansar en estos tramos» se oyen las respuestas y solo se puntúa al solista. El MIDI original se conserva. Se guarda la elección local por canción. En Historial y en el CSV queda indicado el rol y el intento se considera parcial si se filtraron notas.
- La detección es experimental y se puede desactivar en Ajustes. Se analiza al abrir en PC si hay voz separada y la duración no supera diez minutos. Se omiten archivos mayores de 48 MB de voz. La pregunta aparece si hay varias propuestas y aún no se ha empezado a cantar. Si se comenzó a reproducir, abrir Voces para revisar lo detectado. Siempre se puede marcar a mano con A y B. No separa cantantes simultáneos.
- El repaso voluntario ofrece la frase con voz original o piano y un ejercicio pausado de hasta tres notas con indicaciones de altura. Se conserva el registro en Laboratorio. El usuario decide si repetir. No se deduce cantidad de aire a partir de afinación.
- Verificación local con 86 pruebas JS, comprobación de 43 archivos y 30 pruebas Python. Escucha de la pista separada de A fuego lento y pruebas en perfiles aislados. Ver eval/RESULTADOS.md.
- Pendientes independientes del instalador local: medir con más voces anotadas, comprobar audio físico y latencia real, ampliar las unidades didácticas, verificar la instalación en limpio y completar Android antes del rediseño de la fase 10.

## Reanudación · motor antes de los nuevos formatos

Leer [CONTINUIDAD.md](CONTINUIDAD.md). En fuentes, después de 1.2.0-dev.3, se redujo la memoria temporal de escritura de pistas y pasaron 32 pruebas del motor. El instalador anterior no contiene esta última optimización. Se añadió la fase 1C en ambos planes. La fase 1B sigue en validación.

### Motor y formatos en Windows

- El motor registra los tiempos individuales de tono y letra cuando se solapan, el tiempo de CPU y el pico residente en Windows. Se comprobó el ahorro de memoria de escritura con la pista vocal completa de Gitana. La comparación de Viterbi por lote o por bloque conserva el método de producción. Los resultados y sus límites quedan en [RESULTADOS.md](../eval/RESULTADOS.md).
- La importación local admite MP3, M4A con AAC o ALAC, Opus, Ogg Vorbis u Opus, WAV PCM y FLAC. Límite de 15 min, 60 MiB por archivo comprimido y 256 MiB para WAV y FLAC. El paquete .solfy mantiene la estructura vigente.
- La cola se puede pausar después del trabajo activo, reanudar, priorizar y recuperar al arrancar. La recuperación vuelve a empezar el análisis de un archivo interrumpido. Se puede elegir CPU o GPU por archivo pendiente. El perfil Ahorro reduce hilos de CPU y el lote de tono en DirectML. Equilibrado conserva los valores previos. Rendimiento permite más hilos de CPU. Se conserva un trabajo a la vez mientras se mide el rendimiento y la memoria de la ejecución simultánea.
- Prueba de Electron en un perfil nuevo. El lote contenía una ruta inválida, un M4A dañado, un AAC válido y un Opus válido. Se comprobó pausa, prioridad, fallo aislado, apertura y exportación de los dos archivos procesados. Gitana pasó la prueba de humo de letras, práctica, partitura y tomas. 89 pruebas de la app y 35 del motor. [Escuchas pendientes para Astra](REVISION-ASTRA.md).

### Instalador local 1.2.0-dev.4

`app/dist/fase1c/Solfy-Setup-1.2.0-dev.4.exe`, revisión de aplicación cfc5009. Instalador Windows x64 sin firma de 1 278 022 112 bytes. SHA-256 `2EC4B33A4C138E09544B661A258BE9F671B719ADC8DB821F9D10B441D8BCDCF9`. Siete archivos de interfaz e integración verificados contra el asar. El ejecutable congelado completó el M4A AAC con Whisper y CPU limitada a dos hilos, y Opus con DirectML. Queda pendiente la instalación y actualización en un perfil limpio con Windows.

El perfil temporal de Electron procesó la mezcla de prueba de Gitana de 6:54, transcribió la letra y exportó el paquete. Pasaron reproducción, mezclas, partitura, edición de notas, historial y tomas con micrófono simulado. El mayor retraso observado del proceso principal fue 57 ms con las capturas excluidas.

### Fuentes posteriores a dev.4

Ajustes tiene controles independientes de CPU y GPU para las próximas canciones. CPU ofrece Silencioso, Medio, Automático y Máximo. Se conserva la elección de CPU guardada. GPU inicia en Medio y ofrece Silencioso y Máximo. Los perfiles moderados espaciaron las llamadas a DirectML en la prueba, manteniendo las frecuencias y periodicidades. El control actúa dentro de Solfy. La velocidad del ventilador depende del equipo y se debe comprobar físicamente.

Vocalia incorpora 18 ejercicios distribuidos en diez unidades. Juegos incluye El impostor, El coro perdido y Duelo de soneros. La ronda de oído permite corregir la nota cantando de forma opcional. La armonía conserva una referencia separada y el duelo puntúa la presencia de voz y las pausas dentro de cada pulso. La prueba de Electron comprobó la respuesta y la corrección del primer juego, y abrió los ejercicios de armonía e improvisación. Pasaron 93 pruebas de la aplicación y 37 del motor. Queda la revisión auditiva y didáctica de estos ejemplos. Estos cambios se pueden abrir con `eval/cache/Probar-Solfy.cmd`. El instalador dev.4 corresponde a la compilación anterior.
## Auditoría de dev.7 por Astra

Vista previa utilizable. Antes de validar el entrenador, revisar la recomendación instrumental de Gitana, el nombre de la métrica de error y la visualización de curvas en Android. Evidencias y criterios en REVISION-ASTRA.md. Los tres bloques de rutina siguen en diseño.
