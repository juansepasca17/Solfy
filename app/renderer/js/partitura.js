// Notas de Solfy -> partitura en MusicXML (sin dependencias: también corre en Node para las pruebas).
//
// - Grilla rítmica: los beats que detectó el motor, divididos en semicorcheas (4 unidades por negra).
// - Compás 4/4 (16 unidades); cada nota se ajusta a la grilla, se parte en la barra con ligadura
//   y su duración se escribe con figuras reales (redonda, blanca con puntillo, negra, corchea...).
// - Tonalidad por el perfil de Krumhansl-Schmuckler (ponderado por duración); armadura y
//   alteraciones según esa tonalidad (sostenidos o bemoles).
// - Clave según el rango: sol, sol octava baja (voces graves) o fa.
// - Letra en la primera línea bajo la nota y, si se pide, el nombre Do-Re-Mi en la segunda.

export const UNITS_PER_BEAT = 4; // semicorcheas por negra
export const UNITS_PER_MEASURE = 16; // 4/4

const SHARP = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLAT = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
const SOLFEGE = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
// quintas de la armadura según la tónica mayor (preferimos la escritura con menos alteraciones)
const FIFTHS_OF_MAJOR = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
// figuras: unidades -> [tipo MusicXML, puntillo]
const FIGURES = [
  [16, 'whole', false],
  [12, 'half', true],
  [8, 'half', false],
  [6, 'quarter', true],
  [4, 'quarter', false],
  [3, 'eighth', true],
  [2, 'eighth', false],
  [1, '16th', false],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function correlation(a, b) {
  const ma = a.reduce((x, y) => x + y, 0) / a.length;
  const mb = b.reduce((x, y) => x + y, 0) / b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Tonalidad: { tonic: 0..11, mode: 'major'|'minor', fifths }. */
export function detectKey(notes) {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[((n.pitch % 12) + 12) % 12] += Math.max(0.05, n.end - n.start);
  let best = { score: -Infinity, tonic: 0, mode: 'major' };
  for (let t = 0; t < 12; t++) {
    const rot = hist.map((_, i) => hist[(i + t) % 12]);
    for (const [mode, prof] of [['major', MAJOR], ['minor', MINOR]]) {
      const s = correlation(rot, prof);
      if (s > best.score) best = { score: s, tonic: t, mode };
    }
  }
  const relMajor = best.mode === 'major' ? best.tonic : (best.tonic + 3) % 12;
  return { tonic: best.tonic, mode: best.mode, fifths: FIFTHS_OF_MAJOR[relMajor] };
}

export function chooseClef(notes) {
  if (!notes.length) return { sign: 'G', line: 2, octave: 0 };
  const sorted = notes.map((n) => n.pitch).sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const low = sorted[Math.floor(sorted.length * 0.25)];
  // sol normal solo si la voz casi no baja del Si3: si no, se llenaría de líneas adicionales
  // (pasa en salsa: los coros agudos suben la mediana aunque el cantante sea tenor)
  if (median >= 62 && low >= 57) return { sign: 'G', line: 2, octave: 0 };
  if (median >= 47) return { sign: 'G', line: 2, octave: -1 }; // voces graves: sol octava baja
  return { sign: 'F', line: 4, octave: 0 };
}

/** Grilla de tiempo: instante (s) de cada semicorchea. Empieza en el primer beat <= 0. */
export function buildGrid(beats, tempo, duration) {
  let b = (beats || []).map(Number).filter((x) => Number.isFinite(x) && x >= 0).sort((x, y) => x - y);
  let step = 60 / (tempo > 30 && tempo < 300 ? tempo : 120);
  if (b.length >= 4) {
    const d = b.slice(1).map((x, i) => x - b[i]).sort((x, y) => x - y);
    step = d[d.length >> 1] || step;
  } else {
    b = [0];
  }
  while (b[0] > 1e-6) b.unshift(b[0] - step);
  const end = Math.max(duration || 0, b[b.length - 1]) + 4 * step;
  while (b[b.length - 1] < end) b.push(b[b.length - 1] + step);
  const grid = new Float64Array((b.length - 1) * UNITS_PER_BEAT + 1);
  for (let i = 0; i < b.length - 1; i++) {
    for (let k = 0; k < UNITS_PER_BEAT; k++) grid[i * UNITS_PER_BEAT + k] = b[i] + ((b[i + 1] - b[i]) * k) / UNITS_PER_BEAT;
  }
  grid[grid.length - 1] = b[b.length - 1];
  return { grid, beatSeconds: step };
}

/** Unidad de grilla más cercana a un instante. */
export function timeToUnit(grid, t) {
  let lo = 0;
  let hi = grid.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (grid[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && Math.abs(grid[lo - 1] - t) <= Math.abs(grid[lo] - t) ? lo - 1 : lo;
}

/** Instante (s) de una posición fraccionaria de la grilla. */
export function unitToTime(grid, u) {
  if (u <= 0) return grid[0];
  if (u >= grid.length - 1) return grid[grid.length - 1];
  const i = Math.floor(u);
  return grid[i] + (grid[i + 1] - grid[i]) * (u - i);
}

/** Descompone una duración en figuras, respetando la posición dentro del compás. */
function figures(pos, len) {
  const out = [];
  while (len > 0) {
    let pick = FIGURES[FIGURES.length - 1];
    for (const f of FIGURES) {
      const [u, , dotted] = f;
      const align = dotted ? (u === 12 ? 4 : u === 6 ? 2 : 1) : u;
      if (u <= len && pos % align === 0) {
        pick = f;
        break;
      }
    }
    out.push(pick);
    pos += pick[0];
    len -= pick[0];
  }
  return out;
}

/** Cuantiza las notas a la grilla. Devuelve [{s, e, pitch, idx}] sin solapes (idx = índice en `notes`). */
export function quantize(notes, grid, transpose = 0) {
  const out = [];
  let prevE = 0;
  notes.forEach((n, idx) => {
    let s = timeToUnit(grid, n.start);
    let e = timeToUnit(grid, n.end);
    if (s < prevE) s = prevE;
    if (e <= s) e = s + 1;
    if (out.length && out[out.length - 1].e > s) out[out.length - 1].e = s;
    if (out.length && out[out.length - 1].e <= out[out.length - 1].s) out.pop();
    out.push({ s, e, pitch: n.pitch + transpose, idx });
    prevE = e;
  });
  return out;
}

/**
 * opts: { notes:[{pitch,start,end}], transpose, beats, tempo, duration, title, lyrics:[texto por nota]|null,
 *         solfege:bool, notation:'latin'|'english' }
 * Devuelve { xml, grid, key, clef, measures }.
 */
export function buildMusicXML(opts) {
  const notes = (opts.notes || []).filter((n) => Number.isFinite(n.pitch) && n.end > n.start);
  const transpose = opts.transpose || 0;
  const shifted = notes.map((n) => ({ ...n, pitch: n.pitch + transpose }));
  const { grid, beatSeconds } = buildGrid(opts.beats, opts.tempo, opts.duration);
  const key = detectKey(shifted.length ? shifted : [{ pitch: 60, start: 0, end: 1 }]);
  const clef = chooseClef(shifted);
  const spell = key.fifths < 0 ? FLAT : SHARP;
  const q = quantize(notes, grid, transpose);
  const lastUnit = q.length ? q[q.length - 1].e : UNITS_PER_MEASURE;
  const measures = Math.max(1, Math.ceil(lastUnit / UNITS_PER_MEASURE));
  const bpm = Math.round(60 / beatSeconds);

  const pitchXml = (midi) => {
    const pc = ((midi % 12) + 12) % 12;
    const [step, alter] = spell[pc];
    const octave = Math.floor(midi / 12) - 1;
    return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>`;
  };
  const noteName = (midi) => {
    const pc = ((midi % 12) + 12) % 12;
    const [step, alter] = spell[pc];
    const acc = alter > 0 ? '#' : alter < 0 ? 'b' : '';
    return opts.notation === 'english' ? `${step}${acc}` : `${SOLFEGE[step]}${acc}`;
  };

  // sílabas: "Gi-" "ta-" "na" -> begin / middle / end (OSMD dibuja el guion entre ellas)
  let prevHyphen = false;
  const lyricXml = (raw) => {
    const hyphen = raw.endsWith('-');
    const text = hyphen ? raw.slice(0, -1) : raw;
    const syllabic = prevHyphen ? (hyphen ? 'middle' : 'end') : hyphen ? 'begin' : 'single';
    prevHyphen = hyphen;
    return `<lyric number="1"><syllabic>${syllabic}</syllabic><text>${esc(text)}</text></lyric>`;
  };

  let qi = 0;
  const parts = [];
  for (let m = 0; m < measures; m++) {
    const m0 = m * UNITS_PER_MEASURE;
    const m1 = m0 + UNITS_PER_MEASURE;
    let body = '';
    if (m === 0) {
      body += `<attributes><divisions>${UNITS_PER_BEAT}</divisions><key><fifths>${key.fifths}</fifths><mode>${key.mode}</mode></key>` +
        `<time><beats>4</beats><beat-type>4</beat-type></time>` +
        `<clef><sign>${clef.sign}</sign><line>${clef.line}</line>${clef.octave ? `<clef-octave-change>${clef.octave}</clef-octave-change>` : ''}</clef></attributes>` +
        `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`;
    }
    let pos = m0;
    const rest = (len) => {
      if (len === UNITS_PER_MEASURE) {
        body += `<note><rest measure="yes"/><duration>${len}</duration></note>`;
        return;
      }
      for (const [u, type, dotted] of figures(pos - m0, len)) body += `<note><rest/><duration>${u}</duration><type>${type}</type>${dotted ? '<dot/>' : ''}</note>`;
    };
    while (qi < q.length && q[qi].s < m1) {
      const n = q[qi];
      if (n.s > pos) {
        rest(n.s - pos);
        pos = n.s;
      }
      const s = Math.max(n.s, m0);
      const e = Math.min(n.e, m1);
      const figs = figures(s - m0, e - s);
      figs.forEach(([u, type, dotted], k) => {
        const first = s === n.s && k === 0;
        const tieStart = k < figs.length - 1 || e < n.e;
        const tieStop = !first;
        let lyr = '';
        if (first) {
          const word = opts.lyrics && opts.lyrics[n.idx];
          if (word) lyr += lyricXml(word);
          if (opts.solfege) lyr += `<lyric number="2"><syllabic>single</syllabic><text>${esc(noteName(n.pitch))}</text></lyric>`;
        }
        body +=
          `<note>${pitchXml(n.pitch)}<duration>${u}</duration>` +
          `${tieStop ? '<tie type="stop"/>' : ''}${tieStart ? '<tie type="start"/>' : ''}` +
          `<type>${type}</type>${dotted ? '<dot/>' : ''}` +
          (tieStart || tieStop ? `<notations>${tieStop ? '<tied type="stop"/>' : ''}${tieStart ? '<tied type="start"/>' : ''}</notations>` : '') +
          `${lyr}</note>`;
      });
      pos = e;
      if (n.e <= m1) qi++;
      else break; // sigue en el próximo compás (ligada)
    }
    if (pos < m1) rest(m1 - pos);
    parts.push(`<measure number="${m + 1}">${body}</measure>`);
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n` +
    `<score-partwise version="4.0"><work><work-title>${esc(opts.title || 'Solfy')}</work-title></work>` +
    `<identification><encoding><software>Solfy</software></encoding></identification>` +
    `<part-list><score-part id="P1"><part-name>Voz</part-name></score-part></part-list>` +
    `<part id="P1">${parts.join('')}</part></score-partwise>\n`;
  return { xml, grid, key, clef, measures };
}
