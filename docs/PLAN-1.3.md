# Solfy 1.3 · Voz, notas y letra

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
