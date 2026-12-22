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
