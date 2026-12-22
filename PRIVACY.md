# Privacidad

El procesamiento de audio, el canto y la sincronización de letras funcionan localmente.

- **Sin conexión por defecto.** La interfaz bloquea las conexiones de red (`http`, `https`, `ws`, `wss`, `ftp`). Los modelos vienen en el instalador y el motor corre en modo offline (`HF_HUB_OFFLINE=1`).
- **Búsqueda externa opcional en PC.** «Buscar en Google» abre el navegador predeterminado con el texto visible y la palabra «letra». Revisa el título antes de enviarlo. Se aplican las políticas de Google y del navegador, que podría guardar el historial. No se adjunta audio, ninguna ruta local ni el texto de la letra. Solfy solo recibe el texto que pegues o el archivo que elijas. No supervisa el portapapeles.
- **Sin telemetría, sin reportes de fallos, sin actualizaciones automáticas.** Las versiones nuevas se descargan a mano desde GitHub Releases.
- **Tus archivos se quedan en tu PC**, en `%APPDATA%\Solfy\`:
  - `library\<id>\`: copia del MP3, pistas separadas, notas, MIDI y letra.
  - `scores.json`: tu historial de puntajes.
  - Las preferencias (tema, notación, latencia) se guardan en el almacenamiento local de la app.
- **Micrófono.** Se usa para cantar y calibrar. Una toma puede grabarse temporalmente en memoria para escucharla. Al elegir «Guardar toma» se conserva en la carpeta local de la canción. Se puede borrar o exportar desde Historial. Las tomas no se incluyen en los paquetes .solfy ni en los respaldos.
- **Borrar datos:** el botón "Borrar" de cada canción elimina su carpeta y sus puntajes. Para borrar todo, desinstala Solfy y elimina `%APPDATA%\Solfy\`.

## Cómo comprobarlo

Con Solfy abierto y procesando o reproduciendo una canción, en PowerShell:

```powershell
Get-Process Solfy, solfy-engine -ErrorAction SilentlyContinue |
  ForEach-Object { Get-NetTCPConnection -OwningProcess $_.Id -ErrorAction SilentlyContinue }
```

No debería aparecer ninguna conexión. También puedes desconectar el Wi-Fi: todo sigue funcionando igual.
