# Solfy y Vocalia · decisiones y orden del desarrollo

Esta guía de ejecución acompaña al plan maestro local. [Estado técnico](ESTADO.md) · [Mediciones](../eval/RESULTADOS.md) · [Pruebas de Rust](../dsp/README.md).

## Punto actual

Solfy abre en la biblioteca. Vocalia se carga al entrar en su pestaña. Esta tabla sustituye los estados iniciales del plan maestro. Las métricas propuestas allí siguen siendo objetivos de investigación.

| Fase | Implementación y validación actual |
|---|---|
| 0 y 1 | Entorno y banco local. YIN en Rust/WASM opcional, probado dentro de Electron con alternativa JS. Quedan latencia física y consumo de batería. |
| 1B y 1C | Motor evaluado, formatos adicionales, cola recuperable y controles separados de CPU/GPU. Se conserva el decodificador porque las variantes no alcanzaron el umbral. Quedan referencias anotadas en español y pruebas extensas de concurrencia. |
| 2 y 3 | Pestañas Solfy y Vocalia, rango opcional y recomendación voluntaria de una frase. El botón de regreso del repaso lleva al comienzo del fragmento en Solfy. |
| 4 y 7 | Diez unidades, 18 ejercicios, tres juegos en su pestaña, tres juegos dentro de los ejercicios y tres miniaturas originales. Sesiones guiadas de 5 y 12 minutos. Las tres lecciones de Pulso añaden una demostración visual, entradas y pausas evaluadas y una variante de ritmo. Queda la revisión didáctica con personas y la ampliación estilística. |
| 5 y 6 | Informe vocal automático con opción de desactivarlo. Comparación de un fragmento con el cantante desde el resultado o desde una toma guardada. Laboratorio con estabilidad, nivel relativo, oscilación y lectura de armónicos. Quedan detectar portamentos y finales de frase con referencias y ampliar las visualizaciones. |
| 8 | Instalación limpia y actualización de dev.5 a dev.6 verificadas con identidad de prueba y ruta corta. El desinstalador anterior falló en una carpeta con rutas de más de 259 caracteres. Quedan pruebas prolongadas. |
| 9 | APK de vista previa probado con Gitana en el emulador y con una señal de 440 Hz. La reinstalación conservó datos. El procesamiento de archivos se realiza en PC. Quedan micrófono, batería, temperatura y latencia en celular físico. |
| 10 | Referencia visual y recuento de acciones de los recorridos actuales. Rediseño general después de las pruebas de Android. |

Electron, Kotlin, Web Audio, JavaScript, Python y ONNX sostienen la entrega actual. Rust sigue reservado a cálculos con beneficio medido. TypeScript, Svelte y Bun quedan como opciones sujetas a una prueba concreta.

## Qué verá quien canta

La aplicación abre en Solfy. La persona puede importar un MP3 en Windows, escuchar, practicar y cerrar sin crear un perfil vocal. Conserva el piano roll, la partitura, la elección de palabras o sílabas, las mezclas con voz y el editor. La segunda pestaña, Vocalia, reúne Mi ruta, Explorar y Laboratorio. Se puede entrar directamente a un reto, omitir las recomendaciones y desactivar propuestas de práctica.

La personalización es voluntaria. Una comprobación inicial muestra si el micrófono responde, si satura, si hay silencio y si el tono es estable. El usuario puede elegir su rango, repetir las pruebas o cambiarlo en Ajustes. Un reto de agudos conserva la nota elegida. Si se recomienda otra altura hay que aceptarla. La aplicación distingue preferencia, registro observado y objetivo de estudio.

## Qué medir antes de decidir

| Trabajo | Métrica principal | Condición de avance |
|---|---|---|
| Micrófono, mismo YIN en JS y Rust/WASM | Tiempo de cálculo con señal idéntica | Mismas lecturas y mediana al menos 15 % menor en cada una de seis combinaciones. Después comprobar tiempo por bloque, cortes, memoria y consumo en los dispositivos. |
| Nuevo detector de notas del cantante | Precisión tonal con referencias independientes | Ganar al menos dos puntos porcentuales sin perder más de dos en ningún grupo suficientemente representado. Recoger fallos de octava y F1 de notas a 50 ms y 50 cents. |
| Separación vocal | Notas instrumentales falsas y voz perdida | Medir ambos errores en solista, coros, silencios, adornos y voz sin palabras. Excluir material usado para ajustar los umbrales de la evaluación final. |
| Letra | Error de palabras y desfase de inicio | Medir por separado contra texto y tiempos anotados. Revisar manualmente avisos incorrectos y omisiones. Conservar deshacer. |
| Práctica de una nota | Puntaje con latencia conocida | Diferencia máxima de dos puntos tras compensar. Silencio y señal perdida no reciben calificación. |
| Enseñanza | Transferencia a otra frase | Retirar la ayuda, cambiar la frase y comprobar si la persona conserva la habilidad. Registrar los apoyos que sí utilizó. |

Una canción con letra reconocida no constituye una partitura validada. Los fragmentos escuchados de Gitana, A fuego lento y Botas del charro sirven para descubrir problemas. Las comparaciones con transposición conocida miden consistencia. Reservar otras voces con anotaciones y derechos de uso verificados para medir precisión absoluta. Anotar cada experimento antes de introducir un modelo.

## Entregas y criterios de salida

1. **Fases 0 y 1. Base de Windows y audio.** Conservar perfiles temporales, prueba reproducible e inventario. Completar mediciones de arranque, reposo, memoria y equipo real. Conectar la nota sostenida a la interfaz y probar silencio, saturación, micrófono desconectado y retardo. Comparar dos segundos de respuesta a 44,1 y 48 kHz.
2. **Fase 1B. Solfy independiente.** Terminar banco de tono, filtración y letra. Comparar velocidad y consumo por etapa de inferencia CPU y GPU. Verificar letra pegada, TXT, LRC, palabras desplazadas, repetición de coros y cambio de canción. Conservar texto sin tiempos cuando falten referencias. Entregar instalador local actualizado tras probar importación, reproducción, historial, tomas, exportación y recuperación.
3. **Fase 2. Dos pestañas.** Solfy como inicio, carga diferida de Vocalia y ajustes opcionales. Medir memoria y CPU con cada pestaña inactiva. Interrumpir capturas, temporizadores y animaciones al salir. Probar navegación, permisos denegados, regreso a la misma canción y teclado.
4. **Fase 3. Primera frase completa.** Recomendar un solo pasaje al terminar. Explicar si el problema medible fue entrada, afinación o continuidad. Permitir escuchar, practicar hasta dos intentos sugeridos y volver al mismo punto. Mostrar cambio respecto del intento anterior con ajustes equivalentes. Saltar o seguir es decisión del usuario.
5. **Fase 4. Ruta y práctica libre.** Primer paquete de doce lecciones, al menos ocho centradas en cantar, tres juegos y tres piezas con derechos verificados. Probar los recorridos sin perfil, con rango manual y con calibración. Cada lección presenta una demostración, un término técnico, una acción vocal, comparación y aplicación musical. Profundiza aporta gráficos, teoría, límites y fuentes. Permitir entrenar cinco o doce minutos y cambiar la duración. La ruta propone, Explorar permite elegir sin desbloqueos.
6. **Fase 5. Comparación con el cantante.** Alinear una frase del original y una toma propia. Alternar audios y superponer curvas con escala común. Distinguir comparación absoluta y relativa. Mostrar ataques, notas estables, deslizamientos y zonas dudosas. Conservar la dinámica del original antes de normalizar para la escucha.
7. **Fase 6. Laboratorio avanzado.** Validar estabilidad, vibrato, dinámica relativa, armónicos y espectro con señales conocidas y canto anotado. Explorar formantes si la calidad lo permite. Mostrar incertidumbre y evitar conclusiones anatómicas. Usar Rust solo para cálculos con beneficio medido.
8. **Fase 7. Catálogo educativo.** Diez unidades, seis juegos y repertorio propio o autorizado. Revisar derechos de composición, letra, grabación y arreglo por separado. Priorizar prácticas cantadas, retos transferibles a otra tonalidad y revisión docente de instrucciones exigentes.
9. **Fase 8. Windows.** Probar instalación limpia y actualización sobre copias, restauración de biblioteca, privacidad sin red, accesibilidad, rendimiento y sesiones largas. Entregar instalador local y notas de pruebas. Publicación únicamente autorizada.
10. **Fase 9. Android.** Compartir ejercicios, juegos, archivos, perfil, métricas y laboratorio viable. Mantener la extracción pesada de MP3 en PC. Verificar APK, actualización y permisos en emulador. Validar voz, auriculares, interrupciones, temperatura y batería durante 30 minutos en móvil físico. Con misma señal, ajustes y calibración, exigir como máximo dos puntos de diferencia.

11. **Fase 10. Rediseño general.** Hacerlo después de las pruebas de Android. Mantener Solfy como inicio y Vocalia como segunda pestaña. Probar con usuarios nuevos y habituales el recorrido de importar, cantar, cambiar de voz y volver de un repaso. Comparar el tiempo, los errores, el número de acciones y la accesibilidad con la versión previa. Rechazar cambios que oculten el acceso rápido a cantar.

### Turnos del cantante y del coro

En PC, detectar respuestas repetidas y ofrecerlas solo como sugerencia. Mantener ambas voces por defecto, con opción de cantar la principal, cantar el coro o corregir las marcas manualmente. Evitar puntuar los descansos. Distinguir una respuesta del coro de una segunda voz simultánea. La separación polifónica requiere otra evaluación. Para la siguiente validación, reservar grabaciones independientes con coros alternados, dúos, solistas, unísonos y metales. Anotar entradas y salidas a oído antes de mirar las predicciones. Contar falsos avisos por canción, respuestas omitidas, error temporal y segundos del solista silenciados por error. Mantener la confirmación manual.

### Referencia para el rediseño

Contar acciones desde la misma pantalla, con una canción ya importada y permiso de micrófono concedido. Contar una selección de menú como una acción. Registrar por separado el tiempo de elección de archivo, procesamiento y cuenta atrás. Estos recuentos provienen de los controles existentes y sirven para repetir las rutas con usuarios.

| Recorrido | Windows | Android |
|---|---:|---:|
| Abrir una canción desde Biblioteca y escuchar | 2 | 2 |
| Pasar de Escucha a Tu turno y empezar con la reproducción detenida | 2 | 3 |
| Cambiar el papel de canto con un tramo de coro ya marcado | 2 | 3 |
| Abrir el repaso recomendado y volver a la canción | 2 | 2 |

En Android, el paso adicional es abrir Más controles. La captura de pantalla del emulador en `eval/cache/android-controles/practica-captura-nativa.png` sirve como referencia para el piano roll. La captura del depurador muestra la interfaz pero puede omitir el lienzo acelerado. Comparar ambos tamaños de pantalla en claro y oscuro. Evaluar si Tu turno y el regreso a la canción se encuentran con facilidad, si la acción principal se mantiene al alcance y si tocar Atrás respeta el panel o diálogo que esté abierto. Las mediciones de tiempo y errores con personas quedan para la fase 10.

## Fase 1C · Formatos y cola después de validar el motor

Esta ampliación sustituye el límite inicial de solo MP3 para futuras importaciones en PC. Mantener el procesamiento pesado en PC. Solfy ya selecciona varios archivos, procesa uno por vez y guarda las pistas y anotaciones en la biblioteca. El .solfy se genera al exportar. Al reabrir se reutiliza el análisis. La detección opcional de coro puede realizarse en la primera apertura.

1. Añadir Opus y M4A primero. Probar Ogg Opus, Ogg Vorbis, AAC y ALAC en M4A, WAV y FLAC. Evaluar WebM de audio después. Revisar licencia y empaquetado del decodificador offline. Identificar el formato real, rechazar archivos dañados, protegidos o fuera de límites, acotar memoria y duración al decodificar. Evitar convertir a MP3 intermedio. Probar selección, arrastre, reintento y eliminación sin tocar el original. Mantener compatibilidad de biblioteca y paquetes antiguos.
2. Mejorar la cola existente con orden, progreso por canción, pausa entre trabajos, cancelar, reintentar y recuperar tras reinicio. Un archivo malo no debe cancelar el lote. Publicar resultados completos de forma atómica. Reabrir la canción sin repetir separación, tono ni letra.
3. Separar dispositivo de intensidad. Probar perfiles Ahorro, Equilibrado y Rendimiento con límites de hilos, tamaño de lote y pausas. No prometer porcentajes exactos de GPU. Mantener una canción a la vez por defecto. Probar una en CPU y otra en GPU solo con memoria suficiente, considerando que Whisper ya puede ocupar CPU mientras CREPE usa GPU.
4. Comparar los mismos lotes con canciones cortas y largas. Registrar tiempos totales y por canción, pico de RAM y VRAM, CPU, GPU y respuesta de la interfaz. Aceptar paralelismo solo si mejora el tiempo total sin bloqueos, pérdida de resultados o degradación musical. Validar que Ahorro reduce el consumo medido. Simular falta de memoria, cancelación, cierre y fallo de GPU con recuperación segura.

## Currículo y juegos

Unidades en orden sugerido. Escucha e imitación, centro y estabilidad, intervalos y memoria, pulso y síncopa, fraseo y dicción, registro y agudos, dinámica y color, adornos, armonía e improvisación. Especializaciones previstas en salsa, bolero, ranchera y pop.

| Juego | Qué se practica |
|---|---|
| Eco musical | Recordar y transportar una secuencia |
| El puente | Mantener una nota cómoda con distintas vocales |
| El director | Retirar las ayudas y completar una frase |
| Duelo de soneros | Responder al ritmo e improvisar |
| El coro perdido | Mantener una segunda voz |
| El impostor | Detectar y cantar una corrección de nota o ritmo |

## Arquitectura, privacidad y trazabilidad

Conservar Electron, Canvas, Web Audio, Python, ONNX y Kotlin. Tipar contratos de notas y resultados gradualmente. Evaluar Svelte en una pantalla educativa concreta. Posponer Bun mientras no resuelva un coste medido. Aislar errores del núcleo matemático con alternativa JS local. No compilar ni descargar herramientas durante el uso de la app.

Análisis y biblioteca locales. Buscar letra abre el navegador solo por acción expresa y envía la consulta revisada. Pegar es voluntario. No sincronizar por Drive o Wi-Fi. Guardar las tomas solo por elección. Diseñar exportación CSV opcional por intento con canción, tramo, fecha, ajustes, velocidad, tono, exigencia, calibración, ayuda, cobertura, notas acertadas, puntaje y versión de cálculo. Evitar incluir audio, letra y rutas privadas en los informes.

Actualizar ESTADO.md después de cada hito y RESULTADOS.md con fallos, condiciones de prueba y criterios de adopción. Mantener los medios, perfiles y herramientas de desarrollo fuera del control de versiones.
