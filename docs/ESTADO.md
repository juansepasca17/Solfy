# Estado de Solfy y Vocalia · 22 de diciembre de 2026

Rama codex/solfy-motor, base 7bf0721. Primer candidato de Solfy para Windows, previo a integrar Vocalia. El plan maestro privado sigue en docs/PLAN-MAESTRO-Solfy-Vocalia.md. Ver mediciones y limitaciones en [RESULTADOS](../eval/RESULTADOS.md).

## Qué se puede probar

1. En Práctica, abrir Buscar letra. Revisar y editar el título antes de abrir Google en el navegador del sistema. El buscador recibe la consulta al pulsar el botón. También se puede usar la aplicación sin red.
2. Volver, pulsar Pegar del portapapeles o usar Ctrl+V. Alternativamente abrir TXT o LRC. Revisar el resultado de Acomodar letra y probar deshacer antes de cambiar de canción. Para comparar conservar una copia de la canción original.
3. Reproducir con voz original y después con guía. Probar el cambio entre palabras y sílabas. Revisar especialmente la introducción y las notas cortas.
4. Con auriculares probar Tu turno y una toma corta, escucharla en Historial y comprobar la latencia percibida. Esta comprobación física sigue pendiente.

## Trabajo y evidencia

- Se recuperó Python 3.11.14 para el entorno local. Se priorizó el coste medido en la detección y la alineación de letra. Bun y la migración a TypeScript quedan pendientes de una ventaja medible frente al empaquetado actual.
- Procesamiento por bloques con contexto en CPU y DirectML, energía por lotes y detección en vivo optimizada. Dos pasadas completas de Gitana. Comparación local de tonos y escucha de dos fragmentos en el chat por autorización del usuario. Los archivos privados permanecen fuera de Git. La aplicación no incluye un servicio de envío de audio.
- 61 pruebas de la app, revisión de 34 archivos y 29 pruebas del motor superadas. Desde app usar npm test y npm run check. Desde la raíz ejecutar engine/.venv/Scripts/python.exe -m pytest engine/tests -q.
- Prueba de interfaz en perfil aislado con dispositivo simulado y salida silenciada. Búsqueda simulada, LRC, deshacer, zoom, palabras y sílabas, cuenta atrás, partitura, mezclas, editor, grabación, reproducción, exportación y borrado. Transposición de 440 a 879 Hz al subir una octava. Bloqueo máximo observado del proceso principal de 20 ms en la última pasada. Quedan pendientes el navegador externo y el portapapeles real.
- El motor empaquetado completó el MP3 sintético pero registró errores 0xc0000008 al consultar la memoria. Corregida la anchura del identificador del proceso de Windows y añadida prueba. Descartar la compilación dev.1.
- El evaluador de nota sostenida está probado de forma aislada. Aún no tiene interfaz. Tampoco está activo el decodificador experimental.

## Siguiente trabajo

Validar la instalación en un perfil limpio y el micrófono físico. Evaluar filtración instrumental con ejemplos de canto etiquetados y comparar el nuevo decodificador antes de adoptarlo. Repetir las escuchas con fragmentos breves cuando aporten evidencia. Proteger el audio original, las letras y las tomas. Conservar las dos pestañas previstas, Solfy como inicio y Vocalia para aprendizaje y laboratorio. La integración educativa y Android quedan para fases posteriores. Sin publicación ni cambios en la instalación personal.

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
