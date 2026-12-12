'use strict';
// Escritor mínimo de MIDI (formato 0, un canal de piano).

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PPQ = 480;
const TEMPO_US = 500000; // 120 bpm -> 1 s = 960 ticks
const TICKS_PER_SEC = (PPQ * 1e6) / TEMPO_US;

function nameToMidi(name) {
  const m = /^([A-G]#?)(-?\d+)$/.exec(name);
  if (!m) throw new Error(`Nota inválida: ${name}`);
  return NAMES.indexOf(m[1]) + (Number(m[2]) + 1) * 12;
}

const MAX_VARLEN = 0x0fffffff; // máximo que admite un número de longitud variable MIDI (4 bytes)

function varLen(n) {
  // Con un número negativo o NaN, un bucle con `>>=` no termina nunca y congela la app.
  if (!Number.isInteger(n) || n < 0 || n > MAX_VARLEN) throw new RangeError(`Valor MIDI inválido: ${n}`);
  const bytes = [n % 128];
  n = Math.floor(n / 128);
  while (n > 0) {
    bytes.unshift((n % 128) | 0x80);
    n = Math.floor(n / 128);
  }
  return bytes;
}

/** notes: [{note, start, end}] ; tuningCents: desafinación de la grabación (pitch bend global). */
function buildMidi(notes, { title = 'Solfy', tuningCents = 0 } = {}) {
  const events = [];
  const nameBytes = Buffer.from(title.slice(0, 100), 'utf8');
  events.push({ t: 0, o: 0, data: [0xff, 0x03, ...varLen(nameBytes.length), ...nameBytes] });
  events.push({ t: 0, o: 0, data: [0xff, 0x51, 0x03, (TEMPO_US >> 16) & 0xff, (TEMPO_US >> 8) & 0xff, TEMPO_US & 0xff] });
  events.push({ t: 0, o: 0, data: [0xc0, 0x00] }); // Acoustic Grand Piano
  if (tuningCents) {
    // rango de bend estándar ±2 semitonos
    const bend = Math.max(0, Math.min(16383, Math.round(8192 + (tuningCents / 200) * 8192)));
    events.push({ t: 0, o: 0, data: [0xe0, bend & 0x7f, (bend >> 7) & 0x7f] });
  }
  for (const n of notes) {
    const pitch = nameToMidi(n.note);
    if (pitch < 0 || pitch > 127) continue;
    const start = Number(n.start);
    const end = Number(n.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > MAX_VARLEN / TICKS_PER_SEC) continue;
    const on = Math.round(start * TICKS_PER_SEC);
    const off = Math.max(on + 1, Math.round(end * TICKS_PER_SEC));
    events.push({ t: on, o: 1, data: [0x90, pitch, 90] });
    events.push({ t: off, o: 0, data: [0x80, pitch, 0] }); // note-off antes que note-on del mismo tick
  }
  events.sort((a, b) => a.t - b.t || a.o - b.o);
  const track = [];
  let last = 0;
  for (const e of events) {
    track.push(...varLen(e.t - last), ...e.data);
    last = e.t;
  }
  track.push(0x00, 0xff, 0x2f, 0x00);

  const header = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 0xff, PPQ & 0xff]);
  const len = track.length;
  const trackHeader = Buffer.from([0x4d, 0x54, 0x72, 0x6b, (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff]);
  return Buffer.concat([header, trackHeader, Buffer.from(track)]);
}

/**
 * Lee un MIDI (formato 0/1) y devuelve una melodía monofónica + letra.
 * - Si alguna pista trae letra (meta 0x05, o texto 0x01 de los .kar), se usa esa pista.
 * - Si no, se toma la nota más aguda en cada instante ("skyline") de todos los canales menos la batería.
 * Devuelve { notes: [{pitch, start, end}], words: [{word, start, end}], tempoBpm, beats: [s], duration }.
 */
function parseMidi(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 14 || buf.toString('latin1', 0, 4) !== 'MThd') throw new Error('No es un archivo MIDI válido');
  const ntracks = buf.readUInt16BE(10);
  const division = buf.readUInt16BE(12);
  if (division & 0x8000) throw new Error('MIDI con tiempo SMPTE no soportado');
  if (ntracks > 256) throw new Error('MIDI con demasiadas pistas');
  let pos = 8 + buf.readUInt32BE(4);
  const tracks = [];
  const tempos = [{ tick: 0, us: 500000 }];
  for (let t = 0; t < ntracks && pos + 8 <= buf.length; t++) {
    if (buf.toString('latin1', pos, pos + 4) !== 'MTrk') break;
    const len = buf.readUInt32BE(pos + 4);
    const end = Math.min(buf.length, pos + 8 + len);
    let i = pos + 8;
    let tick = 0;
    let status = 0;
    const notes = [];
    const texts = [];
    const open = new Map();
    const readVar = () => {
      let v = 0;
      for (let k = 0; k < 4 && i < end; k++) {
        const b = buf[i++];
        v = v * 128 + (b & 0x7f);
        if (!(b & 0x80)) break;
      }
      return v;
    };
    while (i < end) {
      tick += readVar();
      let st = buf[i];
      if (st & 0x80) i++;
      else st = status; // running status
      if (st === 0xff) {
        const type = buf[i++];
        const l = readVar();
        const data = buf.subarray(i, Math.min(end, i + l));
        i += l;
        if (type === 0x51 && l === 3) tempos.push({ tick, us: (data[0] << 16) | (data[1] << 8) | data[2] });
        else if (type === 0x05 || type === 0x01) texts.push({ tick, text: data.toString('utf8'), lyric: type === 0x05 });
        else if (type === 0x2f) break;
        continue;
      }
      if (st === 0xf0 || st === 0xf7) {
        i += readVar();
        continue;
      }
      status = st;
      const kind = st & 0xf0;
      const ch = st & 0x0f;
      const a = buf[i++];
      const b = kind === 0xc0 || kind === 0xd0 ? 0 : buf[i++];
      if (ch === 9) continue; // batería
      const key = ch * 128 + a;
      if (kind === 0x90 && b > 0) {
        if (!open.has(key)) open.set(key, tick);
      } else if (kind === 0x80 || (kind === 0x90 && b === 0)) {
        if (open.has(key)) {
          notes.push({ pitch: a, on: open.get(key), off: tick });
          open.delete(key);
        }
      }
    }
    tracks.push({ notes, texts });
    pos = end;
  }

  // tiempo: ticks -> segundos con el mapa de tempo
  tempos.sort((x, y) => x.tick - y.tick);
  const toSec = (tick) => {
    let sec = 0;
    let lastTick = 0;
    let us = 500000;
    for (const tp of tempos) {
      if (tp.tick > tick) break;
      sec += ((tp.tick - lastTick) * us) / 1e6 / division;
      lastTick = tp.tick;
      us = tp.us;
    }
    return sec + ((tick - lastTick) * us) / 1e6 / division;
  };

  const lyricTrack = tracks.find((t) => t.texts.some((x) => x.lyric)) || tracks.find((t) => t.texts.filter((x) => !x.text.startsWith('@')).length > 8 && t.notes.length);
  let source = lyricTrack && lyricTrack.notes.length ? lyricTrack.notes : tracks.flatMap((t) => t.notes);
  if (!source.length) throw new Error('El MIDI no tiene notas');

  // skyline: en cada instante, la más aguda; se recorta la nota anterior si la pisa la siguiente
  source = source.filter((n) => n.off > n.on).sort((x, y) => x.on - y.on || y.pitch - x.pitch);
  const mono = [];
  for (const n of source) {
    const prev = mono[mono.length - 1];
    if (prev && n.on < prev.off) {
      if (n.on === prev.on) continue; // misma entrada: ya quedó la más aguda
      if (n.pitch < prev.pitch && n.off <= prev.off) continue; // nota de acompañamiento bajo la melodía
      prev.off = n.on;
    }
    mono.push({ ...n });
  }
  const notes = mono.filter((n) => n.off > n.on).map((n) => ({ pitch: n.pitch, start: toSec(n.on), end: toSec(n.off) }));

  const words = [];
  if (lyricTrack) {
    const items = lyricTrack.texts.filter((x) => (lyricTrack.texts.some((y) => y.lyric) ? x.lyric : !x.text.startsWith('@')));
    for (const x of items) {
      const word = x.text.replace(/[\\/\r\n]/g, ' ').trim();
      if (!word) continue;
      const start = toSec(x.tick);
      words.push({ word: word.slice(0, 60), start, end: start + 0.3 });
    }
  }

  const lastTick = Math.max(...tracks.flatMap((t) => t.notes.map((n) => n.off)), 0);
  const duration = toSec(lastTick) + 1;
  const beats = [];
  for (let tick = 0; tick <= lastTick + division; tick += division) beats.push(Math.round(toSec(tick) * 1000) / 1000);
  return { notes, words, tempoBpm: Math.round((60e6 / tempos[tempos.length > 1 && tempos[0].tick === tempos[1].tick ? 1 : 0].us) * 10) / 10, beats, duration };
}

module.exports = { buildMidi, parseMidi, nameToMidi };
