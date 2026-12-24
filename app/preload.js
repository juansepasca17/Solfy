'use strict';
// Puente mínimo entre la interfaz y el proceso principal. La interfaz no tiene acceso a Node.
// La interfaz solo conoce `window.solfy`: en Android lo crea android/bridge.js con la misma forma.

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const invoke = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

// El portapapeles solo se consulta con una pulsación real dentro del diálogo.
// No se expone una API de lectura al renderer ni se sondea en segundo plano.
window.addEventListener('DOMContentLoaded', () => {
  const field = document.querySelector('#lyrics-text');
  document.querySelector('#lyrics-paste')?.addEventListener('click', event => {
    if (!event.isTrusted || !field?.closest('dialog[open]')) return;
    field.focus();
    field.select();
    ipcRenderer.send('lyrics:paste');
  });
});

contextBridge.exposeInMainWorld('solfy', {
  platform: { name: 'pc', canProcess: true, canExportPackage: true },
  mediaUrl: (id, file) => `app://solfy/media/${encodeURIComponent(id)}/${encodeURIComponent(file)}`,
  library: {
    list: invoke('library:list'),
    load: invoke('library:load'),
    pick: invoke('library:pick'),
    confirmAudio: invoke('library:confirmAudio'),
    importFile: (file, opts) => {
      if (!(file instanceof File)) return Promise.reject(new Error('Archivo inválido'));
      return ipcRenderer.invoke('library:importPath', webUtils.getPathForFile(file), opts);
    },
    retry: invoke('library:retry'),
    remove: invoke('library:delete'),
    rename: invoke('library:rename'),
    exportMidi: invoke('library:exportMidi'),
    exportMusicXml: invoke('library:exportMusicXml'),
    exportPackage: invoke('library:exportPackage'),
    exportAllPackages: invoke('library:exportAllPackages'),
  },
  backup: { export: invoke('backup:export'), import: invoke('backup:import') },
  takes: { save: invoke('takes:save'), list: invoke('takes:list'), read: invoke('takes:read'), remove: invoke('takes:delete'), export: invoke('takes:export') },
  engine: {
    cancel: invoke('engine:cancel'),
    setDevice: invoke('engine:setDevice'),
    setProfile: invoke('engine:setProfile'),
    setGpuLoad: invoke('engine:setGpuLoad'),
    setPaused: invoke('engine:setPaused'),
    prioritize: invoke('engine:prioritize'),
    setQueuedDevice: invoke('engine:setQueuedDevice'),
    gpuInfo: invoke('engine:gpuInfo'),
    onEvent: (cb) => {
      const listener = (_e, ev) => cb(ev);
      ipcRenderer.on('engine:event', listener);
      return () => ipcRenderer.removeListener('engine:event', listener);
    },
  },
  notes: {
    save: invoke('notes:save'),
    restore: invoke('notes:restore'),
  },
  lessonVideo: invoke('lesson:open'),
  lyrics: { save: invoke('lyrics:save'), draft: invoke('lyrics:draft'), search: invoke('lyrics:search') },
  scores: { add: invoke('scores:add'), list: invoke('scores:list'), csv: invoke('scores:csv') },
  info: invoke('app:info'),
});
