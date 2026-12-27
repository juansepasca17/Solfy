'use strict';
// Prueba de humo (solo desarrollo): SOLFY_SMOKE=<ruta.mp3> SOLFY_SMOKE_OUT=<carpeta> npm start
// Importa el MP3, espera el procesamiento, abre la práctica, reproduce y guarda capturas.

const fs = require('fs');
const path = require('path');
const os = require('os');
const { app } = require('electron');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function smoke({ win, library, runner, packager }) {
  const mp3 = process.env.SOLFY_SMOKE;
  const out = process.env.SOLFY_SMOKE_OUT || path.join(app.getPath('temp'), 'solfy-smoke');
  fs.mkdirSync(out, { recursive: true });
  let connected=true;
  process.stdout.on('error',error=>{
    if(error.code!=='EPIPE') throw error;
    connected=false;
  });
  const log = (...a) => { if(connected) console.log('[smoke]', ...a); };
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const shot = async (name) => {
    capturing = true;
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, name), img.toPNG());
    log('captura', name);
    // el intervalo de 100 ms que llega tarde por la captura se evalúa en el siguiente tick
    setTimeout(() => (capturing = false), 150);
    step = `después de ${name}`;
  };

  // Bloqueo del proceso principal: si un setInterval de 100 ms llega tarde, algo lo bloqueó.
  // Las capturas (capturePage + toPNG) bloquean el proceso principal por sí mismas: se excluyen.
  let maxLag = 0;
  let step = 'inicio';
  let capturing = false;
  let expected = Date.now() + 100;
  const lagTimer = setInterval(() => {
    const now = Date.now();
    const lag = now - expected;
    if (lag > 250) log(`bloqueo ${lag} ms durante: ${capturing ? 'captura (se ignora)' : step}`);
    if (!capturing) maxLag = Math.max(maxLag, lag);
    expected = now + 100;
  }, 100);

  try {
    await new Promise((r) => (win.webContents.isLoading() ? win.webContents.once('did-finish-load', r) : r()));
    await sleep(800);
    if (process.env.SOLFY_SMOKE_REFERENCE === '1') {
      const assert=require('node:assert/strict');
      const dialog=require('electron').dialog;
      const pick=dialog.showOpenDialog;
      const file=path.join(out,'ejemplo.wav');
      fs.writeFileSync(file,'fixture');
      runner.setPaused(true);
      try {
        dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});
        await js("document.querySelector('#btn-import').click()");
        await sleep(450);
        assert.equal(await js("document.querySelector('#reference-dialog').open"),true);
        await shot('antes-de-procesar.png');
        await js("document.querySelector('#reference-text').value='primera segunda';document.querySelector('#reference-dialog .primary').click()");
        await sleep(600);
        const id=runner.queue.at(-1);
        assert.equal(library.song(id).lyricsRequested,true);
        fs.writeFileSync(path.join(library.dir(id),'lyrics.json'),JSON.stringify([{word:'primera',start:1,end:2},{word:'segunda',start:2,end:3}]));
        assert.equal(await library.alignReference(id,4),null);
        assert.ok(fs.existsSync(path.join(library.dir(id),'lyrics.orig.json')));
        log('referencia antes de procesar OK');
      } finally { dialog.showOpenDialog=pick; }
      return app.exit(0);
    }
    if (process.env.SOLFY_SMOKE_PULSE === '1') {
      const assert = require('node:assert/strict');
      const click = selector => js(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
      const waitFor = async expression => {
        for (let i=0;i<120;i++) {
          if (await js(expression)) return;
          await sleep(120);
        }
        throw Error('No se cumplió '+expression);
      };
      await click('#home-vocalia');
      await waitFor("!!document.querySelector('.voc-nav button:nth-child(2)')");
      await click('#voc-routines');
      await click('#breath-start');
      await click('#routine .primary');
      assert.equal(await js("document.querySelector('#routine .primary').textContent"),'Reanudar');
      await click('#routine .voc-actions button:nth-child(3)');
      await sleep(300);
      await shot('respiracion.png');
      await js("document.querySelector('#routine').close()");
      await click('.routine-panel .primary');
      await click('#routine .voc-actions button:nth-child(3)');
      assert.match(await js("document.querySelector('#routine-title').textContent"),/espalda/);
      await sleep(300);
      await shot('espalda.png');
      await js("document.querySelector('#routine').close()");
      await click('.voc-nav button:nth-child(2)');
      await click('.voc-grid button:nth-child(7)');
      await js(`const tempo=document.querySelector('#voc-tempo');
        tempo.value='80'; tempo.dispatchEvent(new Event('change')); true`);
      await click('.voc-card > .voc-actions button:first-child');
      await waitFor("!!document.querySelector('.voc-motif .current')");
      await shot('pulso-demostracion.png');

      await js(`(async()=>{
        const context = new AudioContext();
        await context.resume();
        const sink = context.createMediaStreamDestination();
        const tone = context.createOscillator();
        const gain = context.createGain();
        tone.frequency.value=220; gain.gain.value=0;
        tone.connect(gain).connect(sink);
        tone.start();
        let seen;
        const observer = new MutationObserver(() => {
          const cue=document.querySelector('#note-pattern .current[data-pulse-voice]');
          if(!cue || cue===seen) return;
          seen=cue;
          const time=context.currentTime+0.015;
          gain.gain.setValueAtTime(0.2,time);
          gain.gain.setValueAtTime(0,time+0.3);
        });
        observer.observe(document.querySelector('#note-pattern'),{attributes:true,subtree:true});
        Object.defineProperty(navigator.mediaDevices,'getUserMedia',{
          configurable:true,value:async()=>sink.stream.clone(),
        });
        window.stopPulseTest = () => {
          observer.disconnect();
          delete navigator.mediaDevices.getUserMedia;
          return context.close();
        };
        return true;
      })()`);
      try {
        await js("Array.from(document.querySelectorAll('.voc-card button')).find(b=>b.textContent==='Probar variante').click(); true");
        await click('#warm-ready');
        await click('#note-start');
        await waitFor("document.querySelector('#note-state').textContent.includes('entradas a tiempo')");
        const result=await js("document.querySelector('#note-state').textContent");
        assert.match(result,/100\/100 · 3 de 3 entradas a tiempo · 1\/1 pausas respetadas/);
        assert.equal(await js("document.querySelectorAll('#note-pattern .pulse-good').length"),4);
        const entry=await js("JSON.parse(localStorage.getItem('vocalia.intentos.v1')).at(-1)");
        assert.deepEqual([entry.lesson,entry.transfer,entry.metric,entry.tempo,entry.points],[7,true,'pulse-onset-v1',80,100]);
        await shot('pulso-variante.png');
        await click('#note-close');
        log('OK ejercicio de pulso',result);
      } finally {
        await js('window.stopPulseTest()');
      }
      return;
    }
    if (process.env.SOLFY_SMOKE_CURRICULUM === '1') {
      const assert = require('node:assert/strict');
      const click = selector => js(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
      const byText = (scope, label) => js(`Array.from(document.querySelectorAll(${JSON.stringify(scope+' button')})).find(
        button => button.textContent === ${JSON.stringify(label)}).click(); true`);
      await click('#home-vocalia');
      for (let i=0;i<40 && !(await js("!!document.querySelector('.voc-guide')"));i++) await sleep(100);
      await byText('.voc-guide','5 minutos');
      await byText('.voc-guide','Pausar tiempo');
      assert.equal(await js("document.querySelector('.voc-guide output').textContent"), '1:00');
      await byText('.voc-guide','Siguiente paso');
      await byText('.voc-guide','Siguiente paso');
      await shot('sesion-guiada.png');
      await byText('.voc-guide','Abrir Explorar');
      await byText('.voc-card','Partitura');
      for (let i=0;i<40 && !(await js("!!document.querySelector('#vocalia-score svg')"));i++) await sleep(100);
      assert.ok(await js("document.querySelector('#vocalia-score').open && !!document.querySelector('#vocalia-score svg')"));
      await shot('miniatura-partitura.png');
      await byText('#vocalia-score','Cerrar');
      await byText('.voc-guide','Cerrar sesión guiada');
      await click('.voc-nav button:nth-child(3)');
      await js("const pick=document.querySelector('.voc-card select'); pick.value='69'; pick.dispatchEvent(new Event('change')); true");
      await byText('.voc-card','Cantar dos segundos');
      await js("document.querySelector('#warm-ready')?.click()");
      await click('#note-start');
      for (let i=0;i<52 && await js("document.querySelector('#note-harmonics').hidden");i++) await sleep(120);
      assert.match(await js("document.querySelector('#note-harmonics').textContent"), /H1 · 4[34]\d Hz/);
      await shot('laboratorio-armonicos.png');
      await click('#note-close');
      log('OK sesión de 5 minutos, partitura y análisis de armónicos');
      return;
    }
    if (process.env.SOLFY_SMOKE_IMPOSTOR === '1') {
      const assert = require('node:assert/strict');
      await js("document.querySelector('#home-vocalia').click(); true");
      for (let i = 0; i < 40 && !(await js("!!document.querySelector('.voc-nav button:nth-child(4)')")); i++) await sleep(100);
      await js("document.querySelector('.voc-nav button:nth-child(4)').click(); true");
      const answers = '[data-impostor-choices]';
      assert.equal(await js(`document.querySelectorAll('${answers} button:disabled').length`), 3);
      await js("document.querySelector('[data-impostor-play]').click(); true");
      for (let i = 0; i < 40 && await js(`document.querySelectorAll('${answers} button:disabled').length`); i++) await sleep(150);
      await js(`document.querySelector('${answers} button:nth-child(2)').click(); true`);
      assert.match(await js("document.querySelector('.voc-card [role=status]').textContent"), /¡Bien!/);
      await shot('impostor.png');
      await js("Array.from(document.querySelectorAll('.voc-card button')).find(b => b.textContent==='Cantar la nota correcta').click(); true");
      await js("document.querySelector('#warm-ready')?.click();true");
      await sleep(250);
      assert.equal(await js("document.querySelector('#note-check').open"), true);
      await js("document.querySelector('#note-close').click(); true");
      await js("Array.from(document.querySelectorAll('.voc-card button')).find(b => b.textContent==='Otra ronda').click(); true");
      assert.equal(await js(`document.querySelectorAll('${answers} button:disabled').length`), 3);
      await js("document.querySelector('[data-vocal-game=chorus]').click(); document.querySelector('.voc-card .primary').click(); true");
      assert.match(await js("document.querySelector('#note-help').textContent"), /segunda voz/);
      const captureGame=async (title,file)=>{
        assert.equal(await js("document.querySelector('.voc-card h2').textContent"),title);
        await js("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
        await sleep(250);
        await shot(file);
        const preview=await win.webContents.capturePage();
        fs.writeFileSync(path.join(out,'mini-'+file),preview.resize({width:560}).toPNG());
      };
      await captureGame('El coro perdido','coro-perdido.png');
      await js("document.querySelector('#note-close').click(); true");
      await sleep(150);
      await js("document.querySelector('[data-vocal-game=sonero]').click(); document.querySelector('.voc-card .primary').click(); true");
      assert.match(await js("document.querySelector('#note-pattern').textContent"), /CantaPausaCantaCanta/);
      await captureGame('Duelo de soneros','duelo-soneros.png');
      await js("document.querySelector('#note-close').click(); true");
      log('OK juegos de Vocalia, corrección opcional, segunda voz e improvisación');
      return;
    }
    if (process.env.SOLFY_SMOKE_IDLE === '1') {
      const assert = require('node:assert/strict');
      const active = () => js("document.querySelector('.view.active').id");
      const loaded = () => js("!!document.querySelector('#view-vocalia .voc-nav')");
      const sample = async view => {
        await sleep(1500);
        assert.equal(await active(), 'view-' + view);
        app.getAppMetrics();
        const cpu = [], memory = [];
        for (let i=0;i<10;i++) {
          await sleep(1000);
          const metrics = app.getAppMetrics();
          cpu.push(metrics.reduce((sum,m)=>sum+m.cpu.percentCPUUsage,0));
          memory.push(metrics.reduce((sum,m)=>sum+m.memory.workingSetSize,0)/1024);
        }
        const mean = values => (values.reduce((a,b)=>a+b,0)/values.length).toFixed(2);
        log(view, 'CPU %',mean(cpu),'suma memoria residente MiB',mean(memory));
      };
      assert.equal(await loaded(),false);
      await sample('library');
      for(let i=0;i<10;i++) {
        await js("document.querySelector('#home-vocalia').click()");
        await sleep(200);
        assert.equal(await active(),'view-vocalia');
        if(!i) await sample('vocalia');
        assert.equal(await loaded(),true);
        await js("document.querySelector('#home-solfy').click()");
        assert.equal(await active(),'view-library');
      }
      await sample('library');
      log('OK');
      return;
    }
    if (process.env.SOLFY_SMOKE_DEVICE) runner.setDevice(process.env.SOLFY_SMOKE_DEVICE);
    if (process.env.SOLFY_SMOKE_FORMATS === '1') {
      const assert = require('node:assert/strict');
      const { dialog } = require('electron');
      const badAudio = path.join(out, 'dañado.m4a');
      fs.writeFileSync(badAudio, Buffer.from('archivo sin audio'));
      const pick = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [path.join(out, 'sin-importar.txt'), badAudio, path.join(mp3, 'clip-aac.m4a'), path.join(mp3, 'clip.opus')],
      });
      runner.setPaused(true);
      try {
        await js("document.querySelector('#btn-import').click(); true");
        for (let i = 0; i < 30 && library.list().length !== 3; i++) await sleep(200);
        assert.deepEqual(library.list().map(s => s.status), ['queued', 'queued', 'queued']);
        const opus = library.list().find(s => s.sourceExt === 'opus');
        assert.ok(opus);
        runner.prioritize(opus.id);
        await js("document.querySelector('#btn-settings').click(); true");
        for (let i = 0; i < 30 && !(await js("document.querySelector('#settings-dialog').open")); i++) await sleep(100);
        await js(`for (const [id, value] of [['set-process-profile','economy'], ['set-gpu-load','quiet']]) {
          const field = document.getElementById(id);
          field.value = value;
          field.dispatchEvent(new Event('change', { bubbles: true }));
        }
        document.querySelector('#set-close').click(); true`);
        for (let i = 0; i < 10 && (runner.profile !== 'economy' || runner.gpuLoad !== 'quiet'); i++) await sleep(100);
        assert.equal(runner.profile, 'economy');
        assert.equal(runner.gpuLoad, 'quiet');
        const m4a = library.list().find(s => s.title === 'clip-aac');
        await js(`var devicePicker = document.querySelector('.song[data-id="${m4a.id}"] select');
          devicePicker.value = 'cpu'; devicePicker.dispatchEvent(new Event('change', { bubbles: true })); true`);
        for (let i = 0; i < 10 && library.song(m4a.id).queuedDevice !== 'cpu'; i++) await sleep(100);
        assert.equal(library.song(m4a.id).queuedDevice, 'cpu');
        runner.setPaused(false);
        assert.equal(runner.current.id, opus.id);
        for (let i = 0; i < 600 && library.list().some(s => ['queued', 'processing'].includes(s.status)); i++) await sleep(500);
        for (const song of library.list()) log(song.title, song.status, song.error || '');
        const ready = library.list().filter(s => s.status === 'ready');
        assert.equal(ready.length, 2);
        const engineLog = fs.readFileSync(path.join(library.dir(opus.id), 'engine.log'), 'utf8');
        assert.match(engineLog, /hilos [12] ·/);
        if (library.song(opus.id).device.pitch === 'gpu') assert.match(engineLog, /intensidad GPU quiet/);
        assert.equal(library.song(m4a.id).device.pitch, 'cpu');
        assert.equal(library.list().find(s => s.title === 'dañado').status, 'error');
        for (const song of ready) {
          await js(`document.querySelector('.song[data-id="${song.id}"] [data-act=open]').click(); true`);
          for (let i = 0; i < 30 && !(await js("document.querySelector('#view-practice').classList.contains('active')")); i++) await sleep(200);
          assert.ok(await js('window.__solfyStatus().hasVoice'));
          assert.ok(packager.exportSong(song.id).length > 0);
          await js("document.querySelector('[data-view=library]').click(); true");
        }
        log('OK formatos mixtos, pausa, prioridad, fallo y exportación');
      } finally {
        dialog.showOpenDialog = pick;
      }
      return;
    }
    let song = library.list().find((s) => s.status === 'ready');
    const ext = path.extname(mp3 || '').toLowerCase();
    if (!song && (ext === '.solfy' || ext === '.mid')) {
      step = 'importar paquete o MIDI';
      const buf = fs.readFileSync(mp3);
      const t0 = Date.now();
      ({ song } = ext === '.solfy' ? await packager.importPackage(buf) : await packager.importMidi(buf, path.basename(mp3)));
      log(`importado ${ext} en ${Date.now() - t0} ms:`, song.title, song.status);
    } else if (!song) {
      song = await library.importAudio(mp3, { lyrics: process.env.SOLFY_SMOKE_LYRICS === '1' });
      runner.enqueue(song.id);
      await sleep(1500);
      await shot('01-procesando.png');
      const t0 = Date.now();
      step = 'procesando (motor) y fin del procesamiento';
      while (!['ready', 'error'].includes(library.song(song.id).status)) {
        if (Date.now() - t0 > 40 * 60 * 1000) throw new Error('timeout procesando');
        await sleep(2000);
      }
      log('estado', library.song(song.id).status, library.song(song.id).error || '', `${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    if (process.env.SOLFY_SMOKE_EXPORT) {
      step = 'exportar paquete';
      const t0 = Date.now();
      const buf = packager.exportSong(song.id);
      fs.writeFileSync(process.env.SOLFY_SMOKE_EXPORT, buf);
      log(`paquete exportado: ${(buf.length / 2 ** 20).toFixed(1)} MB en ${Date.now() - t0} ms`);
    }
    await js(`document.querySelector('[data-view=library]').click()`);
    await sleep(600);
    await shot('02-biblioteca.png');
    if (process.env.SOLFY_SMOKE_VOICES === '1') {
      const assert=require('node:assert/strict');
      const {parseMidi}=require('../lib/midi');
      const {dialog}=require('electron');
      const click=selector=>js(`document.querySelector('${selector}').click(); true`);
      await library.saveNotes(song.id,'normal',[
        {note:'C4',start:0.5,end:1.5}, {note:'A4',start:1.5,end:2.5},
      ]);
      await js("localStorage.setItem('solfy.settings.v1',JSON.stringify({suggestChorus:false}));document.querySelector('#set-chorus').checked=false;document.querySelector('#set-chorus').dispatchEvent(new Event('change'));true");
      await click('.song [data-act=open]');
      for(let i=0;i<80&&!await js("window.__solfyStatus().hasVoice && document.querySelector('#roll').getBoundingClientRect().height>148");i++) await sleep(100);
      await click('#btn-edit');
      assert.equal(await js("document.querySelector('#editor-bar').hidden"),false);
      const value=Math.round(1000*1.9/library.load(song.id).meta.duration);
      await js(`var knob=document.querySelector('#seek'); knob.value=${value}; knob.dispatchEvent(new Event('input')); knob.dispatchEvent(new Event('change')); true`);
      for(let i=0;i<50&&!await js("Math.abs(window.__solfyStatus().time-1.9)<0.24");i++) await sleep(100);
      await js(`(() => {
        const roll=document.querySelector('#roll'), r=roll.getBoundingClientRect();
        const {view:v,time}=window.__solfyStatus();
        const p={button:0,pointerType:'mouse',bubbles:true,clientX:r.left+r.width/2,
          clientY:r.top+120+(v.hi-69)*(r.height-148)/(v.hi-v.lo)};
        const edge=r.left+r.width/2+(1.5-time)*170+4;
        roll.dispatchEvent(new PointerEvent('pointermove',{...p,clientX:edge}));
        if(roll.style.cursor!=='ew-resize') throw Error('Falta el cursor de ajuste en el borde');
        roll.dispatchEvent(new PointerEvent('pointermove',p));
        if(roll.style.cursor!=='pointer') throw Error('Falta el cursor de selección en la barra');
        roll.dispatchEvent(new PointerEvent('pointerdown',p));
        roll.dispatchEvent(new PointerEvent('pointerup',p));
        return true;
      })()`);
      assert.equal(await js("document.querySelector('#ed-voice').disabled"),false);
      await js("var lane=document.querySelector('#ed-voice');lane.value='2';lane.dispatchEvent(new Event('change'));true");
      await click('#ed-save');
      for(let i=0;i<30&&!library.load(song.id).notes.some(n=>n.voice===2);i++) await sleep(100);
      assert.equal(library.load(song.id).notes.find(n=>n.voice===2)?.note,'A4');
      await sleep(300);
      await click('#btn-edit');
      assert.equal(await js("document.querySelector('#roll').style.cursor"),'');
      await click('[data-view=library]');
      await click('.song [data-act=open]');
      await sleep(700);
      await js("var voice=document.querySelector('#practice-voice');voice.value='2';voice.dispatchEvent(new Event('change'));true");
      assert.equal(await js("document.querySelector('#practice-voice').value"),'2');
      await shot('03-voz-elegida.png');
      const original=dialog.showSaveDialog, midiPath=path.join(out,'voz2.mid');
      try {
        dialog.showSaveDialog=async()=>({canceled:false,filePath:midiPath});
        await js("window.confirm=()=>true;document.querySelector('#btn-midi').click();true");
        for(let i=0;i<30&&!await js("document.querySelector('#toast').textContent==='MIDI guardado.'");i++) await sleep(100);
        assert.deepEqual(parseMidi(fs.readFileSync(midiPath)).notes.map(n=>n.pitch),[69]);
        const packagePath=path.join(out,'voz2.solfy');
        dialog.showSaveDialog=async()=>({canceled:false,filePath:packagePath});
        await click('#btn-voice-solfy');
        for(let i=0;i<120&&!await js("document.querySelector('#toast').textContent==='Paquete .solfy de la voz 2 guardado.'");i++) await sleep(100);
        const imported=await packager.importPackage(fs.readFileSync(packagePath));
        assert.notEqual(imported.song.id,song.id);
        const copy=library.load(imported.song.id);
        assert.deepEqual(copy.notes.map(n=>n.note),['A4']);
        assert.deepEqual(copy.notes,copy.notesLearning);
        assert.equal(copy.media.vocals,false);
        assert.equal(library.load(song.id).notes.length,2);
      } finally {
        dialog.showSaveDialog=original;
        await js('delete window.confirm');
      }
      log('OK cursor local y voz 2 guardada, reabierta y exportada sola en MIDI y .solfy');
      return;
    }
    if (process.env.SOLFY_SMOKE_CHORUS === '1') {
      const assert = require('node:assert/strict');
      const click = selector => js(`document.querySelector('${selector}').click(); true`);
      await click('.song [data-act=open]');
      for(let i=0;i<40 && !(await js("document.querySelector('#role-dialog').open"));i++) await sleep(250);
      await shot('coro.png');
      const count=await js("document.querySelectorAll('#role-list div').length");
      log('tramos detectados',count);
      assert.ok(count>=2);
      if(process.env.SOLFY_EXPECT_CHORUS)assert.equal(count,Number(process.env.SOLFY_EXPECT_CHORUS));
      await click('#role-list button');
      await sleep(500);
      await click('#role-lead');
      await sleep(250);
      assert.ok(await js("!document.querySelector('#btn-edit').disabled"));
      const cue = await js("JSON.parse(localStorage.getItem('solfy.roles.'+"+JSON.stringify(song.id)+")).spans[0]");
      const seek = async t=>{
        const value=Math.round(1000*t/library.load(song.id).meta.duration);
        await js(`var knob=document.querySelector('#seek');knob.value=${value};knob.dispatchEvent(new Event('input'));knob.dispatchEvent(new Event('change'));true`);
        await sleep(250);
      };
      await seek(cue.a+1);
      await click('#btn-play');
      await sleep(4250);
      assert.equal(await js("document.querySelector('#hud-label').textContent"),'Descanso');
      assert.ok(await js("window.__solfyStatus().playing && window.__solfyStatus().hasVoice"));
      await shot('descanso.png');
      await seek(cue.b+0.5);
      assert.equal(await js("document.querySelector('#hud-label').textContent"),'Escucha');
      await click('#btn-stop');
      await click('[data-view=library]');
      await click('.song [data-act=open]');
      await sleep(1500);
      assert.ok(await js("!document.querySelector('#role-dialog').open && !document.querySelector('#btn-edit').disabled"));
      await click('#role-open');
      await js("document.querySelector('#role-mode').value='all'");
      await click('#role-save');
      assert.ok(await js("!document.querySelector('#btn-edit').disabled"));
      log('OK coro');
      return;
    }
    if (process.env.SOLFY_SMOKE_VOCALIA === '1') {
      const assert = require('node:assert/strict');
      assert.ok(app.commandLine.hasSwitch('use-fake-device-for-media-stream'));
      const click = selector => js(`document.querySelector('${selector}').click(); true`);
      await click('#home-vocalia');
      await sleep(500);
      await shot('vocalia-route.png');
      await click('.voc-nav button:nth-child(2)');
      await click('.voc-grid button:nth-child(2)');
      await js("const select=document.querySelector('.voc-card select'); select.value='69';select.dispatchEvent(new Event('change'));true");
      await sleep(300);
      await shot('vocalia-explore.png');
      await click('.voc-card > .voc-actions .primary');
      await js("document.querySelector('#warm-ready')?.click()");
      await click('#note-start');
      await sleep(5500);
      const seq = await js("document.querySelector('#note-state').textContent");
      log('secuencia',seq);
      assert.match(seq,/50\/100/);
      await click('#note-close');
      await sleep(250);
      await click('.voc-nav button:nth-child(3)');
      await js("const sel=document.querySelector('.voc-card select'); sel.value='69';sel.dispatchEvent(new Event('change'));true");
      await click('.voc-card > .voc-actions .primary');
      await js("document.querySelector('#warm-ready')?.click()");
      await click('#note-start');
      await sleep(5300);
      await shot('vocalia-voz.png');
      await click('#note-close');
      await sleep(300);
      const result=await js("document.querySelector('.voc-card [role=status]').textContent");
      log(result);
      assert.match(result,/La4.*\/100/);
      await click('#home-solfy');
      await click('.song [data-act=open]');
      await sleep(1300);
      await js("const seek=document.querySelector('#seek');seek.value='326';seek.dispatchEvent(new Event('input'));seek.dispatchEvent(new Event('change'));true");
      await click('[data-play=sing]');
      await js("document.querySelector('#warm-ready')?.click()");
      await sleep(600);
      await click('#btn-play');
      await sleep(10500);
      await click('#btn-stop');
      await sleep(800);
      assert.ok(await js("document.querySelector('#result-dialog').open && !document.querySelector('#res-coach').hidden"));
      await click('#res-coach');
      await sleep(500);
      await shot('vocalia-frase.png');
      await click('.voc-card > .voc-actions button:first-child');
      await sleep(600);
      await click('.voc-card > .voc-actions .primary');
      await js("document.querySelector('#warm-ready')?.click()");
      await click('#note-start');
      await sleep(9000);
      await shot('vocalia-repaso.png');
      assert.match(await js("document.querySelector('#note-state').textContent"),/100/);
      await click('#note-close');
      await sleep(250);
      assert.match(await js("document.querySelector('.voc-card').textContent"),/Repasos de/);
      await click('.voc-card > .voc-actions button:last-child');
      await sleep(250);
      assert.ok(await js("document.querySelector('#view-practice').classList.contains('active')"));
      log('OK recorrido de frase',await js('window.__solfyStatus().time'));
      await click('[data-view=history]');
      await sleep(400);
      const {dialog}=require('electron');
      const saved=dialog.showSaveDialog;
      try {
        const csv=path.join(out,'history.csv');
        dialog.showSaveDialog=async()=>({filePath:csv,canceled:false});
        await click('#history-csv');
        await sleep(400);
        assert.ok(fs.readFileSync(csv,'utf8').includes('notas_acertadas'));
        log('OK exportación CSV');
      } finally { dialog.showSaveDialog=saved; }
      return;
    }
    if (process.env.SOLFY_SMOKE_NOTE === '1') {
      const assert = require('node:assert/strict');
      assert.ok(app.commandLine.hasSwitch('use-fake-device-for-media-stream'));
      const click = id => js(`document.getElementById('${id}').click(); true`);
      await click('btn-settings');
      await sleep(600);
      await js("if(!document.querySelector('#set-wasm').checked)document.querySelector('#set-wasm').click()");
      await click('btn-note-check');
      await js("document.querySelector('#note-target').value='69'");
      await click('note-start');
      await sleep(2600);
      await shot('01-note-live.png');
      await sleep(2700);
      const status = await js("['note-state','note-live','note-detail'].map(i=>document.getElementById(i).textContent).join(' ')");
      log(status);
      assert.match(status,/Rust \/ WASM/);
      if (process.env.SOLFY_SIGNAL === 'silence') assert.match(status,/Faltó una señal/);
      else if (process.env.SOLFY_SIGNAL === 'clip') assert.match(status,/saturación/);
      else {
        // El dispositivo simulado en tiempo real puede perder una lectura.
        assert.match(status,/^(98|99|100)\/100 · La4 En el centro/);
        assert.match(status,/Rust \/ WASM · (9[5-9]|100) %/);
      }
      await shot('02-note-result.png');
      await click('note-start');
      await click('note-close');
      await sleep(400);
      assert.equal(await js("document.querySelector('#note-check').open"),false);
      log('OK prueba de nota');
      return;
    }
    if (process.env.SOLFY_SMOKE_DSP === '1') {
      const result = await js(`(async()=>{
        const {preparePitch,pitchNode}=await import('./js/mic.js');
        const url=window.solfy.mediaUrl('${song.id}','vocals.ogg');
        const bytes=await (await fetch(url)).arrayBuffer();
        const results=[];
        for(const rate of [44100,48000]){
          const decoder=new OfflineAudioContext(1,128,rate);
          const audio=await decoder.decodeAudioData(bytes.slice(0));
          const ctx=new OfflineAudioContext(1,audio.length,rate);
          const module=await preparePitch(ctx,true);
          if(!module) throw Error('WASM no cargado');
          const source=ctx.createBufferSource();
          source.buffer=audio;
          const mono=ctx.createGain();
          mono.channelCount=1;
          mono.channelCountMode='explicit';
          source.connect(mono);
          const streams=[null,module,{}].map(yin=>{
            const node=pitchNode(ctx,yin);
            const s={node,backend:'js',frames:[]};
            node.port.onmessage=({data})=>{
              if(data.backend)s.backend=data.backend;
              else s.frames.push(data);
            };
            mono.connect(node).connect(ctx.destination);
            return s;
          });
          source.start();
          await ctx.startRendering();
          await new Promise(r=>setTimeout(r,400));
          const expected=Math.floor(Math.ceil(audio.length/128)*128/1024);
          for(const [idx,s] of streams.entries()){
            if(s.backend!==(idx===1?'wasm':'js')||s.frames.length!==expected)
              throw Error([idx,s.backend,s.frames.length,expected].join('/'));
            for(const [j,f] of s.frames.entries())for(const k of ['t','f','clarity','rms'])
              if(f[k]!==streams[0].frames[j][k])throw Error('Diferencia '+k+' '+j);
            s.node.disconnect(); s.node.port.close();
          }
          results.push({rate,expected,voiced:streams[0].frames.filter(f=>f.f>0).length});
        }
        return results;
      })()`);
      log('OK JS, WASM y recuperación',JSON.stringify(result));
      return;
    }

    step = 'abrir práctica';
    await js(`document.querySelector('.song[data-id="${song.id}"] [data-act=open]').click()`);
    await sleep(5100);
    await js("if(document.querySelector('#role-dialog').open) document.querySelector('#role-all').click();true");
    if (process.env.SOLFY_SMOKE_TEXT && process.env.SOLFY_USERDATA) {
      const assert = require('node:assert/strict');
      const source=fs.readFileSync(process.env.SOLFY_SMOKE_TEXT,'utf8').replace(/\r\n?/g,'\n');
      const click=id=>js("document.querySelector("+JSON.stringify(id)+").click(); true");
      await click('#btn-paste-lyrics');
      await js("window.confirm=msg=>!msg.includes('repeticiones');document.querySelector('#lyrics-text').value="+JSON.stringify(source)+";document.querySelector('#lyrics-apply').click();true");
      await sleep(800);
      const saved=library.load(song.id);
      assert.ok(saved.lyricSource===source,'Texto original distinto');
      await click('[data-view=library]');
      await sleep(400);
      const buf=packager.exportSong(song.id);
      await packager.importPackage(buf);
      assert.ok(library.load(song.id).lyricSource===source,'Texto distinto tras reimportar');
      await click('.song [data-act=open]');
      await sleep(3000);
      await js("if(document.querySelector('#role-dialog').open) document.querySelector('#role-all').click();true");
      const w=saved.lyrics.find(x=>!x.pending && x.start>=Number(process.env.SOLFY_SMOKE_TIME||0) && x.end-x.start>0.32);
      assert.ok(w);
      const pos=Math.round(500*(w.start+w.end)/saved.meta.duration);
      await js("const slider=document.querySelector('#seek');slider.value="+pos+";slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new Event('change'));true");
      await sleep(600);
      await shot('reloj.png');
      assert.ok(await js("!document.querySelector('#lyric-clock').hidden && document.querySelector('#lyric-clock strong').textContent==="+JSON.stringify(w.word)),'Revisar reloj');
      assert.ok(await js("document.querySelector('#show-subtitles').click(); document.querySelector('#lyric-clock').hidden && document.querySelector('#show-lyrics').checked"));
      assert.ok(await js("document.querySelector('#show-subtitles').click(); !document.querySelector('#lyric-clock').hidden"));
      log('OK reloj, texto y reimportación',saved.lyrics.length,saved.lyrics.filter(x=>x.pending).length);
      return;
    }
    if (process.env.SOLFY_SMOKE_REVIEW && process.env.SOLFY_USERDATA) {
      const assert = require('node:assert/strict');
      const prior = library.load(song.id).lyrics;
      const click = id => js(`document.getElementById('${id}').click(); true`);
      await click('btn-paste-lyrics');
      await click('lyrics-review');
      assert.equal(await js("document.querySelector('#review-dialog').open"), true);
      const count = await js("document.querySelector('#review-count').textContent");
      assert.equal(count, '1 de ' + process.env.SOLFY_SMOKE_REVIEW);
      await sleep(350);
      await shot('02-revision.png');
      await click('review-play');
      await sleep(750);
      assert.ok(await js("!document.querySelector('#review-audio').paused"));
      const heard = await js("document.querySelector('#review-audio').currentTime");
      const target = await js("Number(document.querySelector('#review-time').value)");
      assert.ok(heard >= Math.max(0,target-0.65) && heard < target+2);
      await click('review-play');
      const start = await js("Number(document.querySelector('#review-time').value)");
      if (await js("document.querySelector('#review-suggest').hidden")) {
        await click('review-next');
        await click('review-prev');
        await js("document.querySelector('#review-time').stepUp()");
      } else await click('review-suggest');
      const adjusted = await js("Number(document.querySelector('#review-time').value)");
      assert.notEqual(adjusted,start);
      await click('review-save');
      await sleep(500);
      const expected = structuredClone(prior);
      expected.find(w => w.start === start).start = adjusted;
      assert.deepEqual(library.load(song.id).lyrics, expected);
      await click('btn-paste-lyrics');
      await click('lyrics-undo');
      await sleep(500);
      assert.deepEqual(library.load(song.id).lyrics, prior);
      log('OK revisión, audio, guardar y deshacer', count, start, adjusted);
      return;
    }
    if (process.env.SOLFY_SMOKE_LYRIC_UI === '1') {
      const assert = require('node:assert/strict');
      const { shell } = require('electron');
      const original = shell.openExternal;
      const prior = library.load(song.id).lyrics;
      let requested;
      try {
        shell.openExternal = async url => { requested = new URL(url); };
        await js("document.querySelector('#btn-find-lyrics').click(); document.querySelector('#lyrics-open').click()");
        await sleep(300);
        assert.equal(requested.origin, 'https://www.google.com');
        assert.equal(requested.searchParams.get('q'), song.title.replace(/_/g, ' ') + ' letra');
        await shot('02-busqueda.png');
        await js(`window.dispatchEvent(new Event('focus')); window.confirm=()=>true;
          document.querySelector('#lyrics-text').value='[00:04.50]Una prueba';
          document.querySelector('#lyrics-apply').click()`);
        await sleep(600);
        assert.equal(library.load(song.id).lyrics[0].start, 4.5);
        await js("document.querySelector('#btn-paste-lyrics').click();document.querySelector('#lyrics-undo').click()");
        await sleep(600);
        assert.deepEqual(library.load(song.id).lyrics, prior);
        log('OK búsqueda simulada, LRC y deshacer');
        if (process.env.SOLFY_SMOKE_ONLY_LYRICS === '1') return;
      } finally {
        shell.openExternal = original;
        await js('delete window.confirm');
      }
    }
    await js(`document.querySelector('#show-curve').click()`);
    await js(`document.querySelector('#btn-play').click()`);
    await sleep(3500);
    await shot('03-practica-claro.png');
    await js(`document.querySelector('#btn-theme').click()`);
    await sleep(500);
    await shot('04-practica-oscuro.png');
    await js(`document.querySelector('[data-diff=learning]').click()`);
    await sleep(1500);
    await shot('05-aprendizaje-oscuro.png');

    // zoom: con zoom la vista se achica y sigue la melodía; en 0 vuelve a toda la canción
    step = 'zoom';
    const zm = await js(`(async () => {
      const z = document.querySelector('#roll-zoom'), w = (ms) => new Promise(r => setTimeout(r, ms));
      const v = () => window.__solfyStatus().view;
      z.value = 100; z.dispatchEvent(new Event('input')); await w(1200);
      const a = v(); await w(2500); const b = v();
      return { conZoom: a, despues: b };
    })()`);
    await shot('05z-zoom.png');
    // letra por palabras (como antes) y de vuelta a sílabas
    await js(`(() => { const s = document.querySelector('#lyrics-by'); s.value = 'word'; s.dispatchEvent(new Event('change')); })()`);
    await sleep(400);
    await shot('05w-letra-palabras.png');
    await js(`(() => { const s = document.querySelector('#lyrics-by'); s.value = 'syllable'; s.dispatchEvent(new Event('change')); })()`);
    log('letra por palabras/sílabas: ok');
    const zm0 = await js(`(async () => {
      const z = document.querySelector('#roll-zoom'), w = (ms) => new Promise(r => setTimeout(r, ms));
      const v = () => window.__solfyStatus().view;
      z.value = 0; z.dispatchEvent(new Event('input')); await w(300);
      return { sinZoom: v() };
    })()`);
    Object.assign(zm, zm0);
    log('zoom:', JSON.stringify(zm));
    const spanZ = zm.conZoom.hi - zm.conZoom.lo;
    if (!(spanZ < zm.conZoom.fullHi - zm.conZoom.fullLo && spanZ >= 13.9)) throw new Error('el zoom no achicó la vista');
    if (zm.sinZoom.lo !== zm.sinZoom.fullLo || zm.sinZoom.hi !== zm.sinZoom.fullHi) throw new Error('zoom 0 no muestra toda la canción');

    // frases: siguiente / repetir; cuenta regresiva y metrónomo
    step = 'frases';
    const fr = await js(`(async () => {
      document.querySelector('#btn-play').click(); await new Promise(r => setTimeout(r, 300)); // pausa
      document.querySelector('#phrase-next').click(); await new Promise(r => setTimeout(r, 300));
      const t1 = window.__solfyStatus().time;
      document.querySelector('#phrase-loop').click(); await new Promise(r => setTimeout(r, 300));
      const enBucle = document.querySelector('#phrase-loop').classList.contains('on');
      document.querySelector('#metronome').click();
      document.querySelector('#btn-play').click();
      await new Promise(r => setTimeout(r, 600));
      const duranteCuenta = window.__solfyStatus().playing;
      const etiqueta = document.querySelector('#hud-label').textContent;
      await new Promise(r => setTimeout(r, 3500));
      const despues = window.__solfyStatus();
      document.querySelector('#phrase-loop').click(); document.querySelector('#metronome').click();
      return { t1, enBucle, duranteCuenta, etiqueta, despues: despues.playing, tiempo: despues.time };
    })()`);
    log('frases y cuenta regresiva:', JSON.stringify(fr));
    if (!(fr.t1 > 1 && fr.enBucle && fr.duranteCuenta === false && /Entra en/.test(fr.etiqueta) && fr.despues)) throw new Error('frases o cuenta regresiva no funcionan');

    // medición real: 440 Hz por el procesador de tono con +12 semitonos debe salir ~880 Hz
    const peak = await js(`(async () => {
      const ctx = new AudioContext();
      const { default: S } = await import('./vendor/signalsmith/SignalsmithStretch.mjs');
      const st = await S(ctx);
      const osc = ctx.createOscillator(); osc.frequency.value = 440;
      const an = ctx.createAnalyser(); an.fftSize = 8192;
      const mute = ctx.createGain(); mute.gain.value = 0;
      osc.connect(st); st.connect(an); an.connect(mute); mute.connect(ctx.destination);
      st.schedule({ active: true, semitones: 12 }); osc.start();
      await new Promise(r => setTimeout(r, 1500));
      const bins = new Float32Array(an.frequencyBinCount); an.getFloatFrequencyData(bins);
      let best = 0; for (let i = 1; i < bins.length; i++) if (bins[i] > bins[best]) best = i;
      await ctx.close();
      return Math.round(best * ctx.sampleRate / an.fftSize);
    })()`);
    log('440 Hz con +12 semitonos sale a:', peak, 'Hz');
    if (Math.abs(peak - 880) > 15) throw new Error('el cambio de tono no da 880 Hz');

    // tono: +2 semitonos -> la pista también sube (Signalsmith), y se vuelve a 0
    step = 'cambio de tono';
    await js(`document.querySelector('#tr-up').click(); document.querySelector('#tr-up').click()`);
    await sleep(2500);
    const st2 = await js(`window.__solfyStatus()`);
    log('tono +2:', JSON.stringify({ shift: st2.shift, active: st2.shiftActive, latency: st2.shiftLatency, playing: st2.playing, time: st2.time }));
    if (st2.hasAudio && !(st2.shift === 2 && st2.shiftActive)) throw new Error('la pista no cambió de tono');
    await shot('05a-tono.png');
    await js(`document.querySelector('#tr-down').click(); document.querySelector('#tr-down').click()`);
    await sleep(800);
    const st3 = await js(`window.__solfyStatus()`);
    if (st3.shift !== 0 || st3.shiftActive || st3.shiftLatency !== 0) throw new Error('el tono no volvió a 0: ' + JSON.stringify(st3));

    // partitura: sola y junto a las barras
    step = 'partitura';
    await js(`document.querySelector('[data-view-mode=score]').click()`);
    let scoreInfo = '';
    for (let i = 0; i < 60 && !/Tonalidad|No se pudo/.test(scoreInfo); i++) {
      await sleep(500);
      scoreInfo = await js(`document.querySelector('#score-info').textContent`);
    }
    const svgNotes = await js(`document.querySelectorAll('#score svg .vf-stavenote, #score svg g.vf-stavenote').length`);
    log('partitura:', scoreInfo, '| notas dibujadas:', svgNotes);
    if (!/Tonalidad/.test(scoreInfo)) throw new Error('la partitura no se dibujó: ' + scoreInfo);
    await sleep(1500);
    await shot('05b-partitura.png');
    await js(`document.querySelector('[data-view-mode=both]').click()`);
    await sleep(1500);
    await shot('05c-ambas.png');
    await js(`document.querySelector('[data-view-mode=roll]').click()`);

    // mezclas disponibles y "Original (con cantante)" si la canción tiene voz separada
    const mixes = await js(`[...document.querySelectorAll('#mix option')].filter(o => !o.disabled).map(o => o.value)`);
    log('mezclas disponibles:', mixes.join(', '));
    if (mixes.includes('original')) {
      await js(`(() => { const s = document.querySelector('#mix'); s.value = 'original'; s.dispatchEvent(new Event('change')); })()`);
      await sleep(1500);
      const st1 = await js(`window.__solfyStatus()`);
      log('mezcla original activada:', JSON.stringify(st1));
      if (st1.hasVoice && Math.abs(st1.voiceTime - st1.time) > 0.15) throw new Error(`voz desfasada ${(st1.voiceTime - st1.time).toFixed(3)} s`);
    } else {
      log('estado reproductor:', JSON.stringify(await js(`window.__solfyStatus()`)));
    }

    // Tu turno (si hay micrófono)
    await js(`(() => { const s = document.querySelector('#seek'); s.value = String(Math.round(30 / ${library.song(song.id).duration} * 1000)); s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); })()`);
    await sleep(300);
    await js(`document.querySelector('[data-play=sing]').click(); document.querySelector('#warm-ready')?.click()`);
    await sleep(6800);
    await shot('06-tu-turno.png');
    const st = await js(`({ t: document.querySelector('#time').textContent, note: document.querySelector('#hud-note').textContent, label: document.querySelector('#hud-label').textContent })`);
    log('hud', JSON.stringify(st));

    await js(`document.querySelector('#btn-stop').click()`);
    await sleep(800);
    await shot('07-resultado.png');
    if (process.env.SOLFY_SMOKE_COMPARE) {
      const assert = require('node:assert/strict');
      assert.ok(await js("document.querySelector('#res-report').open && !document.querySelector('#res-report').hidden"));
      assert.match(await js("document.querySelector('#res-report-values').textContent"), /Error absoluto mediano/);
      assert.ok(library.scores().some(s => typeof s.report?.voicedPct === 'number'));
      assert.ok(await js("!document.querySelector('#res-take-compare').hidden"));
      await js("document.querySelector('#res-take-compare').click(); true");
      for (let i=0;i<50 && !(await js("!!document.querySelector('#compare-take fieldset:not([disabled])')"));i++) await sleep(120);
      assert.ok(await js("!!document.querySelector('#compare-take fieldset:not([disabled])')"));
      assert.equal(await js('window.solfy.takes.list().then(t => t.length)'), 0);
      await shot('07-comparacion-directa.png');
      await js("document.querySelector('#ab-close').click(); true");
    }
    log('toma grabada disponible:', await js(`!document.querySelector('#res-take-row').hidden`));
    {
      // 💾 Guardar toma -> Historial → Mis tomas (escuchar, exportar con diálogo simulado y borrar)
      await js(`document.querySelector('#res-take-save').click()`);
      await sleep(1200);
      const lista = await js(`window.solfy.takes.list()`);
      log('mis tomas:', lista.length, lista[0] && lista[0].bytes + ' bytes');
      if (!lista.length) throw new Error('la toma no se guardó');
      const { dialog } = require('electron');
      const orig = dialog.showSaveDialog;
      const dest = path.join(process.env.SOLFY_SMOKE_OUT || os.tmpdir(), 'mi-toma' + path.extname(lista[0].file));
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: dest });
      const exportada = await js(`window.solfy.takes.export(${JSON.stringify(lista[0].songId)}, ${JSON.stringify(lista[0].file)})`);
      dialog.showSaveDialog = orig;
      log('toma exportada:', exportada, fs.existsSync(dest) ? fs.statSync(dest).size + ' bytes' : 'NO');
      globalThis.__smokeTake = lista[0];
    }
    await js(`document.querySelector('#result-dialog').open && document.querySelector('#res-close').click()`);

    // Editor: modo Normal, pausa en t=1.2 s, buscar la nota bajo la línea central y subirla un semitono
    await js(`document.querySelector('[data-play=listen]').click(); document.querySelector('[data-diff=normal]').click()`);
    await sleep(800);
    const dir = library.dir(song.id);
    // letra de prueba solo si la canción no trae una transcripción real
    if (!fs.existsSync(path.join(dir, 'lyrics.json'))) {
      fs.writeFileSync(path.join(dir, 'lyrics.json'), JSON.stringify([{ word: 'Do', start: 0.05, end: 0.4 }, { word: 're', start: 0.5, end: 0.9 }, { word: 'mi', start: 1.0, end: 1.4 }]));
    }
    await js(`document.querySelector('[data-view=library]').click()`);
    await sleep(300);
    await js(`document.querySelector('.song[data-id="${song.id}"] [data-act=open]').click()`);
    await sleep(1200);
    const seek = await js(`(() => { const s = document.querySelector('#seek'); s.value = String(Math.round(1.2 / ${library.song(song.id).duration} * 1000)); s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); return s.value; })()`);
    log('seek', seek);
    await js(`document.querySelector('#btn-edit').click()`);
    await sleep(300);
    const rect = await js(`(() => { const r = document.querySelector('#roll').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
    const cx = Math.round(rect.x + rect.w / 2 + 5);
    let edited = false;
    for (let y = Math.round(rect.y + 110); y < rect.y + rect.h - 10 && !edited; y += 8) {
      win.webContents.sendInputEvent({ type: 'mouseDown', x: cx, y, button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: cx, y, button: 'left', clickCount: 1 });
      await sleep(40);
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Up' });
      await sleep(40);
      edited = await js(`!document.querySelector('#ed-save').disabled`);
    }
    log('editor: nota editada =', edited);
    if (edited) {
      await js("document.querySelector('#ed-lyric').click()");
      if(!await js("document.querySelector('#edit-text').open")) throw Error('No se abrió el editor de texto');
      await js("document.querySelector('#edit-text-value').value='prueba'; document.querySelector('#edit-text .primary').click()");
      await sleep(150);
    }
    await shot('10-editor.png');
    if (edited) {
      await js(`document.querySelector('#ed-save').click()`);
      await sleep(800);
      const saved = library.load(song.id);
      if(!saved.lyrics.some(w=>w.word==='prueba')) throw Error('No se guardó el texto editado');
      log('editor: guardado, notas =', saved.notes.length, 'backup =', saved.edited.normal, 'midi bytes =', fs.statSync(library.midiPath(song.id, 'normal')).size);
    }
    await js(`document.querySelector('#btn-edit').click()`);
    await js(`document.querySelector('#result-dialog').open && document.querySelector('#res-history').click(); document.querySelector('[data-view=history]').click()`);
    await sleep(800);
    await js(`document.querySelector('[data-take-play]') && document.querySelector('[data-take-play]').click()`);
    await sleep(1200);
    log('toma sonando en Mis tomas:', await js(`document.querySelector('[data-take-play]') && document.querySelector('[data-take-play]').textContent`));
    await shot('08-historial.png');
    if (process.env.SOLFY_SMOKE_COMPARE) {
      await js("document.querySelector('[data-take-compare]').click()");
      await sleep(1700);
      const state = await js("document.querySelector('#ab-state').textContent");
      log('comparación',state);
      if (!/Diferencia mediana|Poco canto/.test(state)) throw Error(state);
      await js("document.querySelector('#ab-relative').click();document.querySelector('#ab-dtw').click();document.querySelector('#ab-ref').click()");
      await sleep(700);
      if (!await js("document.querySelector('#ab-state').textContent.includes('350 ms')")) throw Error('DTW');
      await shot('08-comparar.png');
      await js("document.querySelector('#ab-voice').click()");
      await sleep(600);
      await js("document.querySelector('#ab-close').click()");
    }
    {
      const t = globalThis.__smokeTake;
      if (t) {
        await js(`window.solfy.takes.remove(${JSON.stringify(t.songId)}, ${JSON.stringify(t.file)})`);
        log('tomas después de borrar:', (await js(`window.solfy.takes.list()`)).length);
      }
    }
    await js(`document.querySelector('#btn-theme').click()`);
    await js(`document.querySelector('#btn-settings').click()`);
    await sleep(600);
    await shot('09-ajustes.png');
    log(`bloqueo máximo del proceso principal: ${maxLag} ms`);
    if (maxLag > 1000) throw new Error(`el proceso principal se bloqueó ${maxLag} ms`);
    log('OK');
  } catch (e) {
    log('FALLÓ', e.stack || e);
    process.exitCode = 1;
  } finally {
    clearInterval(lagTimer);
    app.quit();
  }
};
