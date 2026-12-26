# Relevo de Solfy y Vocalia

Siguiente trabajo previsto tras la 1.2.2 instalada: [Plan 1.3 y prueba de Layla](PLAN-1.3.md). En ejecución. Consultar primero docs/RELEVO.md con ./scripts/foco.ps1 inicio.

## Entrega local 1.2.0

Consultar primero [ENTREGA-1.2.0.md](ENTREGA-1.2.0.md). En Windows se actualizó la edición conjunta, con perfiles de prueba separados. Los dos instaladores y las sumas están en app/dist/windows-120. Las rutinas son locales y el curso abre YouTube exclusivamente al elegir una clase. Las referencias a dev.7 de abajo describen la base anterior. Quedan las comprobaciones físicas y didácticas. No publicar sin encargo actual.

Empieza aquí. Trabaja en español en la rama local codex/solfy-motor. El usuario quiere ejecución autónoma por fases y ahorrar cuota. Lee solo las secciones necesarias de PLAN-EJECUCION.md, ESTADO.md y ../eval/RESULTADOS.md. El plan maestro local PLAN-MAESTRO-Solfy-Vocalia.md contiene información privada y debe quedar sin seguimiento. No hace falta releer el chat.

Sol lleva la implementación. Agrupa las comprobaciones que requieran escuchar audio o revisar video en [REVISION-ASTRA.md](REVISION-ASTRA.md), con archivos locales, tramos y decisiones. El usuario cambiará a Astra para esa revisión y volverá a Sol para ejecutar los cambios.

## Próximo trabajo concreto

1. Cerrar la validación física de Windows y Android. La actualización dev.5 a dev.6 pasó en una identidad separada, con ruta corta y un perfil de prueba que conservó voz e historial. El desinstalador anterior falló en la carpeta que superaba los 259 caracteres. El motor congelado más reciente omite archivos ajenos a inferencia y pasó CPU y DirectML. Quedan micrófono real, latencia, consumo y sesiones largas.
2. Revisar con Astra las lecciones de pulso, la comparación vocal y los límites de los coros siguiendo [REVISION-ASTRA.md](REVISION-ASTRA.md). El plan de ejecución incluye los recorridos y una captura nativa de referencia para el rediseño general de fase 10. Solfy debe seguir abriendo en la biblioteca.
3. Para investigar nuevas mejoras del motor, conseguir voces anotadas variadas y marcas por palabra en español. Se conserva el decodificador actual. El banco de concurrencia y la medición de Ahorro sostenido quedan antes de habilitar dos análisis a la vez.

## Base probada y límites

- Windows y Android abren en Solfy. Vocalia bajo demanda, diez unidades, 18 ejercicios, sesiones guiadas de 5 y 12 minutos, tres miniaturas, repaso de hasta tres notas y laboratorio inicial. El informe tras cantar está activado por defecto y se puede desactivar. La comparación directa usa la toma en memoria y la voz separada si ambas están disponibles. Las tomas guardadas se comparan desde Historial en Windows. A fuego lento dio ocho sugerencias de respuesta en Electron. La detección de coros no distingue personas simultáneas. No inferir respiración ni patologías.
- Rust/WASM opcional con alternativa JS. Redujo 28,13–29,51 % el tiempo del cálculo YIN en banco con 80 838 lecturas idénticas. No es una mejora de toda la aplicación. Mantener Electron, JS y Python por ahora.
- En Windows, el instalador local sin firma es `app/dist/windows-vocalia/Solfy-y-Vocalia-1.2.0-dev.7.exe`. La edición de prueba usa una identidad propia. `eval/cache/Probar-Solfy.cmd` ejecuta las fuentes con un perfil de desarrollo que incluye copias de tres canciones. En Android, `eval/cache/android-pulso/Solfy-Vista-Previa-Android.apk` pasó el recorrido con Gitana, nota sostenida y pulso simulados. No publicar medios ni letras.
- Pruebas en PowerShell. Desde la raíz, `engine/.venv/Scripts/python.exe -m pytest engine/tests -q` (37). Desde `app`, `npm.cmd test` (105) y `npm.cmd run check` (48 archivos). Para Electron, usar `SOLFY_USERDATA` y `SOLFY_SMOKE_OUT` aislados, `SOLFY_SMOKE` con una copia .solfy y `SOLFY_SMOKE_COMPARE=1`. Para comprobar el ejercicio de ritmo, usar `SOLFY_SMOKE_PULSE=1`. Ejecutar `node_modules/.bin/electron.cmd . --mute-audio --use-fake-device-for-media-stream` con `--use-file-for-fake-audio-capture` apuntando a `eval/cache/nota440.wav` por ruta absoluta. En Android, `testDebugUnitTest assembleDebug` (9 pruebas) y `android/smoke-preview.mjs` sobre el puerto WebView del emulador aislado.
- Local salvo búsqueda voluntaria de letra y enlaces voluntarios del curso. Solo modelos libres. Sin usar micrófono real, publicar, modificar Solfly/, apagar PC ni activar créditos. No subir canciones, datos, modelos, claves ni instaladores a Git. Commits locales explícitos con correo 226408358+juansepasca17@users.noreply.github.com. Antes de cualquier push autorizado, fetch y merge, nunca force. Actualizar ESTADO.md y RESULTADOS.md en cada hito y mantener breve este relevo.
