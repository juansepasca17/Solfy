# Plan Solfy v0.3 → v0.5: app Android, partitura, IA nueva y mejoras

Fecha: 2026-12-12 · Punto de partida: Solfy v0.2.0 (PC: Electron + motor Python, modo GPU DirectML).

## Objetivo
1. **Solfy para Android**: todo lo de la app de PC **menos procesar MP3**. El PC procesa y exporta un paquete; el celular lo importa y se practica igual que en el PC (barras, voz en verde, puntaje, historial, editor, letra).
2. **Vista de partitura** (PC y celular), sincronizada con la reproducción y con nombres Do-Re-Mi.
3. **Motor más preciso**: probar IA más moderna (separación, notas, letra) y **adoptar solo lo que gane en una evaluación medible**.
4. **Mejoras de calidad de vida** tomadas de apps del rubro (Yousician, Smule, SingStar, Melodyne, Vanido) y de lo que ya funcionó en Vocalia y JabsDLP.

Reglas que no cambian: 100 % offline y sin enviar datos; commits con el email noreply; no hacer push ni release sin el OK del usuario en el chat; `git fetch` y merge antes de push, porque el usuario edita el repo desde la web; nunca force-push.

---

## Experiencia reutilizada de tus otras apps
| De | Qué se reutiliza |
|---|---|
| **JabsDLP (Descargador)** | Android = **interfaz web dentro de un WebView + Kotlin**. Un `bridge.js` emula la API de PC, así la interfaz no cambia. Workflow `android.yml` que firma el APK con secretos del repo (`*_KEYSTORE_B64`, etc.) y lo sube a la release con un tag `v<versión>-android`. Notas por versión en `android/notas/`. Se puede probar sin celular con un mock en el navegador (`?mock=1`). El emulador local se borró: ocupa ~20 GB, así que hay que preguntar antes de volver a instalarlo. |
| **Vocalia** | Para usar el micrófono en el celular hace falta un **contexto seguro**. Truco de pruebas: una señal de micrófono simulada (`setTestSignal`) y un temporizador en lugar de `requestAnimationFrame` cuando la ventana está oculta. `window.confirm` bloquea las pruebas automáticas. Tests con `node --test tests/*.test.mjs`. |
| **Solfy** | Prueba de humo con monitor de bloqueo del proceso principal, `engine.log`, benchmark CPU contra GPU con criterio de aceptación (≥ 2× y ≥ 95 % de notas iguales), y nada de `[IO.File]` en PowerShell porque corrompe los acentos. |

---

## Fase A: núcleo compartido y paquete `.solfy` (base para todo lo demás)
1. **Separar la interfaz de la plataforma.** `app/renderer/` pasa a ser un núcleo que solo habla con `window.solfy` (biblioteca, notas, puntajes, ajustes). Hay dos implementaciones:
   - PC: `preload.js`, la de hoy.
   - Android: `bridge.js` + Kotlin.

   La pantalla de "subir MP3" se oculta cuando la plataforma no puede procesar.
2. **Formato `.solfy`.** Es un zip con `manifest.json` (versión del formato, título, duración, origen) y estos archivos:
   - `meta.json`, `notes.json`, `notes_learning.json`, `pitch_curve.json` y `lyrics.json` si hay letra.
   - `instrumental.opus` (Opus a ~96 kbps, unos 4–5 MB para 7 min) y `vocals.opus` opcional, para la voz guía.
   - `melody.mid`.
   - Las ediciones del usuario. Los puntajes van solo si se pide incluirlos.

   Se valida al importar: tamaño máximo, rutas sin `..` y JSON con el esquema esperado.
3. **PC:** botón "Exportar al celular (.solfy)" en cada tarjeta y "Exportar todas". También se puede importar `.solfy`, para devolver al PC las ediciones hechas en el celular o mover canciones entre PCs.
4. **Importar un `.mid` suelto** (la idea del "archivo de piano"). Crea una canción **solo con piano**, sin instrumental, para practicar cualquier MIDI. Si el MIDI trae letra (eventos lyric), se usa.
5. **Respaldo:** exportar e importar la biblioteca y el historial completos. Al importar el historial, se combina con el existente.

## Fase B: Solfy Android 1.0
- **Arquitectura** (igual que JabsDLP pero sin Python): Kotlin + WebView con `WebViewAssetLoader` en `https://appassets.androidplatform.net`. Así hay contexto seguro, y `getUserMedia` y `AudioWorklet` funcionan.
- **Puente:** `bridge.js` ↔ `@JavascriptInterface` ↔ almacenamiento interno de la app (`filesDir/library/<id>/`). El audio se sirve con un handler propio del asset loader que soporta Range, para poder buscar en la canción.
- **Importar:**
  - Selector de archivos del sistema (Storage Access Framework).
  - "Abrir con Solfy" y "Compartir con Solfy" desde WhatsApp, Drive, Telegram o el explorador de archivos (intent-filter para `.solfy` y `.mid`).
  - Cable USB: copiar a Descargas y abrir desde ahí.
- **Privacidad fuerte:** el `AndroidManifest` **no declara el permiso INTERNET**, así que la app no puede conectarse aunque quisiera. Solo pide `RECORD_AUDIO`, en el momento de usar "Tu turno". La UI lo menciona.
- **Celular:**
  - Diseño vertical (como la captura original) y horizontal, con controles grandes y gestos (deslizar para buscar, pellizcar para zoom de tiempo).
  - Mantener la pantalla encendida mientras se practica.
  - Pausar al recibir una llamada o al pasar la app a segundo plano.
- **Latencia:**
  - Calibración obligatoria la primera vez.
  - Aviso fuerte de que los **audífonos Bluetooth agregan 150–300 ms**. Perfiles de latencia separados para "cable" y "Bluetooth".
- **Compilación:**
  - `android/` en este repo y workflow `android.yml`, copiado de JabsDLP.
  - APK arm64-v8a firmado con secretos `SOLFY_KEYSTORE_*`.
  - Tag `v<versión>-android`, que sube el APK a la release de la misma versión. minSdk 26.
- **Pruebas:**
  - Mock del puente en el navegador (`?mock=1&platform=android`) con micrófono simulado.
  - Tests de Kotlin para importar y validar el zip.
  - Emulador o celular real **solo con el OK del usuario**.

## Fase C: vista de partitura (PC y Android)
- **Motor de notas → MusicXML** (`partitura.js`, compartido):
  - **Tonalidad**: perfil de Krumhansl-Schmuckler sobre las notas, ponderado por duración.
  - **Compás** 4/4 por defecto; 2/2 o 6/8 si el pulso lo sugiere. Se puede cambiar.
  - **Cuantización** de las duraciones a la grilla de beats que ya calcula el motor (corcheas o semicorcheas). Las notas que cruzan la barra de compás se parten con ligaduras, y los silencios se escriben explícitos.
  - **Clave** según el rango: sol, sol 8vb (voces masculinas como la de Lavoe) o fa.
  - La **letra** va debajo de cada nota y los **nombres Do-Re-Mi** se muestran opcionalmente sobre las cabezas de nota, que es lo útil para solfear.
- **Render** con **OpenSheetMusicDisplay** (BSD-3, empaquetado localmente, sin CDN):
  - Su cursor sigue al reloj del reproductor y la nota actual se resalta en el color del tema.
  - Vista "Partitura", "Barras" o "Las dos" (pantalla dividida).
  - Clic en un compás para saltar ahí y bucle A-B por compases.
- La partitura del modo **Aprendizaje** sale más limpia, porque ya está ajustada a la grilla.
- **Exportar MusicXML** para abrirlo en MuseScore.
- **Tests:**
  - Ida y vuelta: notas → MusicXML → leer → mismas alturas y duraciones.
  - Casos de ligaduras, silencios y anacrusa.

## Fase D: motor con IA más moderna, solo si gana la evaluación
### D0. Banco de evaluación (primero, sin él no se cambia nada)
- `eval/` con un conjunto chico y local, **sin subir audio con derechos al repo**:
  - Canciones del usuario (Gitana y otras) cuya **referencia es la versión corregida en el editor**: sus correcciones son la "verdad".
  - Canciones sintéticas generadas con letra y MIDI conocidos.
  - Si se consigue, un dataset público de canto con MIDI (por ejemplo Children's Song Dataset, CC BY-NC-SA, solo para evaluar).
- `scripts/eval.py` mide:
  - Notas: F1 con `mir_eval.transcription` (inicio, inicio+fin, altura).
  - Cobertura de la voz y coincidencia por frame (la métrica que ya se usó con la GPU).
  - Letra: error de tiempo por palabra y % de palabras correctas.
  - Tiempo en CPU y en GPU, y tamaño agregado al instalador.
- **Regla de adopción:** un modelo nuevo entra solo si mejora en F1 de notas o en letra sin empeorar lo demás, cabe en el presupuesto de tiempo (GPU ≤ 5 min por canción de 7 min) y **su licencia permite distribuirlo dentro del instalador**. Si no cumple, se descarta y queda documentado.

### D1. Candidatos (verificados el 2026-12-12)
| Área | Hoy | Candidato | Por qué | Riesgos ya verificados |
|---|---|---|---|---|
| Separación | htdemucs | **Mel-Band / BS-RoFormer** (vocals, SDR ~12 contra ~9 de htdemucs) vía `audio-separator` (MIT) | Voz más limpia y menos metales colados | Pesos de la comunidad UVR **sin licencia declarada**. En `audio-separator` los RoFormer **no corren con DirectML** (caen a CPU), así que haría falta una exportación propia a ONNX como la de htdemucs. Son pesados. |
| Separación **voz principal / coros** | — | Modelo **karaoke** (lead vs backing) | **Clave para la salsa**: separar al sonero del coro mejora mucho las notas | Ídem licencias. Se pagaría con tiempo extra de procesamiento. |
| Notas | CREPE + reglas propias | **SOME** (openvpi, MIT: canto → MIDI) y su sucesor **GAME** | Diseñados para pasar canto a notas, con inicios por sílaba | Exportación a ONNX sin confirmar. GAME no está revisado. |
| Tono | CREPE full | **RMVPE** (tono vocal robusto con acompañamiento) o FCPE | Más rápido y más robusto que CREPE con mezcla | RMVPE **sin licencia declarada** y sin pesos en su release. Probar FCPE como alternativa. |
| Letra (transcripción) | Whisper small | **Whisper large-v3-turbo** (MIT, 809 M) | Bastante más precisa | ~800 MB más en el instalador. **Aprobado por el usuario** (se adopta igual tras medirlo en D0). |
| Letra (alineación) | tiempos de Whisper | **Alineación forzada CTC** (wav2vec2 español, Apache-2.0) y opción **"Pegar letra"** | Pegar la letra real y alinearla da tiempos y texto correctos | El aligner MMS por defecto es **CC-BY-NC**: usar un wav2vec2 español con licencia libre. |

### D2. Mejoras del algoritmo propio (baratas y seguras)
- **No unir notas repetidas de distinta sílaba.** Hoy dos sílabas en la misma altura se funden en una nota. Se cortan con detección de inicios (flujo espectral o energía de la voz) y con los límites de sílaba de la letra.
- **Sílabas en español.** Un silabeador por reglas (ca-ra-co-la) asigna una sílaba por nota, como en la captura original ("in", "ing").
- **Rango vocal y transposición automática:** se mide el rango del usuario y se sugiere un tono.
- **Re-analizar una canción** con otros ajustes (sensibilidad, modo) sin volver a subirla.

## Fase E: calidad de vida (priorizada)
**Alta**
1. **Cambiar el tono del instrumental de verdad** (SoundTouch/Rubber Band en WebAssembly, local). Hoy transponer desafina contra la banda.
2. **Voz guía original** con su propio volumen. `vocals` ya existe: sirve para escuchar al cantante y después quitarlo.
3. **Práctica por frases:** detectar frases por silencios y repetir "hasta lograr 80 %", como Yousician.
4. **Cuenta regresiva** antes de empezar y al volver de un bucle. **Metrónomo** opcional.
5. **Grabar tu toma** (local) y escucharla junto al piano. Mapa de calor de notas falladas.

**Media**

6. Afinador libre.
7. Racha y meta diaria.
8. Calentamiento rápido enlazado con Vocalia.
9. Buscar y ordenar la biblioteca.
10. Cola de importación múltiple.

**Baja**

11. Temas de color extra.
12. Atajos de teclado configurables.

## Orden de entregas
| Versión | Contenido |
|---|---|
| **v0.3.0** (PC) | Fase A (núcleo compartido, `.solfy`, importar `.mid`, respaldo), Fase C (partitura), E1–E2 |
| **v0.3.0-android** | Fase B: el APK con lo mismo, menos procesar |
| **v0.4.0** | Fase D0 (banco de evaluación) + D2 + los candidatos de D1 que **ganen**, con informe de resultados |
| **v0.5.0** | Resto de la Fase E y pulido según el uso real |

## Decisiones del usuario (2026-12-12)
1. **Whisper large-v3-turbo: SÍ.** Reemplaza a small en el instalador (+~800 MB). Se mantiene la opción de no transcribir la letra.
2. **Modelos con licencia poco clara: NO.** Solo se usan modelos con licencia libre declarada (MIT, Apache, BSD o similar). Quedan descartados los pesos UVR sin licencia (RoFormer/karaoke) y RMVPE mientras no declare licencia. Para separar coros se buscan alternativas con licencia libre; si no hay ninguna, se documenta y se sigue con htdemucs.
3. **Android: con emulador.** Se instala el entorno (~20 GB, siguiendo `Descargador/android/PORTAR.md`) para probar el APK antes de publicarlo.
4. **Transferencia por Wi-Fi: NO por ahora.** Solo archivo `.solfy` o `.mid`.
5. **Publicación:** el usuario autoriza subir a GitHub y publicar las releases (PC y `-android`) cuando cada fase esté probada, para probar el APK en su celular. Antes de cada push, `git fetch` y merge, sin force-push.

## Verificación general
- Cada fase cierra con:
  - Tests (`pytest`, `node --test`, Kotlin).
  - La prueba de humo de PC con Gitana: sin bloqueos de más de 200 ms.
  - El mock de Android con micrófono simulado.
  - 0 conexiones de red.
- En Android se verifica además que el APK **no tenga el permiso INTERNET** (`aapt dump permissions`).
- La Fase D entrega `eval/RESULTADOS.md` con la tabla de antes y después, y la decisión de adoptar o descartar cada candidato.
