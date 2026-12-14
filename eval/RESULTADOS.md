# Resultados de la Fase D

Estado: **primera medición sin referencia** (2026-12-13). El banco (`scripts/eval.py`) está listo, pero para dar F1 y % de palabras hace falta la verdad de Gitana: las notas corregidas en el editor y la letra real pegada con "📝 Pegar letra" (ver `eval/README.md`). Hasta entonces nada se adopta.

### Gitana (6:54), GPU DirectML, laptop del usuario
| Sistema | Tiempo total | Notas | Palabras | Observación |
|---|---|---|---|---|
| base (motor actual, Whisper small) | 204 s | 856 | 519 | — |
| `--split-syllables --whisper-model turbo` | 211 s | 960 (+12 %) | 507 | turbo corre en paralelo con CREPE: casi no suma tiempo en GPU |

- **Whisper turbo**: en una revisión a ojo de un tramo (0:30–1:15) entiende mejor algunas palabras que small. Pero pesa ~1.5 GB más en el instalador (que es 100 % offline) y en CPU es varias veces más lento. **Pendiente**: medir % de palabras con la letra real; si gana, ofrecerlo como opción ("letra de alta calidad") en vez de reemplazar a small.
- **Corte por sílaba**: agrega 104 notas. Sin la referencia no se sabe si son sílabas reales o cortes de más. **Sigue apagado.**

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
