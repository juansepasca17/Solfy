# Revisión de audio y video para Astra 6.3

Agrupar las escuchas y revisiones visuales cuando se cambie a Astra. Sol sigue con implementación, pruebas y métricas. Usar los archivos de prueba locales y anotar segundos, diferencias percibidas, decisión recomendada e incertidumbre. Probar un extracto breve por caso.

| Prioridad | Muestra local | Qué revisar | Decisión |
|---|---|---|---|
| 1 | `eval/cache/gitana-motor-02/vocals.ogg`, 30–40 s | Distinguir voz, filtración instrumental y silencios. Marcar el primer ataque y los intervalos donde una nota detectada parece venir de la banda. | Separar errores de Demucs de errores de tono y fijar ejemplos para el banco. |
| 2 | `eval/cache/A-fuego-lento/vocals.ogg`, 2:33–3:10 y 3:31–4:08 | Escuchar los bordes coro-solista. Marcar en segundos dónde empieza y vuelve cada voz, y si hay solapamientos. Registrar las marcas antes de ver las sugerencias. | Evaluar si el modo descanso interrumpe al solista. Los cambios de detector requieren casos nuevos además de este ejemplo. |
| 3 | `eval/cache/botas-del-charro/vocals.ogg`, alrededor de 0:59 | Contrastar el ataque, el vibrato y el salto de las notas de la frase sugerida con el audio separado. | Ver si la guía representa una frase que merece práctica o si conviene ajustar el análisis del original. |
| 4 | Vocalia → Juegos → El impostor, primeras cuatro rondas a la misma altura inicial | Escuchar las dos frases y marcar qué nota cambia antes de mirar la solución. Revisar si el ritmo permite comparar de oído y si la indicación de corrección se entiende. | Ajustar distancia, velocidad o pausa entre frases si el defecto parece perceptivo o didáctico. |
| 5 | Vocalia → Juegos → El coro perdido y Duelo de soneros, con auriculares | Oír las dos partes de armonía y comprobar que se distinguen al sonar juntas. En el duelo, comprobar que se entiende cuándo termina la llamada, cuándo cantar y cuándo dejar la pausa. | Ajustar volumen relativo, transición y señales de entrada antes de ampliar los juegos. |

Para cada sesión apuntar los hallazgos en esta nota. Si aparece un caso visual que dependa de una revisión perceptiva, incluir la captura o video local y el comportamiento que se quiere decidir. Volver a Sol con los cambios concretos priorizados.

Las capturas locales de los tres juegos están en `eval/cache/juegos-76abc90f-c78c-4e68-a813-16643cc5b47b`. Sirven para revisar si las instrucciones y los botones dejan claro qué hacer antes de pasar a la prueba de escucha.
