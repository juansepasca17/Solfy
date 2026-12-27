'use strict';
// Biblioteca local: %APPDATA%\Solfy\library\<id>\ y %APPDATA%\Solfy\scores.json

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { buildMidi, nameToMidi } = require('./midi');

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NOTE_RE = /^[A-G]#?-?\d$/;
const MEDIA_FILES = new Set(['instrumental.ogg', 'vocals.ogg']);
const MODES = { normal: 'notes.json', learning: 'notes_learning.json' };
const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'opus', 'ogg', 'wav', 'flac'];
const LARGE_AUDIO = new Set(['wav', 'flac']);
const REPORT_LIMITS = {
  voicedPct:[0,100], inTunePct:[0,100], centerCents:[-12000,12000], errorCents:[0,12000],
  stabilityCents:[0,12000], dynamicsDb:[0,140], vibratoHz:[3,9], vibratoCents:[0,220],
  vibratoAt:[0,3600], entryMs:[-250,250], entryCount:[2,20000],
};

function cleanReport(report) {
  if (!report || typeof report !== 'object') return null;
  const clean = {};
  for (const [name,[min,max]] of Object.entries(REPORT_LIMITS)) {
    const value = report[name];
    if (Number.isFinite(value) && value >= min && value <= max) clean[name] = value;
  }
  return Object.keys(clean).length ? clean : null;
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}

function assertId(id) {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error('ID de canción inválido');
}

function looksLikeMp3(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(4);
    fs.readSync(fd, head, 0, 4, 0);
    if (head.toString('latin1', 0, 3) === 'ID3') return true;
    return head[0] === 0xff && (head[1] & 0xe0) === 0xe0 && (head[1] & 0x06) === 0x02;
  } finally {
    fs.closeSync(fd);
  }
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function sanitizeNotes(notes) {
  if (!Array.isArray(notes) || notes.length > 20000) throw new Error('Lista de notas inválida');
  return notes
    .map((n) => {
      if (!n || typeof n.note !== 'string' || !NOTE_RE.test(n.note)) throw new Error('Nota inválida');
      const start = Number(n.start);
      const end = Number(n.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > 3600) throw new Error('Tiempo inválido');
      const midi = nameToMidi(n.note);
      const note = `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
      return {
        note, freq: Math.round(440 * 2 ** ((midi - 69) / 12) * 100) / 100,
        start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000,
        ...([2, 3, 4].includes(n.voice) ? { voice: n.voice } : {}),
      };
    })
    .sort((a, b) => a.start - b.start);
}

function sanitizeWords(words) {
  if (!Array.isArray(words) || words.length > 20000) throw new Error('Letra inválida');
  return words
    .filter((w) => w && typeof w.word === 'string' && w.word.trim())
    .map((w) => {
      const start = Number(w.start);
      const end = Number(w.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) throw new Error('Tiempo inválido');
      return { word: w.word.trim().slice(0, 60), start, end,
        ...(w.pending === true ? { pending:true } : {}),
        ...(w.lineStart === true ? { lineStart: true } : {}) };
    });
}

class Library {
  constructor(userData) {
    this.root = path.join(userData, 'library');
    this.scoresFile = path.join(userData, 'scores.json');
    fs.mkdirSync(this.root, { recursive: true });
  }

  dir(id) {
    assertId(id);
    return path.join(this.root, id);
  }

  song(id) {
    return readJson(path.join(this.dir(id), 'song.json'));
  }

  update(id, patch) {
    const file = path.join(this.dir(id), 'song.json');
    const song = { ...readJson(file, {}), ...patch };
    writeJson(file, song);
    return song;
  }

  list() {
    const out = [];
    for (const id of fs.readdirSync(this.root)) {
      if (!ID_RE.test(id)) continue;
      const s = this.song(id);
      if (s) out.push(s);
    }
    return out.sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  }

  sourceFile(id) {
    const extension = this.song(id)?.sourceExt;
    return path.join(this.dir(id), 'source.' + (AUDIO_EXTENSIONS.includes(extension) ? extension : 'mp3'));
  }

  async importAudio(src, { lyrics = false, reference='', repeatedNotes=false } = {}) {
    if(typeof reference!=='string' || reference.length>20000) throw Error('La letra supera los 20 000 caracteres.');
    if(!reference.trim()) reference='';
    const extension = typeof src === 'string' && path.extname(src).toLowerCase().slice(1);
    if (!AUDIO_EXTENSIONS.includes(extension)) throw new Error('Usa MP3, M4A, Opus, Ogg, WAV o FLAC');
    const stat = await fs.promises.stat(src);
    const limit = LARGE_AUDIO.has(extension) ? 256 : 60;
    if (!stat.isFile() || stat.size === 0 || stat.size > limit * 2 ** 20) {
      throw new Error(`El archivo debe pesar entre 1 byte y ${limit} MB`);
    }
    if (extension === 'mp3' && !looksLikeMp3(src)) throw new Error('El archivo no parece un MP3 válido');
    const id = crypto.randomUUID();
    const dir = path.join(this.root, id);
    fs.mkdirSync(dir);
    const title = path.basename(src, path.extname(src)).slice(0, 120);
    const song = { id, title, status: 'queued', sourceExt: extension, lyricsRequested: !!lyrics, repeatedNotes: repeatedNotes===true, created: new Date().toISOString() };
    try {
      await fs.promises.copyFile(src, path.join(dir, 'source.' + extension));
      if(reference) {
        song.lyricsRequested=true;
        song.referenceLyrics=true;
        writeJson(path.join(dir,'lyrics-draft.json'),reference);
      }
      writeJson(path.join(dir, 'song.json'), song);
    } catch (error) {
      this.delete(id);
      throw error;
    }
    return song;
  }

  delete(id) {
    fs.rmSync(this.dir(id), { recursive: true, force: true });
    const scores = this.scores().filter((s) => s.songId !== id);
    writeJson(this.scoresFile, scores);
  }

  load(id) {
    const dir = this.dir(id);
    const song = this.song(id);
    if (!song || song.status !== 'ready') throw new Error('La canción no está lista');
    return {
      song,
      meta: readJson(path.join(dir, 'meta.json'), {}),
      notes: readJson(path.join(dir, 'notes.json'), []),
      notesLearning: readJson(path.join(dir, 'notes_learning.json'), []),
      pitchCurve: readJson(path.join(dir, 'pitch_curve.json'), null),
      lyrics: readJson(path.join(dir, 'lyrics.json'), null),
      originalLyrics: readJson(path.join(dir, 'lyrics.orig.json'), null),
      lyricSource: readJson(path.join(dir,'lyrics-source.json'),null)?.text ?? null,
      lyricDraft: readJson(path.join(dir, 'lyrics-draft.json'), ''),
      // qué audios trae (un .mid importado no trae ninguno; un paquete puede venir sin voz)
      media: {
        instrumental: fs.existsSync(path.join(dir, 'instrumental.ogg')),
        vocals: fs.existsSync(path.join(dir, 'vocals.ogg')),
      },
      edited: {
        normal: fs.existsSync(path.join(dir, 'notes.orig.json')),
        learning: fs.existsSync(path.join(dir, 'notes_learning.orig.json')),
      },
    };
  }

  mediaPath(id, file) {
    if (!MEDIA_FILES.has(file)) return null;
    return path.join(this.dir(id), file);
  }

  selectedMidi(id, notes) {
    const meta=readJson(path.join(this.dir(id),'meta.json'),{});
    const clean=sanitizeNotes(notes);
    if(!clean.length) throw Error('La selección no tiene notas.');
    return buildMidi(clean,{title:this.song(id)?.title||'Solfy',tuningCents:meta.tuning_offset_cents||0});
  }

  async writeMidis(id) {
    const dir = this.dir(id);
    const meta = readJson(path.join(dir, 'meta.json'), {});
    const song = this.song(id) || {};
    const opts = { title: song.title || 'Solfy', tuningCents: meta.tuning_offset_cents || 0 };
    await fs.promises.writeFile(path.join(dir, 'melody.mid'), buildMidi(readJson(path.join(dir, 'notes.json'), []), opts));
    await fs.promises.writeFile(path.join(dir, 'melody_learning.mid'), buildMidi(readJson(path.join(dir, 'notes_learning.json'), []), opts));
  }

  midiPath(id, mode) {
    return path.join(this.dir(id), mode === 'learning' ? 'melody_learning.mid' : 'melody.mid');
  }

  async saveNotes(id, mode, notes) {
    const file = MODES[mode];
    if (!file) throw new Error('Modo inválido');
    const dir = this.dir(id);
    const clean = sanitizeNotes(notes);
    const backup = path.join(dir, file.replace('.json', '.orig.json'));
    if (!fs.existsSync(backup)) fs.copyFileSync(path.join(dir, file), backup);
    writeJson(path.join(dir, file), clean);
    await this.writeMidis(id);
    return clean;
  }

  async restoreNotes(id, mode) {
    const file = MODES[mode];
    if (!file) throw new Error('Modo inválido');
    const dir = this.dir(id);
    const backup = path.join(dir, file.replace('.json', '.orig.json'));
    if (fs.existsSync(backup)) fs.renameSync(backup, path.join(dir, file));
    await this.writeMidis(id);
    return readJson(path.join(dir, file), []);
  }

  saveLyricDraft(id, text) {
    if (typeof text !== 'string' || text.length > 20000 || !this.song(id)) throw Error('Borrador inválido');
    writeJson(path.join(this.dir(id), 'lyrics-draft.json'), text);
  }

  async alignReference(id, duration) {
    if(!this.song(id)?.referenceLyrics) return null;
    const dir=this.dir(id);
    const text=readJson(path.join(dir,'lyrics-draft.json'),'');
    const rec=readJson(path.join(dir,'lyrics.json'),[]);
    const notes=readJson(path.join(dir,'notes.json'),[]);
    const {alinearLetra,leerLrc,revisarRepeticiones}=await import('../renderer/js/letra.js');
    const review='Abre Pegar letra y recupera el borrador para revisarlo.';
    const lrc=/\[\d{1,3}:\d\d/.test(text);
    if(!lrc && revisarRepeticiones(text,rec)) return 'Posibles repeticiones de más. '+review;
    const report=[];
    const words=lrc?leerLrc(text,duration):alinearLetra(text,rec,duration,report,notes);
    const count=report.reduce((n,r)=>n+r.anchors,0);
    if(!words.length || (!lrc && count<words.length*.5)) return 'Faltan coincidencias con la voz. '+review;
    this.saveLyrics(id,words,text);
    return report.some(r=>r.anchors*2<r.words)?'Letra sincronizada con algunas líneas estimadas. Revisa en Pegar letra.':null;
  }

  saveLyrics(id, words, source) {
    const dir = this.dir(id);
    const clean = sanitizeWords(words);
    const original = path.join(dir,'lyrics-source.json');
    if (source === null) fs.rmSync(original,{force:true});
    else if (source !== undefined) {
      if (typeof source !== 'string' || source.length > 20000) throw Error('Texto original inválido');
      writeJson(original,{text:source});
    }
    const backup = path.join(dir, 'lyrics.orig.json');
    if (!fs.existsSync(backup) && fs.existsSync(path.join(dir, 'lyrics.json'))) fs.copyFileSync(path.join(dir, 'lyrics.json'), backup);
    writeJson(path.join(dir, 'lyrics.json'), clean);
    this.update(id, { hasLyrics: clean.length > 0 });
    return clean;
  }

  scores() {
    return readJson(this.scoresFile, []);
  }

  addScore(entry) {
    const clean = this._cleanScore(entry, new Date().toISOString());
    const all = this.scores();
    all.push(clean);
    writeJson(this.scoresFile, all);
    return clean;
  }

  /** Combina un historial importado (respaldo u otro equipo) sin duplicar intentos. Devuelve cuántos agregó. */
  mergeScores(incoming) {
    const all = this.scores();
    const seen = new Set(all.map((s) => `${s.songId}|${s.date}`));
    let added = 0;
    for (const e of incoming.slice(0, 100000)) {
      try {
        const date = new Date(e && e.date);
        if (Number.isNaN(date.getTime())) continue;
        const clean = this._cleanScore(e, date.toISOString(), e.title);
        const key = `${clean.songId}|${clean.date}`;
        if (seen.has(key)) continue;
        seen.add(key);
        all.push(clean);
        added++;
      } catch {
        /* intento inválido: se ignora */
      }
    }
    writeJson(this.scoresFile, all);
    return added;
  }

  _cleanScore(entry, date, fallbackTitle = '') {
    assertId(entry && entry.songId);
    const num = (v, lo, hi) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < lo || n > hi) throw new Error('Puntaje inválido');
      return n;
    };
    let song = null;
    try {
      song = this.song(entry.songId);
    } catch {
      song = null;
    }
    const report = cleanReport(entry.report);
    return {
      songId: entry.songId,
      title: song ? song.title : String(fallbackTitle || '').slice(0, 120),
      date,
      mode: entry.mode === 'learning' ? 'learning' : 'normal',
      speed: num(entry.speed, 0.25, 2),
      transpose: num(entry.transpose, -24, 24),
      octaveFree: !!entry.octaveFree,
      score: Math.round(num(entry.score, 0, 100) * 10) / 10,
      hitPct: Math.round(num(entry.hitPct, 0, 100) * 10) / 10,
      grade: ['S', 'A', 'B', 'C', 'D'].includes(entry.grade) ? entry.grade : 'D',
      notes: Math.round(num(entry.notes, 0, 100000)),
      ...(entry.hits != null ? { hits: Math.round(num(entry.hits,0,entry.notes)) } : {}),
      ...(entry.latencyMs != null ? { latencyMs:num(entry.latencyMs,0,300) } : {}),
      ...(entry.coverage != null ? { coverage:num(entry.coverage,0,1) } : {}),
      ...(['wasm','js'].includes(entry.detector) ? { detector:entry.detector } : {}),
      ...(entry.mix && ['both','piano','inst','pianoSoft','original','originalPiano'].includes(entry.mix)
        ? { mix:entry.mix } : {}),
      ...(['all','lead','chorus'].includes(entry.voiceRole)?{voiceRole:entry.voiceRole}:{}),
      ...([1,2,3,4].includes(entry.voiceTrack)?{voiceTrack:entry.voiceTrack}:{}),
      ...(report ? { report } : {}),
      partial: !!entry.partial,
      level: ['relaxed', 'normal', 'strict'].includes(entry.level) ? entry.level : 'strict',
    };
  }
}

module.exports = { Library, assertId, sanitizeNotes, sanitizeWords, AUDIO_EXTENSIONS };
