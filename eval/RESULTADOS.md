# Resultados de la Fase D

Estado: **Whisper large-v3-turbo adoptado en la 1.0** (2026-12-13). Referencia: la letra real de Gitana (551 palabras), dada por el usuario y guardada solo en `eval/casos/` (no se sube).

### Letra — Gitana (6:54), contra la letra real
| Sistema | Palabras correctas | WER | Tiempo | Tamaño |
|---|---|---|---|---|
| Whisper small (motor 0.3, GPU, en paralelo con CREPE) | 84.0 % | 16.7 % | 204 s todo el motor | 464 MB |
| Whisper turbo fp16 (GPU, en paralelo) | 88.4 % | 11.6 % | 211 s todo el motor | 1.6 GB |
| Whisper small, solo letra, CPU | 63.0 % | 18.9 % | 34 s | 464 MB |
| **Whisper turbo int8, solo letra, CPU** | **89.3 %** | **10.7 %** | 89 s | **814 MB** |

**Decisión:** turbo **int8** reemplaza a small. Comete ~35–45 % menos errores, tiene licencia MIT y cabe en el instalador (ganó la regla del plan). Cuesta ~1 minuto más sin GPU y nada con GPU. Se convierte en la build desde `openai/whisper-large-v3-turbo` con revisión fijada (`scripts/fetch_models.py --turbo`).

### Corte de notas por sílaba (`--split-syllables`)
Agrega 104 notas en Gitana (856 → 960). Sin notas de referencia corregidas no se puede saber si mejora: **sigue apagado**.

| Candidato | Licencia | Estado | Decisión |
|---|---|---|---|
| Corte de notas por sílaba (`--split-syllables`, D2) | propio | implementado, apagado por defecto | pendiente de medir |
| Whisper large-v3-turbo (int8) | MIT | integrado | **adoptado en la 1.0** |
| Mel-Band / BS-RoFormer, karaoke UVR | pesos sin licencia declarada | — | **descartado** (decisión 2 del usuario) |
| RMVPE | sin licencia declarada | — | **descartado** mientras no declare licencia |
| FCPE (tono) | por revisar | sin probar | pendiente |
| SOME / GAME (canto → MIDI) | MIT (SOME) | sin probar; exportar a ONNX sin confirmar | pendiente |
| Alineación CTC wav2vec2 español | debe ser Apache-2.0/MIT (no MMS, que es CC-BY-NC) | sin probar | pendiente |

## Tabla de mediciones
_(pegar aquí la salida de `python scripts/eval.py eval/casos --md ...`)_

## Solfy para Windows · 22 de diciembre de 2026

Base 7bf0721. Prueba local con Gitana (414,29 s), DirectML y transcripción. La nueva versión da contexto real a CREPE en los bordes de bloques de 20 s y calcula energía por lotes. Una ejecución por versión con otras tareas concurrentes.

| Medida | Base | Candidata |
|---|---:|---:|
| Tiempo total | 227,9 s | 224,4 s |
| Notas | 846 | 837 |
| Error de palabras (WER, referencia de 551 palabras) | 10,71 % | 10,71 % |

Coincidencia entre las dos guías por cuadros de tiempo del 92,64 %. Ninguna está anotada como verdad de referencia. La variación aleatoria del decodificador también puede cambiar la segmentación. Falta repetir con referencias anotadas antes de atribuir diferencias a los bordes de bloque.

### Rendimiento local

- Detector del micrófono, reproducción de voz aislada a 44,1 kHz. Tres tiempos en ms de 2037, 2014, 2012 frente a 1239, 1351, 1378. La mediana baja un 33 %. Coinciden exactamente las 17 842 lecturas de frecuencia, claridad, energía y tiempo. Repetir con node app/scripts/bench-pitch.js RUTA_VOCALS_OGG 7bf0721.
- Alineación de letra con 517 elementos reconocidos y 544 de entrada tras normalizar. Cuatro tiempos en ms de 281, 271, 271, 261 frente a 42, 28, 27, 28. Misma salida serializada. Este ensayo reutiliza otra transcripción local. Mide la alineación posterior a Whisper.

### Decodificación experimental

Ejecutar scripts/bench_decoder.py con la ruta a vocals.ogg desde el entorno del motor. Se comparan dos decodificaciones de las mismas probabilidades por método. Diez notas sintéticas con armónicos, 810 cuadros válidos. Error absoluto mediano y percentil 95 en cents de 7,42 y 20,81 con Viterbi estándar frente a 0,93 y 2,53 con refinamiento ponderado. Diferencia absoluta media entre repeticiones de 9,32 frente a 0 cents. En los segundos 30 a 40 de la pista separada, 575 cuadros, diferencia entre repeticiones de 9,06 frente a 0. Hay filtración instrumental en ese intervalo. Pendiente validar precisión en canto anotado, vibrato, saltos y ruido. El refinamiento permanece fuera del producto.

### Escucha comparada

Usar scripts/listen_notes.py CARPETA SEGUNDO ARCHIVO_PRIVADO.wav para oír cinco segundos de voz separada y luego las notas con una onda sinusoidal. Guardar solo en eval/cache. Evaluación auditiva del asistente sobre dos fragmentos de la segunda pasada.

- 30–35 s. Se percibe un instrumento de viento en la separación y la guía marca cuatro notas. Caso de posible falso positivo. La primera palabra detectada empieza a los 45,39 s. No eliminar por ausencia de letra, porque también podría haber vocalizaciones.
- 65–70 s. Voz cantada clara, frase con cambios cortos y final sostenido. La guía recoge el contorno general. Revisar la segmentación entre 66 y 67,4 s con una anotación musical independiente antes de suavizar.

Siguiente comparación propuesta. Contar notas instrumentales falsas y notas de canto perdidas por separado en fragmentos etiquetados. Incluir canto sin palabras, coros y entradas antes de la primera palabra.
