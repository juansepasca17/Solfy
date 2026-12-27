'use strict';

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, ipcMain, dialog, Menu, nativeTheme, shell } = require('electron');
const { lyricsSearchUrl } = require('./lib/lyrics-search');
const security = require('./lib/security');
const appProtocol = require('./lib/protocol');
const { Library, AUDIO_EXTENSIONS } = require('./lib/library');
const { EngineRunner } = require('./lib/engine-runner');
const { Packager } = require('./lib/package');
const { Takes } = require('./lib/takes');

// Sin reporte de fallos ni servicios en segundo plano de Chromium.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('no-pings');

// El instalador local de vista previa permite el banco en un perfil explícito.
// Las compilaciones de distribución ignoran el interruptor y las variables de prueba.
const packagedPreviewSmoke = app.isPackaged && require('./package.json').localPreview === true &&
  app.commandLine.hasSwitch('solfy-smoke-local') && path.isAbsolute(process.env.SOLFY_USERDATA || '');
const allowSmoke = !app.isPackaged || packagedPreviewSmoke;
if (allowSmoke && process.env.SOLFY_USERDATA) app.setPath('userData', process.env.SOLFY_USERDATA);

appProtocol.registerPrivileged();
security.install();

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;
let library = null;
let runner = null;
let packager = null;
let takes = null;

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function fromApp(event) {
  const url = (event.senderFrame && event.senderFrame.url) || '';
  if (!security.isAppUrl(url)) throw new Error('Origen no permitido');
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    fromApp(event);
    return fn(...args);
  });
}

function registerIpc() {
  let pendingAudio=null;
  handle('library:confirmAudio', async (ticket,opts)=>{
    if(!pendingAudio || pendingAudio.ticket!==ticket) throw Error('Vuelve a elegir el audio.');
    const {file}=pendingAudio;
    pendingAudio=null;
    return opts ? importOne(file,opts) : null;
  });
  handle('library:list', () => library.list());
  handle('library:load', (id) => library.load(id));

  handle('library:pick', async (opts = {}) => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Elige canciones',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Canciones, paquetes Solfy y MIDI', extensions: [...AUDIO_EXTENSIONS, 'solfy', 'mid', 'midi', 'kar'] },
        { name: 'Audio', extensions: AUDIO_EXTENSIONS },
        { name: 'Paquete Solfy', extensions: ['solfy'] },
        { name: 'MIDI', extensions: ['mid', 'midi', 'kar'] },
      ],
    });
    if (r.canceled) return [];
    if(opts.ask && r.filePaths.length===1 && AUDIO_EXTENSIONS.includes(path.extname(r.filePaths[0]).slice(1).toLowerCase())) {
      const file=r.filePaths[0], ticket=require('node:crypto').randomUUID();
      pendingAudio={file,ticket};
      return [{kind:'pending',ticket,title:path.parse(file).name}];
    }
    const added = [];
    for (const p of r.filePaths) {
      try {
        added.push(await importOne(p, opts));
      } catch (error) {
        added.push({ kind: 'error', title: path.basename(p), error: error.message });
      }
    }
    return added;
  });

  handle('library:importPath', (p, opts = {}) => importOne(p, opts));

  handle('library:exportMusicXml', async (id, mode, xml) => {
    if (typeof xml !== 'string' || xml.length > 20 * 2 ** 20 || !xml.startsWith('<?xml') || !xml.includes('<score-partwise')) throw new Error('Partitura inválida');
    const song = library.song(id);
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar partitura (MusicXML)',
      defaultPath: `${safeName(song.title)}${mode === 'learning' ? ' (aprendizaje)' : ''}.musicxml`,
      filters: [{ name: 'MusicXML', extensions: ['musicxml', 'xml'] }],
    });
    if (r.canceled || !r.filePath) return false;
    await fs.promises.writeFile(r.filePath, xml, 'utf8');
    return true;
  });

  // ---- mis tomas: se guardan solo a pedido, dentro de la carpeta de la canción ----
  handle('takes:save', (id, mime, b64, position) => {
    if (typeof b64 !== 'string' || b64.length > 80 * 2 ** 20) throw new Error('Toma inválida');
    return takes.save(id, mime, Buffer.from(b64, 'base64'),position);
  });
  handle('takes:list', () => takes.list());
  handle('takes:read', (id, file) => takes.read(id, file));
  handle('takes:delete', (id, file) => takes.remove(id, file));
  handle('takes:export', async (id, file) => {
    const src = takes.path(id, file);
    const song = library.song(id) || {};
    const ext = path.extname(file);
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar tu toma como archivo',
      defaultPath: `${safeName(song.title || 'toma')} - mi toma${ext}`,
      filters: [{ name: 'Audio', extensions: [ext.slice(1)] }],
    });
    if (r.canceled || !r.filePath) return false;
    await fs.promises.copyFile(src, r.filePath);
    return true;
  });

  // ---- paquete .solfy (para el celular u otro PC) ----
  handle('library:exportPackage', async (id, selection = null) => {
    const song = library.song(id);
    const suffix = !selection ? '' :
      [1, 2, 3, 4].includes(selection.voice) ? ` (voz ${selection.voice})` : ' (selección)';
    const r = await dialog.showSaveDialog(win, {
      title: 'Exportar para el celular',
      defaultPath: `${safeName(song.title)}${suffix}.solfy`,
      filters: [{ name: 'Paquete Solfy', extensions: ['solfy'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const buf = packager.exportSong(id, { selection });
    await fs.promises.writeFile(r.filePath, buf);
    return { path: r.filePath, mb: Math.round((buf.length / 2 ** 20) * 10) / 10 };
  });

  handle('library:exportAllPackages', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Carpeta donde guardar los paquetes', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths.length) return null;
    let count = 0;
    for (const s of library.list().filter((x) => x.status === 'ready')) {
      await fs.promises.writeFile(path.join(r.filePaths[0], `${safeName(s.title)}.solfy`), packager.exportSong(s.id));
      count++;
    }
    return { count, dir: r.filePaths[0] };
  });

  // ---- respaldo completo ----
  handle('backup:export', async () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar respaldo de Solfy',
      defaultPath: `Solfy-respaldo-${stamp}.solfybackup`,
      filters: [{ name: 'Respaldo de Solfy', extensions: ['solfybackup'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const { buffer, songs } = packager.exportBackup();
    await fs.promises.writeFile(r.filePath, buffer);
    return { songs, mb: Math.round((buffer.length / 2 ** 20) * 10) / 10 };
  });

  handle('backup:import', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Restaurar respaldo', properties: ['openFile'], filters: [{ name: 'Respaldo de Solfy', extensions: ['solfybackup'] }] });
    if (r.canceled || !r.filePaths.length) return null;
    return packager.importBackup(await readLimited(r.filePaths[0], 4 * 1024 ** 3));
  });

  handle('library:retry', (id) => {
    library.dir(id);
    if (library.song(id)?.status !== 'error' || !fs.existsSync(library.sourceFile(id))) {
      throw new Error('No hay un archivo local pendiente de reintento');
    }
    runner.enqueue(id);
    return true;
  });

  handle('library:delete', async (id) => {
    library.dir(id);
    await runner.cancelAndWait(id);
    library.delete(id);
    return true;
  });

  handle('library:rename', (id, title) => {
    const clean = String(title || '').trim().slice(0, 120);
    if (!clean) throw new Error('Título vacío');
    return library.update(id, { title: clean });
  });

  handle('library:exportMidi', async (id, mode, selection) => {
    const song = library.song(id);
    const src = library.midiPath(id, mode);
    const bytes=selection==null ? null : library.selectedMidi(id,selection);
    const safe = safeName(song.title || 'melodia')+(bytes?' (selección)':'');
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar MIDI',
      defaultPath: `${safe}${mode === 'learning' ? ' (aprendizaje)' : ''}.mid`,
      filters: [{ name: 'MIDI', extensions: ['mid'] }],
    });
    if (r.canceled || !r.filePath) return false;
    if(bytes) await fs.promises.writeFile(r.filePath,bytes);
    else fs.copyFileSync(src, r.filePath);
    return true;
  });

  handle('engine:setDevice', (device) => {
    runner.setDevice(device);
    return true;
  });
  handle('engine:setProfile', (profile) => runner.setProfile(profile));
  handle('engine:setGpuLoad', (load) => runner.setGpuLoad(load));
  handle('engine:setPaused', (paused) => runner.setPaused(paused));
  handle('engine:prioritize', (id) => {
    library.dir(id);
    runner.prioritize(id);
  });
  handle('engine:setQueuedDevice', (id, device) => {
    library.dir(id);
    runner.setQueuedDevice(id, device);
  });

  // Nombres de las GPU (Electron) + si el motor puede usar DirectML y tiene los modelos ONNX.
  handle('engine:gpuInfo', async () => {
    const names = await gpuNames();
    const dev = await runner.devices();
    return { names, available: dev.dml && dev.models && names.length > 0, dml: dev.dml, models: dev.models };
  });

  handle('engine:cancel', (id) => {
    library.dir(id);
    runner.cancel(id);
    return true;
  });

  handle('notes:save', (id, mode, notes) => library.saveNotes(id, mode, notes));
  handle('notes:restore', (id, mode) => library.restoreNotes(id, mode));
  handle('lyrics:save', (id, words, source) => library.saveLyrics(id, words, source));
  handle('lyrics:draft', (id, text) => library.saveLyricDraft(id, text));
  handle('lyrics:search', (query) => shell.openExternal(lyricsSearchUrl(query)));
  handle('lesson:open', (number) => {
    const videos = ['Jp4vZ7mY0bs','XKV2PgZfZKg','65HqPwttEEQ','UJNCYH8Ac0c','phnJpGkoGkc','Vcg-EQdJN7g','J7iP0r4uvpk'];
    if (!Number.isInteger(number) || !videos[number-1]) throw Error('Clase desconocida');
    return shell.openExternal('https://www.youtube.com/watch?v='+videos[number-1]);
  });
  ipcMain.on('lyrics:paste', (event) => {
    if (win?.isFocused() && event.sender === win.webContents &&
        event.senderFrame === win.webContents.mainFrame && security.isAppUrl(event.senderFrame.url))
      win.webContents.paste();
  });

  handle('scores:add', (entry) => library.addScore(entry));
  handle('scores:list', () => library.scores());
  handle('scores:csv', async (songId) => {
    const rows = library.scores().filter(s => !songId || s.songId === songId);
    if (!rows.length) throw Error('No hay intentos para exportar.');
    const r = await dialog.showSaveDialog(win, {
      title: 'Exportar historial de canto', defaultPath:'Solfy-historial.csv',
      filters:[{ name:'CSV', extensions:['csv'] }],
    });
    if (r.canceled || !r.filePath) return false;
    await fs.promises.writeFile(r.filePath,require('./lib/history-csv')(rows),'utf8');
    return true;
  });

  handle('app:info', () => ({ version: app.getVersion(), dark: nativeTheme.shouldUseDarkColors }));
}

/** GPUs físicas según Electron (sin el renderizador por software de Microsoft). */
async function gpuNames() {
  try {
    const info = await app.getGPUInfo('complete');
    return (info.gpuDevice || []).filter((d) => d.vendorId !== 0x1414 && d.deviceString && !/Basic Render/i.test(d.deviceString)).map((d) => d.deviceString);
  } catch {
    return [];
  }
}

function safeName(title) {
  return String(title || 'cancion').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 100) || 'cancion';
}

async function readLimited(p, max) {
  const st = await fs.promises.stat(p);
  if (!st.isFile() || st.size > max) throw new Error('El archivo es demasiado grande');
  return fs.promises.readFile(p);
}

/** Importa según la extensión: MP3 se procesa; .solfy y .mid quedan listos al instante. */
async function importOne(p, opts) {
  if (typeof p !== 'string') throw new Error('Archivo inválido');
  const ext = path.extname(p).toLowerCase();
  if (ext === '.solfy') {
    const { song, updated } = await packager.importPackage(await readLimited(p, 300 * 1024 ** 2));
    return { ...song, kind: 'package', updated };
  }
  if (ext === '.mid' || ext === '.midi' || ext === '.kar') {
    const { song } = await packager.importMidi(await readLimited(p, 5 * 1024 ** 2), path.basename(p));
    return { ...song, kind: 'midi' };
  }
  if (ext === '.solfybackup') {
    const res = await packager.importBackup(await readLimited(p, 4 * 1024 ** 3));
    return { kind: 'backup', ...res };
  }
  const song = await library.importAudio(p, { lyrics: !!opts?.lyrics, reference:opts?.reference, repeatedNotes:opts?.repeatedNotes });
  runner.enqueue(song.id);
  return { ...song, kind: 'audio' };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'Solfy',
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#151618' : '#e9e9eb',
    icon: path.join(__dirname, 'renderer', 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
      devTools: !app.isPackaged,
      backgroundThrottling: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  if (!app.isPackaged) {
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
    });
    win.webContents.on('console-message', (e) => {
      if (e.level === 'warning' || e.level === 'error') console.log(`[renderer:${e.level}] ${e.message} (${e.sourceId}:${e.lineNumber})`);
    });
  }
  win.loadURL('app://solfy/index.html');
}

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  security.hardenSession();
  library = new Library(app.getPath('userData'));
  packager = new Packager(library, app.getVersion());
  takes = new Takes(library);
  runner = new EngineRunner(library, (ev) => send('engine:event', ev));
  runner.paused = true;
  runner.restore();
  gpuNames().then((names) => (runner.hardwareGpu = names.length > 0));
  appProtocol.install(library);
  registerIpc();
  createWindow();
  if (allowSmoke && process.env.SOLFY_SMOKE) require('./scripts/smoke')({ win, library, runner, packager });
});

app.on('before-quit', () => runner && runner.shutdown());
app.on('window-all-closed', () => app.quit());
