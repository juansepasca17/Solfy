# Resultados de la Fase D

Estado: **sin mediciones todavía**. El banco (`scripts/eval.py`) está listo; faltan los casos, que se arman en el PC con las canciones corregidas en el editor (ver `eval/README.md`).

| Candidato | Licencia | Estado | Decisión |
|---|---|---|---|
| Corte de notas por sílaba (`--split-syllables`, D2) | propio | implementado, apagado por defecto | pendiente de medir |
| Whisper large-v3-turbo | MIT | descargado, no integrado | pendiente de medir (aprobado por el usuario si no empeora) |
| Mel-Band / BS-RoFormer, karaoke UVR | pesos sin licencia declarada | — | **descartado** (decisión 2 del usuario) |
| RMVPE | sin licencia declarada | — | **descartado** mientras no declare licencia |
| FCPE (tono) | por revisar | sin probar | pendiente |
| SOME / GAME (canto → MIDI) | MIT (SOME) | sin probar; exportar a ONNX sin confirmar | pendiente |
| Alineación CTC wav2vec2 español | debe ser Apache-2.0/MIT (no MMS, que es CC-BY-NC) | sin probar | pendiente |

## Tabla de mediciones
_(pegar aquí la salida de `python scripts/eval.py eval/casos --md ...`)_
