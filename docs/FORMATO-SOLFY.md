# Formato `.solfy` (versión 1)

Un `.solfy` es un **zip** con una canción ya procesada, listo para practicar en otro equipo (el celular u otro PC). Lo crea *📱 Exportar* en la tarjeta de la canción y lo abre *Elegir archivo…*, en el PC o en Android.

| Archivo | Obligatorio | Contenido |
|---|---|---|
| `manifest.json` | sí | `{ app: "solfy", format: 1, id, title, duration, hasLyrics, source, exportedBy, exported, files[] }` |
| `notes.json` | sí | Notas del modo Normal: `[{note, freq, start, end, voice?}]`. Sin `voice` corresponde a la voz 1. La asignación manual usa 2, 3 o 4. |
| `meta.json` | sí | Duración, desafinación (`tuning_offset_cents`), tempo, `beats[]`, rango y `source` (`audio`/`midi`) |
| `notes_learning.json` | no | Notas del modo Aprendizaje |
| `pitch_curve.json` | no | Curva de la voz original `{hop, midi[]}` |
| `lyrics.json` | no | Letra `[{word, start, end}]` |
| `*.orig.json` | no | Versión automática original, si el usuario editó (para "Restaurar original") |
| `instrumental.ogg` | no | Pista sin voz (OGG Vorbis) |
| `vocals.ogg` | no | Voz separada, para la mezcla "Original (con cantante)" |
| `melody.mid`, `melody_learning.mid` | no | La melodía en MIDI |

## Reglas al importar
- **Se valida todo antes de escribir.** Se ignora cualquier archivo que no esté en la tabla (incluidas las rutas con `..`). Las notas, la letra, la meta y la curva se validan y normalizan. Los audios deben empezar con `OggS`. Tamaño máximo: 300 MB.
- **Se conserva el `id`.** Si en la biblioteca ya hay una canción con ese id (por ejemplo, vuelve del celular con ediciones), se actualizan sus notas, letra y meta **sin tocar el audio**. Si no, se crea.
- `format` mayor que el soportado da un aviso para actualizar la app.

**Exportar voz .solfy** crea una canción con un identificador propio. Incluye la guía de práctica seleccionada en ambos modos, sus MIDI y el acompañamiento disponible. Quedan fuera la pista vocal mezclada, la curva de tono original, la letra compartida y las copias de edición. La exportación de la biblioteca sigue incluyendo la canción completa.

## `.mid` suelto
Crea una canción **solo con piano** (`source: "midi"`, sin audio). Si alguna pista trae letra (meta 0x05 o el texto de los `.kar`), se usa esa pista y su letra. Si no, se toma la nota más aguda de cada instante, ignorando la batería.

## Respaldo `.solfybackup`
Un zip con `backup.json`, `scores.json` y `songs/<id>.solfy` por cada canción. Al restaurarlo se importa cada canción y el historial se combina sin duplicar intentos (la clave es la canción + la fecha).
