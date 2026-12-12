# Solfy para Android

La versión Android lleva el mismo número que la de PC y tiene **todo lo del PC menos procesar MP3**. El PC procesa la canción y la exporta como `.solfy` (*📱 Exportar*), y el celular la abre.

## Cómo está hecha
| Parte | Dónde | Cómo |
|---|---|---|
| Interfaz | `app/renderer` (la del PC) | Va dentro de un WebView. No se copia al repo: `app/build.gradle.kts` la toma en cada compilación y le inserta el puente y `android.css`. |
| Puente | `android/web/bridge.js` → `Puente.kt` | Crea `window.solfy` con la misma forma que `app/preload.js`, así la interfaz no cambia. |
| Biblioteca y paquete | `Biblioteca.kt`, `Paquete.kt`, `Midi.kt` | Port de `app/lib/library.js`, `package.js` y `midi.js` con **las mismas validaciones**. Formato: `docs/FORMATO-SOLFY.md`. |
| Audio | `MainActivity.medio()` | `https://appassets.androidplatform.net/media/<id>/<archivo>` con soporte de Range. Solo `instrumental.ogg` y `vocals.ogg`. |
| Seguridad | `MainActivity`, `AndroidManifest.xml` | **Sin permiso INTERNET.** El WebView solo carga el host propio. El micrófono se concede solo a la app y solo audio. Sin respaldo automático de Android (`allowBackup=false`). |
| Pantalla del celular | `android/web/android.css` | Columna única, botones grandes y controles con scroll. El editor tiene botones táctiles, compartidos con el PC. |
| Abrir archivos | `MainActivity.recibirArchivo()` | "Abrir con" y "Compartir con Solfy" desde WhatsApp, Drive o Archivos. Selector del sistema en *Elegir archivo…* |

## Pasar una versión nueva de PC a Android
1. Si cambió `app/preload.js` (la API `window.solfy`), replicar el cambio en `android/web/bridge.js` y, si hace falta, en `Puente.kt`.
2. Si cambiaron `app/lib/library.js`, `package.js` o `midi.js`, replicar el cambio en los `.kt` y en `PaqueteTest.kt`.
3. Si cambió la línea de OSMD en `index.html`, ajustar la inserción en `app/build.gradle.kts` (el build falla con un aviso si pasa).
4. Subir `versionName` y `versionCode` en `app/build.gradle.kts` (0.4.0 → `versionCode = 400`).
5. Escribir `android/notas/<versión>.md`.

## Firma
**Siempre la misma clave.** Si cambia, Android no deja instalar la versión nueva encima de la anterior: habría que desinstalar, y eso borra la biblioteca del celular.
- La clave está en `%USERPROFILE%\AndroidDev\solfy-firma\` (`solfy-release.jks` y `clave.txt`), **fuera del repo**. Haz una copia de seguridad.
- Para que GitHub Actions publique el APK firmado con esa clave, carga los secretos en *Settings → Secrets and variables → Actions*: `SOLFY_KEYSTORE_B64` (el `.jks` en base64), `SOLFY_KEYSTORE_PASS`, `SOLFY_KEY_ALIAS` y `SOLFY_KEY_PASS`. Sin ellos, el workflow compila y prueba, pero no sube el APK.

## Compilar y probar en este PC
Entorno en `%USERPROFILE%\AndroidDev`: Java 17, Gradle 8.14.3, SDK 35 y el emulador `SolfyPrueba` (Android 14, x86_64). Ocupa unos 8 GB. A diferencia de JabsDLP, no hace falta NDK ni WSL, porque Solfy Android no lleva código nativo.
```powershell
$d="$env:USERPROFILE\AndroidDev"; $env:JAVA_HOME="$d\jdk17"; $env:ANDROID_HOME="$d\sdk"
$env:Path="$d\jdk17\bin;$d\gradle-8.14.3\bin;$d\sdk\platform-tools;$d\sdk\emulator;$env:Path"
cd android; gradle testDebugUnitTest assembleDebug
emulator -avd SolfyPrueba -no-snapshot-save -no-boot-anim
adb install -r app\build\outputs\apk\debug\app-debug.apk
```
- Pasar un paquete: `adb push cancion.solfy /sdcard/Download/` y abrirlo desde *Elegir archivo…*
- Inspeccionar la interfaz: `chrome://inspect` (solo en el APK debug).
- Log: `adb logcat -s Solfy-ui`
