import { settings } from './settings.js';
import { initTheme, setTheme, toggleTheme, getThemePref } from './theme.js';
import { setNotation, fmtTime } from './notation.js';
import { Practice } from './practice.js';
import { listMics } from './mic.js';
import { bindNoteCheck } from './note-check.js';
import { calibrate } from './calibrate.js';
import { racha } from './racha.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STAGES = {
  starting: 'Iniciando motor…',
  decoding: 'Leyendo audio…',
  separating: 'Separando la voz…',
  saving: 'Guardando pistas…',
  pitch: 'Detectando la melodía…',
  pitch_lyrics: 'Detectando la melodía y la letra…',
  beats: 'Buscando el pulso…',
  notes: 'Creando notas…',
  lyrics: 'Transcribiendo la letra…',
};

// ---------- utilidades ----------
let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3800);
}

initTheme(settings.theme);
setNotation(settings.notation);

// ---------- plataforma (PC o celular) ----------
// El PC procesa MP3; el celular solo abre paquetes .solfy y MIDI (ver android/bridge.js).
const platform = window.solfy.platform || { name: 'pc', canProcess: true, canExportPackage: true };
const canTrain = platform.canTrain ?? platform.canProcess;
document.documentElement.dataset.platform = platform.name;
document.querySelectorAll('[data-platform="process"]').forEach((el) => (el.hidden = !platform.canProcess));
document.querySelectorAll('[data-platform="noprocess"]').forEach((el) => (el.hidden = platform.canProcess));
document.querySelectorAll('[data-platform="export"]').forEach((el) => (el.hidden = !platform.canExportPackage));
document.querySelectorAll('[data-platform="vocalia"]').forEach((el) => (el.hidden = !canTrain));
if (!platform.canProcess) {
  $('#set-device').closest('label').hidden = true;
  $('#gpu-info').hidden = true;
}

// ---------- navegación ----------
let current = 'library';
let vocalia, previousView = 'library';
function showView(name) {
  if (name !== 'practice') window.__solfyClosePracticeControls?.(false);
  if (name !== 'vocalia') {
    previousView = name;
    vocalia?.leave();
  }
  $('#home-solfy').setAttribute('aria-pressed', String(name !== 'vocalia'));
  $('#home-vocalia').setAttribute('aria-pressed', String(name === 'vocalia'));
  $('.tabs').hidden = name === 'vocalia';
  current = name;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  practice.show(name === 'practice');
  if (name === 'history') renderHistory();
  else stopTakePlayer();
  if (name === 'library') renderLibrary();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => !b.disabled && showView(b.dataset.view)));

// ---------- práctica ----------
const practice = new Practice({ toast, onResult: showResult });
const checkNote = bindNoteCheck(practice);
async function enterVocalia(focus = null) {
  if (!canTrain) return;
  showView('vocalia');
  try {
    const { createVocalia } = await import('./vocalia.js');
    if (current !== 'vocalia') return;
    vocalia ??= createVocalia($('#view-vocalia'), practice, checkNote, () => showView('practice'));
    vocalia.show(focus);
  } catch {
    showView(previousView);
    toast('No se pudo abrir Vocalia.');
  }
}
$('#home-vocalia').onclick = () => { if (current !== 'vocalia') enterVocalia(); };
$('#home-solfy').onclick = () => showView(previousView);
// estado de solo lectura del reproductor (pruebas automáticas y diagnóstico)
window.__solfyStatus = () => {
  const p = practice.player;
  return { time: p.time, playing: p.playing, hasAudio: p.hasAudio, hasVoice: p.hasVoice, voiceTime: p.hasVoice ? p.voice.currentTime : null, rate: p.rate, shift: p.shiftSemitones, shiftActive: !!p.shiftActive, shiftLatency: p.shiftLatency, view: { lo: practice.roll.lo, hi: practice.roll.hi, fullLo: practice.roll.fullLo, fullHi: practice.roll.fullHi } };
};

async function openSong(id) {
  try {
    const ok = await practice.open(id);
    if (!ok) return;
    $('#tab-practice').disabled = false;
    showView('practice');
  } catch (e) {
    toast('No se pudo abrir la canción: ' + e.message);
  }
}

// ---------- biblioteca ----------
const progress = new Map(); // id -> {stage, pct, elapsed}

function fmtDuration(sec) {
  if (sec < 60) return `${Math.max(1, Math.round(sec))} s`;
  return `${Math.round(sec / 60)} min`;
}

/** " con GPU" / " con CPU" / " con CPU (la GPU falló)" según meta.device del motor. */
function deviceLabel(d) {
  if (!d) return '';
  if (d.separation === 'gpu' && d.pitch === 'gpu') return ' con GPU';
  if (d.gpu_error) return ' con CPU (la GPU falló)';
  if (d.separation === 'gpu' || d.pitch === 'gpu') return ' con GPU + CPU';
  return ' con CPU';
}

/** "Detectando la melodía… 42% · quedan ~3 min" */
function progressLabel(p) {
  if (!p) return 'Procesando…';
  const pct = Math.round((p.pct || 0) * 100);
  let eta = '';
  if (p.elapsed > 20 && p.pct > 0.05 && p.pct < 1) eta = ` · quedan ~${fmtDuration((p.elapsed * (1 - p.pct)) / p.pct)}`;
  return `${STAGES[p.stage] || 'Procesando…'} ${pct}%${eta}`;
}

async function renderLibrary() {
  const all = await window.solfy.library.list();
  const list = $('#song-list');
  const queued = all.filter(s => s.status === 'queued').sort((a, b) =>
    String(a.queuedAt || a.created).localeCompare(String(b.queuedAt || b.created)));
  const positions = new Map(queued.map((s, index) => [s.id, index + 1]));
  const pause = $('#btn-queue-pause');
  pause.hidden = !platform.canProcess || (!settings.processPaused && !all.some(s => s.status === 'queued' || s.status === 'processing'));
  pause.textContent = settings.processPaused ? 'Reanudar cola' : 'Pausar cola';
  $('#empty-library').hidden = all.length > 0;
  // buscar y ordenar (por intentos o mejor puntaje: según el historial)
  const q = $('#lib-search').value.trim().toLowerCase();
  let songs = q ? all.filter((s) => (s.title || '').toLowerCase().includes(q)) : all;
  const sort = settings.librarySort || 'recent';
  if (sort === 'title') songs = [...songs].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'es'));
  if (sort === 'practiced' || sort === 'best') {
    const scores = await window.solfy.scores.list();
    const per = new Map();
    for (const r of scores) {
      const p = per.get(r.songId) || { n: 0, best: 0 };
      p.n++;
      p.best = Math.max(p.best, r.score);
      per.set(r.songId, p);
    }
    const key = (s) => (per.get(s.id) || { n: 0, best: 0 })[sort === 'practiced' ? 'n' : 'best'];
    songs = [...songs].sort((a, b) => key(b) - key(a));
  }
  list.innerHTML = songs
    .map((s) => {
      const p = progress.get(s.id);
      let sub = '';
      let actions = '';
      if (s.status === 'ready') {
        sub = `${fmtTime(s.duration)}${s.source === 'midi' ? ' · MIDI (solo piano)' : ''}${s.imported && s.source !== 'midi' ? ' · importada' : ''}${s.hasLyrics ? ' · con letra' : ''}${s.processSeconds ? ` · procesada en ${fmtDuration(s.processSeconds)}${deviceLabel(s.device)}` : ''}${s.warning ? ` · <span class="err">${esc(s.warning)}</span>` : ''}`;
        actions = `<button class="btn primary" data-act="open">Practicar</button>${platform.canExportPackage ? `<button class="btn" data-act="export" title="Guardar un paquete .solfy para abrirlo en el celular u otro PC">📱 Exportar</button>` : ''}<button class="btn" data-act="rename">Renombrar</button><button class="btn danger" data-act="delete">Borrar</button>`;
      } else if (s.status === 'processing' || s.status === 'queued') {
        const pct = p ? Math.round(p.pct * 100) : 0;
        sub = `${s.status === 'queued' ? 'En cola · Puesto ' + positions.get(s.id) : esc(progressLabel(p))}<div class="progress"><div data-pct="${pct}"></div></div>`;
        actions = `<button class="btn" data-act="cancel">Cancelar</button>`;
        if (platform.canProcess && positions.get(s.id) > 1) actions += '<button class="btn" data-act="prioritize">Poner primero</button>';
        if (platform.canProcess && s.status === 'queued') {
          actions += `<select data-queue-device aria-label="Dispositivo de procesamiento para ${esc(s.title)}">
            <option value="default">Dispositivo habitual</option>
            <option value="cpu"${s.queuedDevice === 'cpu' ? ' selected' : ''}>CPU</option>
            <option value="gpu"${s.queuedDevice === 'gpu' ? ' selected' : ''}>GPU</option>
          </select>`;
        }
      } else {
        sub = `<span class="err">${esc(s.error || 'Error')}</span>`;
        actions = `<button class="btn" data-act="retry">Reintentar</button><button class="btn danger" data-act="delete">Borrar</button>`;
      }
      return `<div class="song" data-id="${esc(s.id)}"><div class="song-title" title="${esc(s.title)}">${esc(s.title)}</div><div class="song-actions">${actions}</div><div class="song-sub">${sub}</div></div>`;
    })
    .join('');
  // CSP bloquea style="" en el HTML; el ancho se asigna por CSSOM
  list.querySelectorAll('[data-pct]').forEach((d) => (d.style.width = `${d.dataset.pct}%`));
}

$('#song-list').addEventListener('change', async ({ target }) => {
  if (!target.matches('[data-queue-device]')) return;
  try {
    await window.solfy.engine.setQueuedDevice(target.closest('.song').dataset.id, target.value);
  } catch (error) {
    toast(error.message);
    renderLibrary();
  }
});

$('#song-list').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('.song').dataset.id;
  const act = btn.dataset.act;
  try {
    if (act === 'open') await openSong(id);
    if (act === 'retry') await window.solfy.library.retry(id);
    if (act === 'export') {
      const r = await window.solfy.library.exportPackage(id);
      if (r) toast(`Paquete guardado (${r.mb} MB). Pásalo al celular por WhatsApp, Drive o cable y ábrelo con Solfy.`);
      return;
    }
    if (act === 'cancel') await window.solfy.engine.cancel(id);
    if (act === 'prioritize') await window.solfy.engine.prioritize(id);
    if (act === 'rename') {
      const title = btn.closest('.song').querySelector('.song-title');
      const input = document.createElement('input');
      input.value = title.textContent;
      input.maxLength = 120;
      title.replaceWith(input);
      input.focus();
      const done = async (save) => {
        if (save && input.value.trim()) await window.solfy.library.rename(id, input.value.trim());
        renderLibrary();
      };
      input.addEventListener('keydown', (ev) => ev.key === 'Enter' ? done(true) : ev.key === 'Escape' && done(false));
      input.addEventListener('blur', () => done(true));
      return;
    }
    if (act === 'delete') {
      if (!window.confirm('¿Borrar esta canción, sus notas y sus puntajes? No se puede deshacer.')) return;
      await window.solfy.library.remove(id);
      if (practice.id === id) {
        practice.show(false);
        practice.id = null;
        practice.data = null;
        $('#tab-practice').disabled = true;
      }
    }
  } catch (err) {
    toast(err.message);
  }
  renderLibrary();
});

/** Mensaje según lo que se importó (MP3 procesándose, paquete o MIDI listos, respaldo). */
function importedToast(r) {
  if (!r) return;
  if (r.kind === 'error') return toast(`"${r.title}": ${r.error}`);
  if (r.kind === 'package') toast(r.updated ? `"${r.title}" actualizada con las notas y la letra del paquete.` : `"${r.title}" lista para practicar.`);
  else if (r.kind === 'midi') toast(`"${r.title}" lista (MIDI: se practica solo con piano).`);
  else if (r.kind === 'backup') toast(`Respaldo restaurado: ${r.songs} canciones y ${r.scores} intentos nuevos en el historial.`);
  else toast('Canción agregada. Se está procesando…');
}

const repeated=$('#opt-repeated');
repeated.checked=settings.repeatedNotes===true;
repeated.onchange=()=>{settings.repeatedNotes=repeated.checked;};
const askReference=$('#ask-reference');
askReference.checked=settings.askReference!==false;
askReference.onchange=()=>{settings.askReference=askReference.checked;};
function referenceOptions(title,lyrics) {
  const dialog=$('#reference-dialog'), field=$('#reference-text');
  if(dialog.open) return Promise.reject(Error('Termina la importación anterior.'));
  $('#reference-title').textContent=title;
  $('#reference-info').textContent=lyrics?'Si lo dejas vacío, Solfy transcribirá la voz.':'Si lo dejas vacío, se procesará sin letra.';
  $('#reference-search').onclick=async()=>{
    try {await window.solfy.lyrics.search(title.replace(/_/g,' ').slice(0,150));}
    catch(e){$('#reference-info').textContent=e.message;}
  };
  field.value='';
  dialog.returnValue='';
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      resolve(dialog.returnValue==='start'?{lyrics,reference:field.value,repeatedNotes:repeated.checked}:null);
      field.value='';
    };
    dialog.showModal();
    field.focus();
  });
}

$('#btn-import').addEventListener('click', async () => {
  try {
    const lyrics=$('#opt-lyrics').checked;
    const added = await window.solfy.library.pick({ lyrics,repeatedNotes:repeated.checked,ask:platform.canProcess && askReference.checked });
    for(let item of added) {
      if(item.kind==='pending') {
        const opts=await referenceOptions(item.title,lyrics);
        item=await window.solfy.library.confirmAudio(item.ticket,opts);
      }
      if(item) importedToast(item);
    }
  } catch (e) {
    toast(e.message);
  }
  renderLibrary();
});

$('#btn-queue-pause').onclick = async () => {
  const paused = !settings.processPaused;
  try {
    await window.solfy.engine.setPaused(paused);
    settings.processPaused = paused;
    if (paused) toast('La cola se detendrá al terminar la canción actual.');
    renderLibrary();
  } catch (error) {
    toast(error.message);
  }
};

$('#lib-search').addEventListener('input', () => renderLibrary());
$('#lib-sort').value = settings.librarySort || 'recent';
$('#lib-sort').addEventListener('change', (e) => {
  settings.librarySort = e.target.value;
  renderLibrary();
});

$('#btn-backup-export').addEventListener('click', async () => {
  try {
    const r = await window.solfy.backup.export();
    if (r) toast(`Respaldo guardado: ${r.songs} canciones (${r.mb} MB).`);
  } catch (e) {
    toast('No se pudo guardar el respaldo: ' + e.message);
  }
});
$('#btn-backup-import').addEventListener('click', async () => {
  try {
    const r = await window.solfy.backup.import();
    if (r) importedToast({ kind: 'backup', ...r });
    renderLibrary();
  } catch (e) {
    toast('No se pudo restaurar: ' + e.message);
  }
});
$('#btn-export-all').addEventListener('click', async () => {
  try {
    const r = await window.solfy.library.exportAllPackages();
    if (r) toast(`${r.count} paquetes guardados en ${r.dir}.`);
  } catch (e) {
    toast(e.message);
  }
});

const drop = $('#dropzone');
['dragenter', 'dragover'].forEach((ev) =>
  drop.addEventListener(ev, (e) => {
    e.preventDefault();
    drop.classList.add('drag');
  }),
);
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('drag')));
drop.addEventListener('drop', async (e) => {
  e.preventDefault();
  const files=Array.from(e.dataTransfer.files);
  for (const f of files) {
    try {
      const lyrics=$('#opt-lyrics').checked;
      const ask=platform.canProcess && files.length===1 && askReference.checked && /\.(mp3|m4a|opus|ogg|wav|flac)$/i.test(f.name);
      const opts=ask?await referenceOptions(f.name.replace(/\.[^.]+$/,''),lyrics):{lyrics,repeatedNotes:repeated.checked};
      if(opts) importedToast(await window.solfy.library.importFile(f,opts));
    } catch (err) {
      toast(err.message);
    }
  }
  renderLibrary();
});
// evitar que soltar un archivo fuera de la zona navegue
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

window.solfy.engine.onEvent((ev) => {
  if (ev.notice) {
    toast(ev.notice);
    return;
  }
  if (ev.status === 'processing') progress.set(ev.id, { stage: ev.stage, pct: ev.pct || 0, elapsed: ev.elapsed || 0 });
  else progress.delete(ev.id);
  if (ev.status === 'ready') toast('¡Lista! Ya puedes practicar la canción.');
  if (ev.status === 'error' && ev.error !== 'Cancelado') toast('Error al procesar: ' + ev.error);
  if (current === 'library') {
    // actualizar solo la barra si ya existe, para no redibujar todo en cada evento
    const card = document.querySelector(`.song[data-id="${CSS.escape(ev.id)}"]`);
    if (ev.status === 'processing' && card && card.querySelector('.progress')) {
      const pct = Math.round((ev.pct || 0) * 100);
      card.querySelector('.progress > div').style.width = `${pct}%`;
      card.querySelector('.song-sub').firstChild.textContent = progressLabel(progress.get(ev.id));
    } else {
      renderLibrary();
    }
  }
});

// ---------- historial ----------
async function renderHistory() {
  const all = await window.solfy.scores.list();
  const filter = $('#history-filter');
  const songs = new Map(all.map((s) => [s.songId, s.title]));
  const prev = filter.value;
  filter.innerHTML = '<option value="">Todas</option>' + [...songs].map(([id, t]) => `<option value="${esc(id)}">${esc(t)}</option>`).join('');
  filter.value = songs.has(prev) ? prev : '';
  const rows = all.filter((s) => !filter.value || s.songId === filter.value).sort((a, b) => b.date.localeCompare(a.date));

  $('#empty-history').hidden = rows.length > 0;
  $('#history-csv').disabled = !rows.length;
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const scores = rows.map((r) => r.score);
  const full = rows.filter((r) => !r.partial).map((r) => r.score);
  const r = racha(all);
  $('#stats').innerHTML = `<div class="stat racha"><div class="v">🔥 ${r.dias} ${r.dias === 1 ? 'día' : 'días'}</div><div class="k">Racha${r.practicoHoy ? '' : ' (practica hoy para no perderla)'}</div></div>` +
    `<div class="stat"><div class="v">${r.hoy}</div><div class="k">Intentos hoy</div></div>` + [
    ['Intentos', rows.length],
    ['Promedio', scores.length ? avg(scores).toFixed(1) : '–'],
    ['Mejor', scores.length ? Math.max(...scores).toFixed(1) : '–'],
    ['Promedio últimos 5', scores.length ? avg(scores.slice(0, 5)).toFixed(1) : '–'],
    ['Promedio canciones completas', full.length ? avg(full).toFixed(1) : '–'],
  ]
    .map(([k, v]) => `<div class="stat"><div class="v">${esc(v)}</div><div class="k">${esc(k)}</div></div>`)
    .join('');

  $('#history-body').innerHTML = rows
    .map((r) => {
      const d = new Date(r.date);
      const date = `${d.toLocaleDateString('es')} ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
      // los intentos anteriores a la v0.3.1 se calificaron con el criterio estricto
      const nivel = { relaxed: ' · relajada', normal: '', strict: ' · estricta' }[r.level || 'strict'];
      const role = (r.voiceTrack?' · voz '+r.voiceTrack:'') +
        (r.voiceRole==='lead'?' · principal':r.voiceRole==='chorus'?' · coro':'');
      const mode = `${r.mode === 'learning' ? 'Aprendizaje' : 'Normal'}${nivel}${role}${r.octaveFree ? ' · oct. libre' : ''}${r.partial ? ' · parcial' : ''}`;
      const tr = r.transpose ? (r.transpose > 0 ? `+${r.transpose}` : r.transpose) : '0';
      return `<tr><td>${esc(date)}</td><td>${esc(r.title)}</td><td>${esc(mode)}</td><td class="num">${Math.round(r.speed * 100)}%</td><td class="num">${esc(tr)}</td><td class="num">${r.hitPct.toFixed(0)}%</td><td class="num"><strong>${r.score.toFixed(1)}</strong><span class="grade">${esc(r.grade)}</span></td></tr>`;
    })
    .join('');
  renderTakes(filter.value);
}
$('#history-filter').addEventListener('change', renderHistory);
$('#history-csv').onclick = async () => {
  try {
    if (await window.solfy.scores.csv($('#history-filter').value)) toast('Historial guardado.');
  } catch (e) { toast(e.message); }
};

// ---------- mis tomas ----------
let takePlayer = null; // { audio, url, key }
function stopTakePlayer() {
  if (!takePlayer) return;
  takePlayer.audio.pause();
  URL.revokeObjectURL(takePlayer.url);
  takePlayer = null;
  document.querySelectorAll('#takes-body [data-take-play]').forEach((b) => (b.textContent = '▶'));
}
async function renderTakes(songId) {
  const all = await window.solfy.takes.list().catch(() => []);
  const rows = all.filter((t) => !songId || t.songId === songId);
  $('#takes-wrap').hidden = rows.length === 0;
  $('#empty-takes').hidden = rows.length > 0;
  $('#takes-body').innerHTML = rows
    .map((t) => {
      const d = new Date(t.date);
      const date = `${d.toLocaleDateString('es')} ${d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}`;
      const key = `${esc(t.songId)}|${esc(t.file)}`;
      return `<tr><td>${esc(date)}</td><td>${esc(t.title)}</td><td class="num">${(t.bytes / 1048576).toFixed(1)} MB</td>` +
        `<td class="take-actions"><button class="btn mini" data-take-play="${key}" title="Escuchar">▶</button>` +
        (platform.canProcess ? `<button class="btn mini" data-take-compare="${key}">Comparar</button>` : '') +
        `<button class="btn mini" data-take-export="${key}" title="Guardar como archivo de audio">⬇</button>` +
        `<button class="btn mini danger" data-take-delete="${key}" title="Borrar esta toma">✕</button></td></tr>`;
    })
    .join('');
}
$('#takes-body').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const key = b.dataset.takePlay || b.dataset.takeExport || b.dataset.takeDelete || b.dataset.takeCompare;
  const [id, file] = key.split('|');
  try {
    if (b.dataset.takeCompare) {
      stopTakePlayer();
      const {compareTake} = await import('./compare-take.js');
      if (current === 'history') await compareTake(id,file);
    } else if (b.dataset.takePlay) {
      const same = takePlayer && takePlayer.key === key;
      stopTakePlayer();
      if (same) return;
      const { mime, b64 } = await window.solfy.takes.read(id, file);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
      const audio = new Audio(url);
      takePlayer = { audio, url, key };
      audio.onended = stopTakePlayer;
      await audio.play();
      b.textContent = '❚❚';
    } else if (b.dataset.takeExport) {
      if (await window.solfy.takes.export(id, file)) toast('Toma guardada como archivo.');
    } else if (b.dataset.takeDelete) {
      if (!confirm('¿Borrar esta toma? No se puede deshacer.')) return;
      if (takePlayer && takePlayer.key === key) stopTakePlayer();
      await window.solfy.takes.remove(id, file);
      renderTakes($('#history-filter').value);
    }
  } catch (err) {
    toast('No se pudo: ' + err.message);
  }
});

// ---------- resultado ----------
function renderSongReport(report, entry) {
  const panel = $('#res-report');
  panel.hidden = false;
  panel.open = false;
  $('#res-report-values').replaceChildren();
  if (!report) {
    panel.hidden = true;
    return;
  }
  const describe = (value, above, below, unit, centered) =>
    value === 0 ? centered : `${Math.abs(value)} ${unit} ${value > 0 ? above : below}`;
  const values = [
    ['Señal con tono en tu toma', `${report.voicedPct} %`],
    ['Lecturas afinadas', report.inTunePct != null && `${report.inTunePct} %`],
    ['Centro de afinación', report.centerCents != null && describe(report.centerCents, 'por encima', 'por debajo', 'cents', 'En el centro')],
    ['Error absoluto mediano', report.errorCents != null && `${report.errorCents} cents`],
    ['Variación dentro de la nota', report.stabilityCents != null && `${report.stabilityCents} cents`],
    ['Entrada de voz clara', report.entryCount != null && `${describe(report.entryMs, 'tarde', 'antes', 'ms', 'En el tiempo')} · ${report.entryCount} entradas`],
    ['Variación de nivel', report.dynamicsDb != null && `${report.dynamicsDb} dB relativos`],
    ['Posible vibrato', report.vibratoHz != null && `${report.vibratoHz.toLocaleString()} Hz · ${report.vibratoCents} cents · ${fmtTime(report.vibratoAt)}`],
  ];
  for (const [label,value] of values) {
    if (value === false) continue;
    const term = document.createElement('dt');
    const definition = document.createElement('dd');
    term.textContent = label;
    definition.textContent = value;
    $('#res-report-values').append(term,definition);
  }
  const context = report.errorCents == null ? 'Faltó voz clara para estimar la afinación con suficiente señal.' :
    [
      'La afinación se mide contra las notas guía.',
      entry.octaveFree && 'El cálculo permite otra octava.',
      report.entryCount && `La entrada estimada usa tu ajuste de latencia de ${entry.latencyMs} ms.`,
    ].filter(Boolean).join(' ');
  $('#res-report-context').textContent = context;
  panel.open = true;
}

async function showResult(r, entry) {
  $('#res-grade').textContent = r.grade;
  $('#res-score').textContent = r.score.toFixed(1);
  $('#res-detail').textContent = `${r.hits} de ${r.count} notas acertadas (${r.hitPct.toFixed(0)} %)${entry.partial ? ' · intento parcial' : ''}${r.peores && r.peores.length ? ' · Más falladas: ' + r.peores.join(', ') : ''}`;
  $('#res-map').innerHTML = r.map.map((m) => `<span class="${m}"></span>`).join('');
  renderSongReport(r.report, entry);
  const all = (await window.solfy.scores.list()).filter((s) => s.songId === entry.songId);
  const prevScores = all.slice(0, -1).map((s) => s.score);
  $('#res-compare').textContent = prevScores.length
    ? `Tu promedio en esta canción: ${(prevScores.reduce((a, b) => a + b, 0) / prevScores.length).toFixed(1)} · mejor: ${Math.max(...prevScores).toFixed(1)}`
    : 'Primer intento en esta canción.';
  $('#res-take-row').hidden = !practice.lastTake;
  const compare = $('#res-take-compare');
  const takeBlob = practice.lastTakeBlob;
  const voiceSource = practice.player.voiceSource;
  compare.hidden = !takeBlob || !voiceSource || !practice.data?.pitchCurve?.midi?.length;
  compare.onclick = compare.hidden ? null : async () => {
    takeAudio?.pause();
    $('#res-take').textContent = '▶ Escuchar tu toma';
    try {
      const { compareTake } = await import('./compare-take.js');
      await compareTake(entry.songId, null, {
        blob: takeBlob,
        position: practice.lastTakePosition,
        originalSource: voiceSource,
        focusStart: r.focus?.start,
      });
    } catch (error) {
      toast(error.message);
    }
  };
  $('#res-take').textContent = '▶ Escuchar tu toma';
  $('#res-take-save').disabled = false;
  $('#res-coach').hidden = !r.focus;
  $('#res-instrument').hidden = !r.focus;
  if (r.focus) {
    $('#res-instrument').onclick=()=>{
      $('#result-dialog').close();
      practice._setMode('listen');
      $('#role-open').click();
      $('#role-a').value=r.focus.start.toFixed(2);
      $('#role-b').value=r.focus.end.toFixed(2);
      $('#role-error').textContent='Revisa los tiempos. Pulsa Excluir instrumental y luego Aplicar para omitirlo en futuros intentos. Puedes restaurarlo en Voces.';
    };
    $('#res-coach').textContent = 'Practicar en Vocalia · ' + fmtTime(r.focus.start) + ' – ' + fmtTime(r.focus.end);
    $('#res-coach').onclick = () => {
      $('#result-dialog').close();
      practice._setMode('listen');
      enterVocalia({...r.focus, id:entry.songId, mode:entry.mode, transpose:entry.transpose});
    };
  }
  $('#result-dialog').showModal();
}

// tu toma: se reproduce desde memoria
let takeAudio = null;
$('#res-take').addEventListener('click', () => {
  if (takeAudio && !takeAudio.paused) {
    takeAudio.pause();
    $('#res-take').textContent = '▶ Escuchar tu toma';
    return;
  }
  if (!practice.lastTake) return;
  takeAudio = new Audio(practice.lastTake);
  takeAudio.onended = () => ($('#res-take').textContent = '▶ Escuchar tu toma');
  takeAudio.play();
  $('#res-take').textContent = '❚❚ Pausar';
});
$('#result-dialog').addEventListener('close', () => takeAudio && takeAudio.pause());
$('#res-take-save').addEventListener('click', async () => {
  const blob = practice.lastTakeBlob;
  if (!blob || !practice.id) return;
  try {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    await window.solfy.takes.save(practice.id, blob.type || 'audio/webm', btoa(bin),practice.lastTakePosition);
    $('#res-take-save').disabled = true;
    toast('Toma guardada en Historial → Mis tomas.');
  } catch (e) {
    toast('No se pudo guardar la toma: ' + e.message);
  }
});
$('#res-close').addEventListener('click', () => $('#result-dialog').close());
$('#res-history').addEventListener('click', () => {
  $('#result-dialog').close();
  showView('history');
});

// ---------- ajustes ----------
async function openSettings() {
  vocalia?.stop();
  $('#set-chorus').checked = settings.suggestChorus;
  $('#set-coach').checked = settings.recommendPhrase;
  $('#set-song-report').checked = settings.songReport;
  $('#set-warm').checked = settings.warmReminder;
  $('#set-notation').value = settings.notation;
  $('#set-theme').value = getThemePref();
  $('#set-latency').value = settings.latencyMs;
  $('#set-latency-out').value = `${settings.latencyMs} ms`;
  $('#set-vol-piano').value = settings.volPiano;
  $('#set-vol-inst').value = settings.volInst;
  $('#set-vol-voice').value = settings.volVoice;
  $('#set-level').value = settings.scoreLevel;
  $('#set-countin').value = String(settings.countIn);
  $('#set-follow-voice').checked = !!settings.zoomFollowVoice;
  const mics = await listMics();
  $('#set-mic').innerHTML = '<option value="">Predeterminado</option>' + mics.filter((m) => m.deviceId && m.deviceId !== 'default').map((m, i) => `<option value="${esc(m.deviceId)}">${esc(m.label || `Micrófono ${i + 1}`)}</option>`).join('');
  $('#set-mic').value = settings.micId;
  $('#set-wasm').checked = settings.wasmPitch;
  $('#btn-note-check').disabled = $('#btn-calibrate').disabled = practice.mode === 'sing';
  $('#calib-status').textContent = practice.mode === 'sing' ? 'Cambia a Escuchar guía para probar el micrófono.' : '';
  $('#set-device').value = settings.device;
  $('#set-process-profile').value = settings.processProfile;
  $('#set-gpu-load').value = settings.gpuLoad;
  showGpuInfo();
  const info = await window.solfy.info();
  $('#about').textContent = `Solfy ${info.version} · Piano: Salamander Grand Piano (CC-BY 3.0, Alexander Holm) · Separación: Demucs · Tono: CREPE`;
  $('#settings-dialog').showModal();
}
$('#btn-settings').addEventListener('click', openSettings);

let gpuInfo = null;
async function showGpuInfo() {
  if (!platform.canProcess) return;
  const el = $('#gpu-info');
  try {
    gpuInfo = gpuInfo || (await window.solfy.engine.gpuInfo());
  } catch {
    gpuInfo = { names: [], available: false };
  }
  const names = gpuInfo.names.join(' · ') || 'ninguna';
  if (gpuInfo.available) {
    el.textContent = `GPU: ${names}. DirectML listo: el modo GPU usa la más potente. Si falla, la canción se termina en CPU.`;
  } else if (!gpuInfo.dml) {
    el.textContent = `GPU: ${names}. DirectML no está disponible en esta PC: se usará CPU.`;
  } else {
    el.textContent = `GPU: ${names}. Faltan los modelos de GPU en esta instalación: se usará CPU.`;
  }
}

$('#set-device').addEventListener('change', async (e) => {
  settings.device = e.target.value;
  await window.solfy.engine.setDevice(settings.device);
  if (settings.device === 'gpu' && gpuInfo && !gpuInfo.available) toast('No hay GPU compatible: las canciones se procesarán en CPU.');
});
$('#set-process-profile').onchange = async ({ target }) => {
  try {
    await window.solfy.engine.setProfile(target.value);
    settings.processProfile = target.value;
  } catch (error) {
    toast(error.message);
  }
};
$('#set-gpu-load').onchange = async ({ target }) => {
  try {
    await window.solfy.engine.setGpuLoad(target.value);
    settings.gpuLoad = target.value;
  } catch (error) {
    toast(error.message);
  }
};
$('#set-close').addEventListener('click', () => $('#settings-dialog').close());
$('#set-notation').addEventListener('change', (e) => {
  settings.notation = e.target.value;
  setNotation(settings.notation);
  practice.refreshScore();
});
$('#set-theme').addEventListener('change', (e) => {
  settings.theme = e.target.value;
  setTheme(settings.theme);
});
$('#btn-theme').addEventListener('click', () => {
  settings.theme = toggleTheme();
});
$('#set-latency').addEventListener('input', (e) => {
  settings.latencyMs = Number(e.target.value);
  $('#set-latency-out').value = `${settings.latencyMs} ms`;
});
$('#set-vol-piano').addEventListener('input', (e) => {
  settings.volPiano = Number(e.target.value);
  practice.applySettings();
});
$('#set-vol-inst').addEventListener('input', (e) => {
  settings.volInst = Number(e.target.value);
  practice.applySettings();
});
$('#set-countin').addEventListener('change', (e) => {
  settings.countIn = e.target.value === 'slow' ? 'slow' : Number(e.target.value);
  practice.applySettings();
});
$('#set-follow-voice').addEventListener('change', (e) => {
  settings.zoomFollowVoice = e.target.checked;
  practice.applySettings();
});
$('#set-level').addEventListener('change', (e) => {
  settings.scoreLevel = e.target.value;
  toast('Exigencia cambiada: se aplica desde el próximo intento.');
});
$('#set-vol-voice').addEventListener('input', (e) => {
  settings.volVoice = Number(e.target.value);
  practice.applySettings();
});
$('#set-mic').addEventListener('change', (e) => {
  settings.micId = e.target.value;
  practice.restartMic();
});
$('#set-chorus').onchange = e => {
  settings.suggestChorus = e.target.checked;
  if(!e.target.checked) practice.cancelHints();
};
$('#set-coach').onchange = e => { settings.recommendPhrase = e.target.checked; };
$('#set-song-report').onchange = e => { settings.songReport = e.target.checked; };
$('#set-warm').onchange = e => { settings.warmReminder = e.target.checked; settings.warmSkip = ''; };
$('#set-wasm').onchange = e => {
  settings.wasmPitch = e.target.checked;
  practice.restartMic();
};
let calibration;
$('#settings-dialog').addEventListener('close', () => calibration?.abort());
$('#btn-calibrate').addEventListener('click', async () => {
  const status = $('#calib-status');
  const btn = $('#btn-calibrate');
  practice.player.pause();
  calibration = new AbortController();
  const {signal} = calibration;
  btn.disabled = $('#btn-note-check').disabled = true;
  try {
    const ms = await calibrate(practice.ctx, settings.micId, (msg) => (status.textContent = msg), signal);
    if (signal.aborted) return;
    settings.latencyMs = ms;
    $('#set-latency').value = ms;
    $('#set-latency-out').value = `${ms} ms`;
    status.textContent = `Listo: ${ms} ms`;
  } catch (e) {
    if (!signal.aborted) status.textContent = e.message;
  } finally {
    if (signal === calibration.signal) btn.disabled = $('#btn-note-check').disabled = false;
  }
});

// ---------- ganchos para la plataforma (Android: "Abrir con Solfy", salir de la app, botón atrás) ----------
window.__solfyImported = (results) => {
  for (const r of results || []) {
    if (r.kind === 'error') toast(r.error);
    else importedToast(r);
  }
  showView('library');
};
window.__solfyPause = () => {
  window.__solfyClosePracticeControls?.(false);
  vocalia?.stop();
  stopTakePlayer();
  $('#compare-take')?.close();
  $('#review-dialog')?.close();
  calibration?.abort();
  $('#note-check').close();
  practice.player.pause();
  if (practice.mode === 'sing') practice._setMode('listen'); // suelta el micrófono y deja la vista coherente
};
window.__solfyBack = () => {
  const open = $('#compare-take[open]') || $('#note-check[open]') || $('#review-dialog[open]') || document.querySelector('dialog[open]');
  if (open) {
    open.close();
    return true;
  }
  if (current === 'practice' && window.__solfyClosePracticeControls?.(true)) return true;
  if (current === 'vocalia') {
    showView(previousView);
    return true;
  }
  if (current !== 'library') {
    showView('library');
    return true;
  }
  return false;
};

// ---------- arranque ----------
if (platform.canProcess && window.solfy.engine.setProfile) {
  Promise.all([
    window.solfy.engine.setDevice(settings.device),
    window.solfy.engine.setProfile(settings.processProfile),
    window.solfy.engine.setGpuLoad(settings.gpuLoad),
  ]).then(() => window.solfy.engine.setPaused(settings.processPaused)).catch(e => toast(e.message));
}
renderLibrary();
