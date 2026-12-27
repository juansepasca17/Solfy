# Solfy 1.3 · Voz, notas y letra

## Ahorro de contexto y tokens

Aplicar desde el primer hito la guía [Trabajo con contexto reducido](CONTEXTO-REDUCIDO.md). Mantener un índice local corto, trabajar por símbolo y actualizar el relevo al cerrar cada subtarea. Medir el éxito por lecturas acotadas, pruebas verdes y continuidad verificable.

## Mejoras secundarias y cierre de Vocalia

- Detectar varias voces principales, incluidas voces simultáneas en duetos. Mostrar confianza y permitir asignar manualmente cada nota. Si dos voces no se pueden separar con fiabilidad, indicarlo y ofrecer corrección.
- Añadir un menú junto a Editar notas para crear, quitar y ajustar notas. Arrastrar cualquiera de los bordes cambia el inicio o el final en ambas direcciones. Mostrar vista previa, límites temporales, deshacer y controles táctiles.
- Exportar la voz seleccionada a MIDI y como canción independiente en .solfy. Validar que ambos archivos excluyan las otras notas y que reimportar el paquete no reemplace la canción completa.
- Cerrar el motor tras comparar F1 por voz, errores de asignación, notas sobrantes y tiempos. Probar dúos con voces alternadas y simultáneas y verificar exportación y edición tras reabrir.

### Rutina respiratoria y cierre educativo

- Revisar el libro Super poder pulmonar disponible localmente y la rutina vocal aportada. Registrar edición, páginas, permisos y tiempos de cada ejercicio antes de incorporarlos.
- Organizar días 1, 2, 3 y siguientes con instrucciones breves guiadas por temporizador para soltar aire, respirar y ejecutar el ejercicio. Usar tiempos de la fuente cuando esté permitido y verificado. Permitir pausa y descanso. Estos ejercicios funcionan sin exigir una curva de afinación.
- Para reproducir instrucciones extensas o la rutina completa del libro se necesita autorización del titular. Si falta, redactar instrucciones propias y diseñar una secuencia original con principios respiratorios generales. Mantener las clases de Natalia Bliss como enlaces elegidos por el usuario.
- Validar duración total, orden, pausas y funcionamiento sin micrófono. Revisar comodidad y evitar retenciones forzadas. Completar la revisión educativa antes de declarar definitiva la versión.

Plan de trabajo. Mantener intacta la 1.2.2. Primero PC y después Android. Procesamiento local, sin telemetría, modelos de licencia libre y audios privados fuera del repositorio.

## 1. Reproducir el fallo de Layla

Con el paquete Acoustic Live original y las 204 palabras pegadas, ejecutar alinearLetra y letraPorNota en los cuatro modos. En la prueba local se concentraron **9 elementos de texto en una barra a los 143,76 s** en Normal y a los 143,801 s en Aprendizaje. Revisar 02:15–02:35. La cuenta separa por espacios y puede incluir fragmentos de sílaba.

| Barras con 4 o más elementos | Normal palabras | Normal sílabas | Aprendizaje palabras | Aprendizaje sílabas |
|---|---:|---:|---:|---:|
| Texto completo | 2 | 2 | 5 | 6 |
| Copia revisada de 144 palabras | 0 | 0 | 2 | 3 |

Repetir con ambos textos. Recortar la letra no resuelve el defecto. Añadir prueba automatizada con texto ficticio y tiempos equivalentes, más prueba visual al pegar, guardar, reabrir y exportar.

## 2. Separar texto, tiempos y notas

- Conservar el texto original exacto, incluidos signos, espacios, saltos, repeticiones y paréntesis. Guardar aparte posiciones de caracteres, frases, palabras, sílabas y tiempos. Comparar reglas simples con un modelo pequeño opcional que solo proponga límites, sin reescribir.
- Alinear primero frases con la voz y después fonemas y sílabas dentro de cada frase. Comparar con y sin letra sobre el mismo audio. Detectar diferencias entre directo y estudio, pedir confirmación para omitir repeticiones y conservar siempre el original.
- Permitir una sílaba sobre varias notas y varias sílabas sucesivas sobre un tono estable. Resaltar por tiempo en una línea independiente, sin concatenar la frase sobre la barra ni inventar notas. Si falta evidencia, mostrar pendiente de revisión y permitir mover, dividir, unir y deshacer.
- Combinar actividad vocal, altura y ataques con evidencia fonética. Los silencios largos de la letra reducen la confianza. Proteger vocales sostenidas, improvisaciones, coros, melismas y vibrato. Proponer exclusiones reversibles con escucha previa.

## 3. Comparación auditiva y medición

Usar Layla y Hotel California para desarrollo. Reservar fragmentos independientes de salsa, ranchera y acústico en inglés y español para validación. Anotar a oído antes de comparar al menos 30 fragmentos de 10–20 s, con 300 notas y 100 palabras como mínimo, incluyendo solos, coros y adornos. Marcar inicio, fin, altura, sílabas y tramos ambiguos. Separar resultados por canción, género y modo.

Para cada fragmento alternar original, voz aislada y guías de la misma interpretación en 1.2.2, candidata sin letra y candidata con letra. Igualar volumen, tono, velocidad y punto de entrada. Ocultar versión y alternar orden. Escuchar a velocidad normal y revisar a 0,75×. Registrar segundo exacto, nota sobrante o ausente, frase desplazada, preferencia o empate. Adjuntar capturas del reproductor y resultados agregados en eval/RESULTADOS.md, sin publicar audios ni letras.

## 4. Criterios de aceptación propuestos

| Medida | Umbral para adoptar |
|---|---|
| Texto recuperado tras guardar y reimportar | 100 % idéntico, cero pérdidas o duplicaciones silenciosas |
| Pantalla en los cuatro modos | Cero frases apiladas en una barra y cero etiquetas de 4 o más elementos. Contar también palabras omitidas y pendientes para evitar ocultar errores |
| Sincronización de palabras cantadas | Cobertura ≥95 %, error absoluto mediano ≤120 ms y percentil 90 ≤300 ms frente a anotación humana |
| Notas | Publicar precisión, exhaustividad y F1 con inicio ±50 ms y altura ±50 cents. Ganar ≥5 puntos F1 frente a 1.2.2 en el mismo conjunto reservado |
| Solos y adornos | Reducir ≥50 % las notas falsas por minuto instrumental sin perder más de 2 puntos de exhaustividad en melismas |
| Escucha a ciegas | Preferencia por la candidata en ≥60 % de comparaciones, contando empates en el total. Documentar regresiones |
| Rendimiento y compatibilidad | Medir tiempo y RAM en el mismo PC. Probar sin letra, sin conexión, paquetes antiguos, edición y reimportación en Android |

El 53,1 F1 previo procede de ocho clips de voz aislada. Repetir ese banco por separado. No atribuir al motor una mejora visual. Si solo mejora la presentación, entregar el editor y mantener el detector actual. Adoptar la letra como ayuda al detector únicamente si supera también a la candidata sin letra en los mismos clips.

## Avance verificable de la candidata

- Implementado en desarrollo el reloj independiente, los bloques repetidos pendientes, el texto fuente opcional en paquetes, el ajuste de bordes, añadir o dividir notas y la exportación MIDI de tramos visibles. Véanse [mediciones](../eval/RESULTADOS.md) y [escucha](REVISION-ASTRA.md).
- Pendientes los límites fonéticos, la anotación y evaluación reservada de notas, voces simultáneas, el cierre de la rutina respiratoria, validación física y distribución. Las cifras de barras vacías o apiladas no certifican la precisión del motor.

### Hito de motor y rutina

- [Resultados del banco y propuesta para mejorar más](../eval/RESULTADOS.md). El reataque con pulso supera cinco puntos en prueba local. Permanece opcional por los falsos positivos instrumentales. No se activó el apoyo de Whisper para crear notas.
- Dos alturas en PC ofrece alternativas para una barra. En el editor se puede asignar una de cuatro voces, o añadir la segunda altura conservando la original. Desde Práctica se exporta la voz elegida a MIDI y a un .solfy con su guía y el acompañamiento. Los paquetes completos conservan todas las asignaciones. Las mezclas de prueba todavía no justifican el seguimiento automático de cada cantante.
- Vocalia mantiene 21 días de práctica y 9 de aplicación con 16 opciones libres. Incluye anticipo de la secuencia, pasos separados para soltar y tomar aire y rondas parametrizadas. Los intervalos son de práctica con respiraciones libres. Se trata de una adaptación con instrucciones propias.
- Siguiente verificación en PC y Android según docs/RELEVO.md. Probar el control experimental apagado y encendido, validar deshacer y reimportar y comprobar la guía en pantalla estrecha antes de considerar entrega.

### Letra previa · prioridad del próximo relevo

Probar la letra opcional antes de segmentar. Conservar el original y alinear frases, fonemas y sílabas con la voz aislada. Usar sus tiempos como pistas para los ataques, sin forzar una nota por sílaba ni borrar solos, coros o melismas por falta de texto. Si hay poca confianza, conservar el análisis acústico y señalar dudas.

Comparar el mismo audio sin letra, con Whisper y con letra pegada. Medir F1 de notas a ±50 ms y ±50 cents, error de inicio silábico, falsos positivos por minuto instrumental y recuperación de melismas. Reproducir Layla en 143,76 s y validar en canciones reservadas según §4. Registrar resultados en eval/RESULTADOS.md antes de activar cambios.

El primer ensayo de letra previa queda fuera del motor activo. En 32 fragmentos de voz anotada el alineamiento forzado de frases recuperó una nota adicional y sumó unos 13 minutos de análisis en CPU. La siguiente prueba debe localizar consonantes y comienzos de vocal con un alineador de bajo coste. Véanse [resultados](../eval/RESULTADOS.md#letra-previa-y-ataques-de-nota).

### Identidad de voces · decisión para 1.3

La asignación automática por timbre queda fuera de la candidata. En los turnos alternados del banco CSD, el método guiado acertó 25 de 34 asignaciones y dejó 15 de 49 segundos sin etiqueta. En controles de un solo cantante propuso una segunda voz en 4 de 23 segundos. El editor conserva la asignación manual y permite exportar la voz elegida en MIDI y .solfy. El banco se puede repetir con otros ejemplos locales. [Mediciones y umbrales de aceptación](../eval/RESULTADOS.md#13--identidad-vocal-por-timbre).
