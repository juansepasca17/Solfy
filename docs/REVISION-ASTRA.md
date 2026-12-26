# Revisión de audio y video para Astra 6.3

## Dictamen sobre 938f55c · vista previa dev.7

Cumple como vista previa local. No se acredita aún el cierre del plan ni la transferencia a canto real. Repetidas 101 pruebas de aplicación, 37 de motor y comprobación de 46 archivos. Se revisaron capturas guardadas, código y extractos locales. No hubo nueva sesión con micrófono, instalación ni nueva ejecución en emulador.

1. **Prioridad alta, referencia inválida.** Gitana 30–40 s. En los dos canales separados se oye instrumentación, sin voz cantada clara. La guía contiene cuatro notas entre 30,41 y 33,85. El resultado de prueba recomienda justo ese pasaje. No usar ese caso de 440 Hz para validar al cantante. Conservarlo como control negativo. Permitir excluir pasajes instrumentales de puntuación y repaso, e investigar avisos de baja confianza antes de cualquier descarte automático. Exigir también controles positivos con canto sin letra.
2. **Coros.** Escucha previa a consultar las marcas. A fuego lento, entradas grupales aproximadas 153,4 / 164 / 174,5 / 185 / 211 (ya iniciado) / 221 / 231,7 / 242 s. Reentrada solista cerca de 158,5 / 169,5 / 179,7 y 216 / 226,5 / 237 s. Hay finales muy juntos, especialmente cerca de 180 y 242 s. Las ocho propuestas coinciden por frase. No se verificó precisión de bordes al milisegundo. Conservar confirmación manual y probar que los descansos no tapen el primer ataque.
3. **Botas del charro.** 57,52–59,77 s suena una vocal sostenida con oscilación. Hay dos desvíos de 80 y 120 ms respecto a Si3. Probar unirlos solo en aprendizaje sin borrar adornos reales. Tras la pausa se distingue otro ataque hacia 61,35 s.
4. **Juegos y miniaturas.** En juegos-76abc… la captura de coro muestra El impostor y la de duelo muestra El coro perdido. Esperar el título correcto y el repintado antes de capturar. La partitura de Luz de patio es legible. Un armónico de una sinusoide no prueba lectura de timbre humano. Pendientes escucha de juegos y bajo, y prueba de aprendizaje sin ayuda.
5. **Informe.** El rótulo «Desviación típica» corresponde a la mediana de los errores absolutos en song-report.js. Cambiarlo a «Error absoluto mediano». Diferenciar señal clara del micrófono de validez vocal de la guía. En Windows se ven dos curvas. En las dos capturas de comparación Android (android-preview-validado y android-pulso) se ve la cifra pero el gráfico queda vacío. Esperar y verificar píxeles de curvas y ejes después de dibujar en el emulador antes de atribuirlo a la app.
6. **Pulso.** Presentación clara de tres ataques y una pausa. Las pruebas sintéticas cubren adelanto, retraso, pausa invadida y cambio de patrón a 64 y 80 ppm. Falta evaluar el comienzo de la vocal real con auriculares y otra frase sin ayudas.

Propuesta pendiente de confirmación para el bloque respiratorio. Catálogo único y sesiones por parámetros. Conservar la referencia de 21 días y ofrecer 9 adicionales de aplicación. Mapa detallado en el plan maestro privado. Sin cambios de aplicación en esta revisión.

Agrupar las escuchas y revisiones visuales cuando se cambie a Astra. Sol sigue con implementación, pruebas y métricas. Usar los archivos de prueba locales y anotar segundos, diferencias percibidas, decisión recomendada e incertidumbre. Probar un extracto breve por caso.

Para una sesión corta, comenzar por el pulso (caso 9), el informe y la comparación (caso 7) y los límites entre solista y coro (caso 2). En Windows se puede abrir Solfy y Vocalia desde el escritorio. El recorrido se puede hacer con una copia .solfy y auriculares. Las capturas simuladas sirven para revisar la interfaz. La precisión en voz real requiere la escucha indicada.

Para completar la rutina de Vocalia, preparar tres entregas de contenido.

- **Preparación respiratoria.** Revisar *El super poder pulmonar* completo y agrupar los ejercicios que se repiten con distintos tiempos. El usuario estima unas doce actividades base. Presentarlas como una guía con temporizador e indicaciones breves para cada paso, como «inhala», «suelta el aire» o «descansa», según el ejercicio. La guía funciona sin micrófono, línea de afinación ni puntuación. Proponer orden, duraciones y descansos para confirmación. Identificar las prácticas que requieren revisión docente antes de adaptarlas al canto.
- **Técnica vocal.** Seleccionar los ejercicios más útiles de la rutina personal. Registrar el objetivo de cada uno, cómo se demuestra, cómo se progresa y dónde se aplica al cantar una frase.
- **Calentamiento vocal.** Preparar una sola rutina guiada de entrada, basada en los ejercicios de preparación de la rutina personal y contrastada con el material del SENA ya localizado. Mantener una secuencia clara que pueda repetirse antes de pasar a la técnica o a una canción.

**Natalia Bliss · curso de canto de siete días.** Lista confirmada por el usuario. En el plan privado figuran las siete clases numeradas, el contraste con la rutina, el recordatorio opcional al inicio de cada sesión y el catálogo revisado de respiración. Pendientes de validación los tiempos, el contenido completo de los vídeos y la implementación. Conservar la práctica local sin abrir conexiones automáticas.

| Prioridad | Muestra local | Qué revisar | Decisión |
|---|---|---|---|
| 1 | `eval/cache/gitana-motor-02/vocals.ogg`, 30–40 s | Distinguir voz, filtración instrumental y silencios. Marcar el primer ataque y los intervalos donde una nota detectada parece venir de la banda. | Separar errores de Demucs de errores de tono y fijar ejemplos para el banco. |
| 2 | `eval/cache/A-fuego-lento/vocals.ogg`, 2:33–3:10 y 3:31–4:08 | Escuchar los bordes coro-solista. Marcar en segundos dónde empieza y vuelve cada voz, y si hay solapamientos. Registrar las marcas antes de ver las sugerencias. | Evaluar si el modo descanso interrumpe al solista. Los cambios de detector requieren casos nuevos además de este ejemplo. |
| 3 | `eval/cache/botas-del-charro/vocals.ogg`, alrededor de 0:59 | Contrastar el ataque, el vibrato y el salto de las notas de la frase sugerida con el audio separado. | Ver si la guía representa una frase que merece práctica o si conviene ajustar el análisis del original. |
| 4 | Vocalia → Juegos → El impostor, primeras cuatro rondas a la misma altura inicial | Escuchar las dos frases y marcar qué nota cambia antes de mirar la solución. Revisar si el ritmo permite comparar de oído y si la indicación de corrección se entiende. | Ajustar distancia, velocidad o pausa entre frases si el defecto parece perceptivo o didáctico. |
| 5 | Vocalia → Juegos → El coro perdido y Duelo de soneros, con auriculares | Oír las dos partes de armonía y comprobar que se distinguen al sonar juntas. En el duelo, comprobar que se entiende cuándo termina la llamada, cuándo cantar y cuándo dejar la pausa. | Ajustar volumen relativo, transición y señales de entrada antes de ampliar los juegos. |
| 6 | `eval/cache/curriculo-a061f4de-ca2a-497e-93a4-43b433daca6d` | Revisar la lectura de armónicos, la miniatura y el tamaño de la partitura en las capturas. Escuchar la miniatura seleccionada en Explorar con y sin la línea de bajo durante el turno. | Confirmar que la guía se distingue y que la visualización se entiende junto con sus límites. |
| 7 | `eval/cache/informe-vocal-40a89d88-eb97-4ff7-ac3e-a3b32b3e1c8a`, capturas 07 y 08 | Ver si queda clara la referencia de cada valor y el salto a Comparar. Las capturas usan 440 Hz simulado. Escuchar después una toma autorizada con entradas tras pausas, glissando y posible vibrato. | Contrastar las entradas y el tramo de oscilación con marcas hechas de oído antes de usar el informe para recomendar cambios. |
| 8 | `eval/cache/android-preview-validado`, capturas de práctica, ruta, juegos, laboratorio, informe y comparación | Comparar la pantalla de resultados de Android con Windows. En celular, probar con una toma autorizada usando auriculares y repetir el mismo fragmento para comprobar si las métricas y el audio alternado ayudan a decidir qué corregir. | Anotar la claridad de los valores y registrar qué cambia en equipo físico antes de rediseñar esta pantalla. |
| 9 | Vocalia → Explorar → Cuatro pulsos, Deja un espacio y La entrada | Cantar «ta» corto con auriculares a 64 y 80 ppm. Hacer una variante correcta y otra con un pulso adelantado, uno tardío y una pausa cantada. Marcar a oído los comienzos de la vocal antes de mirar los resultados. | Comparar lo oído con el orden de errores que muestra la app. Probar si la persona mantiene los silencios en una frase nueva. |

Para cada sesión apuntar los hallazgos en esta nota. Si aparece un caso visual que dependa de una revisión perceptiva, incluir la captura o video local y el comportamiento que se quiere decidir. Volver a Sol con los cambios concretos priorizados.

Las capturas locales de los tres juegos están en `eval/cache/juegos-76abc90f-c78c-4e68-a813-16643cc5b47b`. Sirven para revisar si las instrucciones y los botones dejan claro qué hacer antes de pasar a la prueba de escucha.

## Nueva verificación para 1.3

- Escucha de voces aisladas de paquetes locales. En Gitana 30–40 s se oye un instrumento y después casi silencio. Cuatro falsas notas entre 30,41 y 33,85 s. Conservar como control negativo. Existe exclusión manual por tramos, sin clasificador instrumental acreditado.
- A fuego lento 151–163 s. Se distingue el coro hacia 153,4 y el solista hacia 158,5 s. En aprendizaje una barra abarca 158,105–159,103 s. Los cortes por tiempo deben dividirla. No se infiere separación de voces simultáneas.
- Botas 56–63 s. Vocal oscilante, pausa y nueva entrada. El paquete ya reúne en aprendizaje la oscilación de 57,52–59,77 s. Conservar los matices en normal.
- Layla 139–150 s. Pausa tras el primer remate, entrada alrededor de 143,4 y otra hacia 148 s. Véase eval/RESULTADOS.md. Revisión dirigida, sin cegamiento.
- Juegos. Verificado el recordatorio de calentamiento en la prueba y corregida la captura prematura. Las dos miniaturas corresponden al juego indicado. Informe ya rotulado «Error absoluto mediano» en app.js.
- Android. Compilación debug con nueve pruebas. El emulador API 34 tuvo una pausa de System UI al arrancar, se recuperó, importó Gitana y mostró Práctica. Sesión desechada. Pendientes el ciclo de edición táctil y exportación, dispositivo físico, pulso cantado, escucha de las rondas de juegos y validación del informe con una referencia vocal real.

## Motor y escucha · segunda pasada 1.3

- Se escucharon cuatro mezclas adicionales y ventanas de voz separada. Los tiempos y límites figuran en eval/RESULTADOS.md. La cura en 66,81 s es un control de reverberación útil.
- A fuego lento, paquete de estudio. El análisis sobre notas detectó seis pares estables. A 188,86 s se oye el grupo y la candidata encontró dos alturas en 5/7 ventanas. La identidad de cada voz no está anotada. Comprobar en PC «Editar notas → Dos alturas», elegir, deshacer y exportar. Probar también una nota solista. No equivale a separar dos pistas.
- Capturas de respiración y pulso revisadas. La pausa y el paso siguiente funcionan. La prueba sintética del pulso acertó 3/3 entradas y respetó la pausa. Pendientes el uso físico con auriculares y la comparación ciega con cantantes distintos.
- Para la próxima revisión agrupar solo material nuevo. Priorizar un pasaje con dos voces anotadas, un solo instrumental y un melisma. No atribuir decisiones de fisiología a la grabación.
