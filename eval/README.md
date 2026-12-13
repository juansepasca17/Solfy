# Banco de evaluación (Fase D0)

Sirve para decidir con números si un cambio en el motor (un modelo nuevo o un ajuste del algoritmo) se adopta. Regla del plan: **un candidato entra solo si mejora el F1 de notas o la letra sin empeorar lo demás, cabe en el presupuesto de tiempo (GPU ≤ 5 min por canción de 7 min) y tiene licencia libre**.

## Armar un caso
```
eval/casos/gitana/
  ref/notes.json      ← la "verdad": copia el notes.json de la canción DESPUÉS de corregirla en el editor
  ref/lyrics.json     ← (opcional) letra correcta, por ejemplo tras "Pegar letra"
  base/notes.json     ← el motor actual, sin tocar
  silabas/notes.json  ← el motor con --split-syllables
  turbo/lyrics.json   ← letra con Whisper large-v3-turbo
```
La carpeta `eval/casos/` está en `.gitignore`: **el audio con derechos nunca se sube**.

Las canciones de la biblioteca están en la carpeta de datos de Solfy (`%APPDATA%\Solfy\library\<id>\`). Para generar una salida del motor:
```
solfy-engine process --input cancion.mp3 --out eval/casos/gitana/silabas --lyrics --split-syllables
```
Canción sintética sin derechos (la referencia es la melodía conocida): `python scripts/make_test_song.py prueba.mp3`.

## Medir
```
pip install -r engine/requirements-dev.txt
python scripts/eval.py eval/casos --md eval/tabla.md
```
Copia la tabla en `RESULTADOS.md` con la decisión de cada candidato.
