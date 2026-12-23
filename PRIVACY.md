# Privacidad

El procesamiento de audio, el canto y la sincronización de letras funcionan localmente.

En Solfy y Vocalia, las rutinas funcionan sin micrófono y guardan los días marcados en este dispositivo. Al elegir una clase de Natalia Bliss se abre su enlace público de YouTube en una aplicación externa. Se aplican las políticas de esa aplicación. No se envían grabaciones, progreso ni datos de canciones al abrir la clase. No hay carga previa de vídeos.

- **Sin conexión por defecto.** La interfaz bloquea las conexiones de red (`http`, `https`, `ws`, `wss`, `ftp`). Los modelos vienen en el instalador y el motor corre en modo offline (`HF_HUB_OFFLINE=1`).
- **Búsqueda externa opcional en PC.** «Buscar en Google» abre el navegador predeterminado con el texto visible y la palabra «letra». Revisa el título antes de enviarlo. Se aplican las políticas de Google y del navegador, que podría guardar el historial. No se adjunta audio, ninguna ruta local ni el texto de la letra. Solfy solo recibe el texto que pegues o el archivo que elijas. No supervisa el portapapeles.
- **Sin telemetría, sin reportes de fallos, sin actualizaciones automáticas.** Las versiones nuevas se descargan a mano desde GitHub Releases.
- **Tus archivos se quedan en tu PC**, en `%APPDATA%\Solfy\`:
  - `library\<id>\`: copia del archivo de audio, pistas separadas, notas, MIDI y letra.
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

### Prueba de micrófono y borradores de letra

La prueba de nota sostenida usa el micrófono elegido durante el intento. Procesa las lecturas en memoria sin crear grabaciones ni entradas del historial. El módulo de cálculo experimental se carga de los recursos locales de Solfy.

Guardar sin sincronizar crea lyrics-draft.json dentro de la carpeta local de la canción en Windows. El borrador se conserva al editar la letra sincronizada. No se incluye en los paquetes .solfy ni en las copias .solfybackup. Se elimina al borrar la canción. La letra sincronizada sí forma parte del paquete que exportes.

### Vocalia y comparación de tomas en Windows

Vocalia conserva hasta 300 resultados de ejercicios en el almacenamiento local de la aplicación, sin audio. Puedes eliminarlos con «Borrar resultados de Vocalia». El CSV de Solfy se genera a petición e incluye títulos y mediciones de práctica. Si lo compartes, revisa antes su contenido.

Al guardar una toma, Solfy puede guardar junto al audio un archivo JSON con el segundo inicial y la velocidad para facilitar la comparación. Se elimina junto con la toma. Ni las tomas ni esos datos se incluyen en los paquetes de canciones o copias de la biblioteca. La comparación procesa localmente el audio seleccionado.

La búsqueda de respuestas del coro se ejecuta en el equipo. Se conserva por canción la lista local de intervalos en segundos, el modo elegido y la preferencia de escucha. La selección de voz acompaña al puntaje y al CSV. Los repasos de Vocalia pueden incluir el identificador local de la canción, el inicio del fragmento y las notas repetidas. No se envían a ningún servicio.

El informe vocal guarda valores resumidos junto con el intento en el historial local. Puedes desactivarlo en Ajustes. La comparación desde el resultado usa la toma temporal en memoria. «Guardar toma» conserva el archivo de audio por separado.
