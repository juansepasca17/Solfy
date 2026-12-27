'use strict';
// Paquete .solfy: una canción procesada lista para practicar en otro equipo (p. ej. el celular).
// Es un zip con manifest.json + los archivos de la canción. Formato documentado en docs/FORMATO-SOLFY.md.
//
// También: importar un .mid suelto (canción solo con piano) y respaldo completo (.solfybackup).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate');
const { parseMidi, buildMidi } = require('./midi');
const { sanitizeNotes, sanitizeWords } = require('./library');

const FORMAT = 1;
const MAX_PACKAGE_BYTES = 300 * 1024 * 1024;
const MAX_MIDI_BYTES = 5 * 1024 * 1024;
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Archivos que viajan en el paquete. Nada más se acepta al importar.
const JSON_FILES = ['meta.json', 'notes.json', 'notes_learning.json', 'pitch_curve.json', 'lyrics.json', 'notes.orig.json', 'notes_learning.orig.json', 'lyrics.orig.json','lyrics-source.json'];
const BINARY_FILES = ['instrumental.ogg', 'vocals.ogg', 'melody.mid', 'melody_learning.mid'];
const NOTE_FILES = new Set(['notes.json', 'notes_learning.json', 'notes.orig.json', 'notes_learning.orig.json']);
const WORD_FILES = new Set(['lyrics.json', 'lyrics.orig.json']);

function noteName(midi) {
  return `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

function toNoteJson(notes) {
  return notes.map((n) => ({ note: noteName(n.pitch), freq: Math.round(440 * 2 ** ((n.pitch - 69) / 12) * 100) / 100, start: Math.round(n.start * 1000) / 1000, end: Math.round(n.end * 1000) / 1000 }));
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error('meta.json inválido');
  const num = (v, lo, hi, def) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : def);
  const beats = Array.isArray(meta.beats) ? meta.beats.map(Number).filter((b) => Number.isFinite(b) && b >= 0 && b < 3600).slice(0, 20000) : [];
  return {
    title: String(meta.title || '').slice(0, 120),
    duration: num(meta.duration, 0.1, 3600, 0),
    tuning_offset_cents: num(meta.tuning_offset_cents, -50, 50, 0),
    tempo_bpm: num(meta.tempo_bpm, 0, 400, 0),
    beats,
    range: meta.range && Number.isFinite(meta.range.low) && Number.isFinite(meta.range.high) ? { low: meta.range.low, high: meta.range.high } : null,
    engine_version: String(meta.engine_version || '').slice(0, 20),
    created: String(meta.created || '').slice(0, 30),
    lyrics: !!meta.lyrics,
    device: meta.device && typeof meta.device === 'object' ? { separation: String(meta.device.separation || ''), pitch: String(meta.device.pitch || '') } : null,
    source: meta.source === 'midi' ? 'midi' : 'audio',
  };
}

function sanitizeCurve(curve) {
  if (!curve || !Array.isArray(curve.midi) || curve.midi.length > 400000) throw new Error('pitch_curve.json inválido');
  const hop = Number(curve.hop);
  if (!(hop > 0 && hop < 1)) throw new Error('pitch_curve.json inválido');
  return { hop, midi: curve.midi.map((v) => (v === null ? null : Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null)) };
}

/** Valida y normaliza un archivo JSON del paquete según su nombre. */
function sanitizeJsonFile(name, data) {
  if (NOTE_FILES.has(name)) return sanitizeNotes(data);
  if (name === 'lyrics-source.json') {
    if (typeof data?.text !== 'string' || data.text.length > 20000) throw Error('Texto original inválido');
    return {text:data.text};
  }
  if (WORD_FILES.has(name)) return sanitizeWords(data);
  if (name === 'meta.json') return sanitizeMeta(data);
  if (name === 'pitch_curve.json') return sanitizeCurve(data);
  throw new Error(`Archivo no permitido: ${name}`);
}

function isOgg(bytes) {
  return bytes.length > 4 && bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53; // "OggS"
}

function isMidi(bytes) {
  return bytes.length > 14 && bytes[0] === 0x4d && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64; // "MThd"
}

function writeJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}

class Packager {
  constructor(library, appVersion) {
    this.library = library;
    this.appVersion = appVersion;
  }

  /** Construye el .solfy de una canción lista. */
  exportSong(id, { includeVocals = true, selection = null } = {}) {
    const song = this.library.song(id);
    if (!song || song.status !== 'ready') throw new Error('La canción no está lista');
    const dir = this.library.dir(id);
    const files = {};
    let title = song.title;
    if (selection) {
      const suffix = [1, 2, 3, 4].includes(selection.voice) ? ` (voz ${selection.voice})` : ' (selección)';
      title = title.slice(0, 120 - suffix.length) + suffix;
      const notes = sanitizeNotes(selection.notes).map(({ voice, ...note }) => note);
      if (!notes.length) throw new Error('No hay notas para exportar');
      const meta = sanitizeMeta(JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')));
      const pitches = notes.map(({ freq }) => Math.round(69 + 12 * Math.log2(freq / 440)));
      const midi = buildMidi(notes, { title, tuningCents: meta.tuning_offset_cents });
      meta.title = title;
      meta.range = { low: Math.min(...pitches), high: Math.max(...pitches) };
      meta.lyrics = false;
      const encoded = [strToU8(JSON.stringify(notes)), { level: 6 }];
      files['notes.json'] = encoded;
      files['notes_learning.json'] = encoded;
      files['meta.json'] = [strToU8(JSON.stringify(meta)), { level: 6 }];
      files['melody.mid'] = [new Uint8Array(midi), { level: 0 }];
      files['melody_learning.mid'] = files['melody.mid'];
    } else {
      for (const f of JSON_FILES) {
        const p = path.join(dir, f);
        if (fs.existsSync(p)) files[f] = [strToU8(fs.readFileSync(p, 'utf8')), { level: 6 }];
      }
    }
    for (const f of BINARY_FILES) {
      if (selection && f !== 'instrumental.ogg') continue;
      if (f === 'vocals.ogg' && !includeVocals) continue;
      const p = path.join(dir, f);
      if (fs.existsSync(p)) files[f] = [new Uint8Array(fs.readFileSync(p)), { level: 0 }]; // ogg/mid ya vienen comprimidos o son chicos
    }
    const manifest = {
      app: 'solfy',
      format: FORMAT,
      id: selection ? crypto.randomUUID() : id,
      title,
      duration: song.duration || 0,
      hasLyrics: !selection && !!song.hasLyrics,
      source: song.source || 'audio',
      exportedBy: `Solfy ${this.appVersion}`,
      exported: new Date().toISOString(),
      files: Object.keys(files),
    };
    files['manifest.json'] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
    return Buffer.from(zipSync(files));
  }

  /**
   * Importa un .solfy. Si ya existe una canción con el mismo id (p. ej. vuelve del celular con
   * ediciones), se actualizan sus notas, letra y meta sin tocar el audio. Devuelve { song, updated }.
   */
  async importPackage(buffer) {
    if (buffer.length > MAX_PACKAGE_BYTES) throw new Error('El paquete es demasiado grande');
    let entries;
    try {
      entries = unzipSync(new Uint8Array(buffer), {
        filter: (f) => f.name === 'manifest.json' || JSON_FILES.includes(f.name) || BINARY_FILES.includes(f.name),
      });
    } catch {
      throw new Error('El archivo no es un paquete .solfy válido');
    }
    if (!entries['manifest.json']) throw new Error('Al paquete le falta manifest.json');
    let manifest;
    try {
      manifest = JSON.parse(strFromU8(entries['manifest.json']));
    } catch {
      throw new Error('manifest.json inválido');
    }
    if (manifest.app !== 'solfy') throw new Error('El archivo no es un paquete de Solfy');
    if (!(manifest.format >= 1 && manifest.format <= FORMAT)) throw new Error('Este paquete es de una versión más nueva de Solfy. Actualiza la app.');
    if (!entries['notes.json'] || !entries['meta.json']) throw new Error('Al paquete le faltan las notas');

    // validar todo antes de escribir nada
    const clean = {};
    for (const f of JSON_FILES) {
      if (!entries[f]) continue;
      let data;
      try {
        data = JSON.parse(strFromU8(entries[f]));
      } catch {
        throw new Error(`${f} inválido`);
      }
      clean[f] = sanitizeJsonFile(f, data);
    }
    for (const f of ['instrumental.ogg', 'vocals.ogg']) if (entries[f] && !isOgg(entries[f])) throw new Error(`${f} no es un audio OGG válido`);
    for (const f of ['melody.mid', 'melody_learning.mid']) if (entries[f] && !isMidi(entries[f])) delete entries[f];

    const title = String(manifest.title || clean['meta.json'].title || 'Canción').trim().slice(0, 120) || 'Canción';
    // se conserva el id original: así, al volver del celular, se actualiza la misma canción
    const validId = typeof manifest.id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(manifest.id);
    const existing = validId ? this.library.song(manifest.id) : null;
    const id = validId ? manifest.id : crypto.randomUUID();
    const dir = path.join(this.library.root, id);
    fs.mkdirSync(dir, { recursive: true });

    for (const [f, data] of Object.entries(clean)) writeJson(path.join(dir, f), data);
    for (const f of BINARY_FILES) {
      if (!entries[f]) continue;
      if (existing && (f === 'instrumental.ogg' || f === 'vocals.ogg') && fs.existsSync(path.join(dir, f))) continue; // el audio no cambia
      fs.writeFileSync(path.join(dir, f), entries[f]);
    }
    const meta = clean['meta.json'];
    const song = this.library.update(id, {
      id,
      title: existing ? existing.title : title,
      status: 'ready',
      error: null,
      duration: meta.duration,
      hasLyrics: !!clean['lyrics.json'],
      source: meta.source,
      imported: true,
      created: existing ? existing.created : new Date().toISOString(),
    });
    await this.library.writeMidis(id);
    return { song, updated: !!existing };
  }

  /** Importa un .mid suelto: canción solo con piano (sin instrumental). */
  async importMidi(buffer, fileName) {
    if (buffer.length > MAX_MIDI_BYTES) throw new Error('El MIDI es demasiado grande');
    const parsed = parseMidi(buffer);
    if (parsed.notes.length < 2) throw new Error('El MIDI casi no tiene notas');
    const notes = toNoteJson(parsed.notes);
    const id = crypto.randomUUID();
    const dir = path.join(this.library.root, id);
    fs.mkdirSync(dir);
    const pitches = parsed.notes.map((n) => n.pitch);
    const title = path.basename(fileName || 'MIDI', path.extname(fileName || '')).slice(0, 120) || 'MIDI';
    const meta = {
      title,
      duration: Math.round(parsed.duration * 1000) / 1000,
      tuning_offset_cents: 0,
      tempo_bpm: parsed.tempoBpm,
      beats: parsed.beats,
      range: { low: Math.min(...pitches), high: Math.max(...pitches) },
      engine_version: '',
      created: new Date().toISOString(),
      lyrics: parsed.words.length > 0,
      source: 'midi',
    };
    writeJson(path.join(dir, 'meta.json'), meta);
    writeJson(path.join(dir, 'notes.json'), notes);
    writeJson(path.join(dir, 'notes_learning.json'), notes); // un MIDI ya viene "limpio"
    writeJson(path.join(dir, 'pitch_curve.json'), { hop: 0.02, midi: [] });
    if (parsed.words.length) writeJson(path.join(dir, 'lyrics.json'), sanitizeWords(parsed.words));
    const song = this.library.update(id, { id, title, status: 'ready', duration: meta.duration, hasLyrics: meta.lyrics, source: 'midi', created: new Date().toISOString() });
    await this.library.writeMidis(id);
    return { song, updated: false };
  }

  /** Respaldo completo: todas las canciones listas (como .solfy) + el historial de puntajes. */
  exportBackup() {
    const files = {};
    const songs = this.library.list().filter((s) => s.status === 'ready');
    for (const s of songs) files[`songs/${s.id}.solfy`] = [new Uint8Array(this.exportSong(s.id)), { level: 0 }];
    files['scores.json'] = [strToU8(JSON.stringify(this.library.scores())), { level: 6 }];
    files['backup.json'] = [strToU8(JSON.stringify({ app: 'solfy', backup: 1, exportedBy: `Solfy ${this.appVersion}`, exported: new Date().toISOString(), songs: songs.length })), { level: 6 }];
    return { buffer: Buffer.from(zipSync(files)), songs: songs.length };
  }

  /** Restaura un respaldo: importa cada canción y combina el historial (sin duplicar intentos). */
  async importBackup(buffer) {
    let entries;
    try {
      entries = unzipSync(new Uint8Array(buffer), { filter: (f) => f.name === 'backup.json' || f.name === 'scores.json' || /^songs\/[0-9a-f-]{36}\.solfy$/.test(f.name) });
    } catch {
      throw new Error('El archivo no es un respaldo válido');
    }
    let info;
    try {
      info = JSON.parse(strFromU8(entries['backup.json']));
    } catch {
      throw new Error('El archivo no es un respaldo de Solfy');
    }
    if (info.app !== 'solfy') throw new Error('El archivo no es un respaldo de Solfy');
    let songs = 0;
    for (const [name, bytes] of Object.entries(entries)) {
      if (!name.startsWith('songs/')) continue;
      await this.importPackage(Buffer.from(bytes));
      songs++;
    }
    let scores = 0;
    if (entries['scores.json']) {
      let incoming = [];
      try {
        incoming = JSON.parse(strFromU8(entries['scores.json']));
      } catch {
        /* sin historial */
      }
      scores = this.library.mergeScores(Array.isArray(incoming) ? incoming : []);
    }
    return { songs, scores };
  }
}

module.exports = { Packager, FORMAT, toNoteJson, buildMidi };
