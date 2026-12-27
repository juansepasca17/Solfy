# Solfy 1.3 · Guía de trabajo con contexto reducido

## Inicio en una consulta

Desde la raíz, usa `./scripts/foco.ps1 inicio letra` o cambia letra por otra rama de la tabla. Devuelve el relevo, la rama Git, el estado resumido y la ruta de trabajo. Sin tema muestra solo relevo y estado. Si el relevo basta, empieza directamente por el símbolo. No releas el historial del chat.

Rama Git de desarrollo al preparar esta guía · `codex/solfy-motor`. La referencia estable se consulta por etiqueta. Las ramas de abajo son áreas de trabajo. No cambies de rama Git al consultarlas.

## Árbol de consulta

Elige una fila. Lee solo el primer archivo pertinente. La flecha indica qué seguir si cambia el contrato. JS = app/renderer/js, LIB = app/lib, PY = engine/solfy_engine, KT = android/app/src/main/java/com/solfy/app. Pruebas de app bajo app/test, del motor en engine/tests. Los nombres de humo son sufijos de SOLFY_SMOKE_ en app/scripts/smoke.js.

| Rama | Entrada → dependencia | Verificación | Cierre |
|---|---|---|---|
| letra | JS/letra.js alinearLetra → JS/silabas.js letraPorNota | reloj.test.mjs, letra.test.mjs, silabas.test.mjs, medir-letra.mjs | Layla 143,76 s, 4 modos. Contar pendientes y pérdidas. |
| pantalla | JS/practice.js _lyricClock → app/renderer/index.html #lyric-clock | humo LYRIC_UI y REVIEW | Pegar, guardar, reabrir, comprobar línea y deshacer. |
| paquetes | LIB/package.js sanitizeJsonFile → LIB/library.js saveLyrics | package.test.js | Original idéntico, borrador privado, paquete antiguo válido. |
| editor | JS/editor.js _down y _move → JS/practice.js _setNotes | editor.test.mjs y silabas.test.mjs | Bordes, alta, borrado, límites, deshacer, reabrir. |
| voces | JS/editor.js assignVoice → JS/practice.js _practiceNotes → JS/chorus.js simultaneous | editor.test.mjs, scripts/bench_duet13.py, humo VOICES | Separar asignación manual, coros por tiempo y seguimiento automático. Reabrir y exportar una sola voz. |
| midi | LIB/midi.js → app/main.js | midi.test.js y exportación | Reimportar y contar notas ajenas a la voz elegida. |
| motor | PY/cli.py _run → PY/pitch.py o PY/notes.py | scripts/bench_lyrics13.py, test_pitch.py, test_notes.py | Comparar F1 ±50 ms y ±50 cents. Reusar curvas y tiempos guardados en los ensayos. |
| audio | PY/audio_io.py → LIB/engine-runner.js | test_audio_io.py, engine-runner.test.js, humo FORMATS | Cola, cancelación, formatos, límites CPU/GPU. |
| micro | JS/pitch-worklet.js → dsp/yin.rs o JS/mic.js | pitch.test.js, humo DSP | Paridad, silencio y latencia física por separado. |
| informe | JS/song-report.js → JS/compare-take.js | song-report.test.mjs, compare.test.mjs, humo COMPARE | Mediana absoluta, repaso, referencia vocal válida. |
| pulso | JS/pulse.js → JS/vocalia.js | pulse.test.mjs, humo PULSE | Distinguir prueba sintética de voz real con auriculares. |
| rutina | JS/routine-plan.js → JS/routines.js | routines.test.mjs, humo VOCALIA | Días, tiempos, descanso y guía sin micrófono. |
| juegos | JS/lessons.js → JS/vocalia.js | lessons.test.mjs, humo CURRICULUM o IMPOSTOR | Esperar título y repintado antes de capturar. |
| android | android/web/bridge.js → KT/Puente.kt, Biblioteca.kt o Paquete.kt | Gradle offline testDebugUnitTest y assembleDebug | Probar paquete en emulador. Anotar límites de micrófono. |
| astra | docs/REVISION-ASTRA.md casos 1–6 → eval/RESULTADOS.md | Gitana 30–40 s, A fuego lento 153–242 s, Botas 57,52–59,77 s | Escuchar antes de ver predicciones. Registrar segundos, evidencia y duda. |
| entrega | docs/PLAN-1.3.md §4 → eval/RESULTADOS.md | suite, humo, compatibilidad, métricas reservadas | Separar observado de pendiente. Sin publicar datos privados. |

## Ciclo por hito

1. Define una pregunta y una prueba de salida. Ejemplo · ¿una edición de la primera palabra borra las demás? Verificar con reloj.test.mjs.
2. Ubica el símbolo con `./scripts/foco.ps1 zona app/renderer/js/silabas.js corregirLetra -Cantidad 15`. Usa coincidencia literal específica. Identifica los 1–2 rangos por archivo y línea. No abras archivos completos ni hagas búsquedas globales.
3. Modifica una función o contrato. Si el archivo tiene 30 000 líneas, numera bloques por función o sección y guarda el próximo bloque. Consulta el segundo rango solo si hay dependencia o fallo concreto.
4. Agrupa cambios relacionados y ejecuta una prueba puntual al cerrar el bloque, por ejemplo `./scripts/foco.ps1 test app/test/reloj.test.mjs`. Adelántala si hay riesgo de pérdida de datos o un fallo que aislar. Reserva la suite completa para integraciones grandes y antes de publicar. Reutiliza resultados si el código, los datos y el entorno relevantes siguen iguales. Devuelve el cambio exacto, la prueba y el límite. Evita repetir código intacto o registros completos.
5. Al cerrar cada tarea sustituye docs/RELEVO.md por cinco líneas. Hazlo también antes de compactar o cambiar de modelo. Ciclo de Astra · tarea, prueba, relevo, compactación si procede. No dependas de un umbral automático de tokens.

## Bloc de notas de cinco líneas

- Cambio · archivo, símbolo y rango modificado.
- Prueba · comando corto, resultado y limitación.
- Pendiente · un caso reproducible.
- Siguiente · rama, archivo, símbolo o bloque numerado.
- Regla · decisión que evita repetir trabajo.

## Mantenimiento y comprobaciones

- Si la tabla basta, omite el mapa. Si falta una ruta, `./scripts/foco.ps1 mapa silabas.js` filtra docs/MAPA.md. Genera el índice local sin LLM con `./scripts/mapa-local.ps1` solo al cambiar la estructura. Objetivo de 200 líneas o menos.
- Para una línea conocida usa `./scripts/foco.ps1 bloque app/renderer/js/letra.js -Desde 81 -Cantidad 12`. Para varias coincidencias usa `buscar` con ruta y literal. No pegues minificados, binarios, audios ni letras en el relevo.
- Para los cuatro modos de letra ejecuta `node app/scripts/medir-letra.mjs ruta.solfy [texto.txt]`. Sin TXT mide la letra guardada. Devuelve totales, pendientes y palabras por canal. Falla con etiquetas de cuatro elementos o sin palabras.
- Si repites un diagnóstico, crea una prueba o script local parametrizado. Añade aquí el comando, entrada, salida esperada y prueba negativa. Conserva errores con código distinto de cero y limita el texto devuelto.
- Al retomar, verifica que una consulta y uno o dos rangos basten. Si falla, corrige la fila o el relevo. El mapa orienta y el símbolo actual manda. No atribuyas un porcentaje de ahorro sin medirlo.

## Cuándo cambiar de modelo

- Primero usa Astra para la incertidumbre que justifica su coste. Agrupa escuchas y capturas, aísla fallos, compara algoritmos con el mismo banco y decide los criterios antes de ver la reserva.
- Cuando el diagnóstico tenga evidencia, el criterio esté fijado y el siguiente paso sea reproducible con uno o dos rangos, avisa al usuario de inmediato. Indica si ya puede cambiar a Sol, Sonnet o Helium según disponibilidad, qué queda y qué prueba debe pasar. No cambies el modelo por tu cuenta ni asegures costes o capacidades sin comprobarlos.
- Para el relevo deja cinco líneas en docs/RELEVO.md. En la última anota «Cambio de modelo listo» o el bloqueo concreto. Ejemplo de aviso · «Ya puedes cambiar a Sol. Sigue con inicio editor y ejecuta test app/test/editor.test.mjs. Vuelve a Astra si la captura contradice los resultados».
- Delega tareas acotadas como añadir casos, conectar controles, corregir mensajes o repetir pruebas. Si aparece una regresión acústica, una decisión de arquitectura o una evaluación que el modelo actual no puede hacer, registra archivo, segundos y pregunta en docs/REVISION-ASTRA.md. Agrupa la revisión y evita repetir el análisis completo.
