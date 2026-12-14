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
