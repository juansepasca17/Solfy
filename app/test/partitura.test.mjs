// node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert';
import { buildMusicXML, detectKey, chooseClef, buildGrid, timeToUnit, unitToTime } from '../renderer/js/partitura.js';

const beats = Array.from({ length: 200 }, (_, i) => i * 0.5); // 120 bpm
const n = (pitch, start, end) => ({ pitch, start, end });

/** Lector mínimo: por compás, suma de duraciones y lista de notas {pitch, tieStart, tieStop, lyrics}. */
function readScore(xml) {
  const measures = [...xml.matchAll(/<measure number="(\d+)">([\s\S]*?)<\/measure>/g)].map((m) => {
    const notes = [...m[2].matchAll(/<note>([\s\S]*?)<\/note>/g)].map((x) => {
      const body = x[1];
      const step = /<step>(\w)<\/step>/.exec(body);
      return {
        rest: body.includes('<rest'),
        duration: Number(/<duration>(\d+)<\/duration>/.exec(body)[1]),
        step: step && step[1],
        alter: Number((/<alter>(-?\d)<\/alter>/.exec(body) || [0, 0])[1]),
        octave: Number((/<octave>(\d)<\/octave>/.exec(body) || [0, 0])[1]),
        tieStart: body.includes('<tie type="start"/>'),
        tieStop: body.includes('<tie type="stop"/>'),
        lyrics: [...body.matchAll(/<text>([^<]*)<\/text>/g)].map((l) => l[1]),
      };
    });
    return { number: Number(m[1]), notes, total: notes.reduce((s, x) => s + x.duration, 0) };
  });
  return measures;
}

test('cada compás suma exactamente 4/4 y las notas aparecen en orden', () => {
  const notes = [n(60, 0, 0.5), n(62, 0.5, 1), n(64, 1, 2), n(65, 2.25, 2.5), n(67, 3, 5.75)];
  const { xml } = buildMusicXML({ notes, beats, tempo: 120, duration: 8 });
  const ms = readScore(xml);
  for (const m of ms) assert.strictEqual(m.total, 16, `compás ${m.number} suma ${m.total}`);
  const pitched = ms.flatMap((m) => m.notes).filter((x) => !x.rest && !x.tieStop);
  assert.deepStrictEqual(pitched.map((x) => x.step), ['C', 'D', 'E', 'F', 'G']);
});

test('una nota que cruza la barra se parte con ligadura', () => {
  const { xml } = buildMusicXML({ notes: [n(67, 1.5, 3)], beats, tempo: 120, duration: 4 }); // de la unidad 12 a la 24
  const ms = readScore(xml);
  const g = ms.flatMap((m) => m.notes).filter((x) => !x.rest);
  assert.ok(g.length >= 2);
  assert.ok(g[0].tieStart && !g[0].tieStop);
  assert.ok(g[g.length - 1].tieStop && !g[g.length - 1].tieStart);
  assert.strictEqual(g.reduce((s, x) => s + x.duration, 0), 12);
});

test('tonalidad: Do mayor, Sol mayor y La menor', () => {
  const scale = (root, steps) => steps.map((s, i) => n(root + s, i, i + 1));
  assert.deepStrictEqual(detectKey(scale(60, [0, 2, 4, 5, 7, 9, 11, 12, 7, 4, 0])).fifths, 0);
  assert.strictEqual(detectKey(scale(67, [0, 2, 4, 5, 7, 9, 11, 12, 7, 4, 0])).fifths, 1);
  const am = detectKey(scale(57, [0, 2, 3, 5, 7, 8, 11, 12, 7, 3, 0, 0, 0]));
  assert.strictEqual(am.mode, 'minor');
  assert.strictEqual(am.fifths, 0);
});

test('en tonalidad con bemoles se escribe Mib y no Re#', () => {
  const ebMajor = [63, 65, 67, 68, 70, 72, 74, 75, 70, 67, 63].map((p, i) => n(p, i * 0.5, i * 0.5 + 0.5));
  const { xml, key } = buildMusicXML({ notes: ebMajor, beats, tempo: 120, duration: 7 });
  assert.strictEqual(key.fifths, -3);
  const first = readScore(xml)[0].notes.find((x) => !x.rest);
  assert.deepStrictEqual([first.step, first.alter], ['E', -1]);
});

test('clave según el rango: sol, sol 8vb para voz grave y fa', () => {
  assert.deepStrictEqual(chooseClef([n(67, 0, 1), n(72, 1, 2)]), { sign: 'G', line: 2, octave: 0 });
  assert.deepStrictEqual(chooseClef([n(50, 0, 1), n(55, 1, 2)]), { sign: 'G', line: 2, octave: -1 });
  assert.deepStrictEqual(chooseClef([n(40, 0, 1), n(43, 1, 2)]), { sign: 'F', line: 4, octave: 0 });
  // tenor con coros agudos al principio (caso Gitana): mediana alta pero baja mucho -> sol 8vb
  const tenor = [...[74, 73, 74, 73].map((p, i) => n(p, i, i + 1)), ...[54, 55, 57, 59, 62, 52, 54, 59].map((p, i) => n(p, 10 + i, 11 + i))];
  assert.deepStrictEqual(chooseClef(tenor), { sign: 'G', line: 2, octave: -1 });
});

test('letra y nombres Do-Re-Mi bajo las notas', () => {
  const { xml } = buildMusicXML({ notes: [n(60, 0, 0.5), n(62, 0.5, 1)], beats, tempo: 120, duration: 2, lyrics: ['Gi', 'ta'], solfege: true });
  const g = readScore(xml).flatMap((m) => m.notes).filter((x) => !x.rest);
  assert.deepStrictEqual(g[0].lyrics, ['Gi', 'Do']);
  assert.deepStrictEqual(g[1].lyrics, ['ta', 'Re']);
});

test('sílabas con guion: begin / middle / end', () => {
  const { xml } = buildMusicXML({ notes: [n(60, 0, 0.5), n(62, 0.5, 1), n(64, 1, 1.5), n(65, 1.5, 2)], beats, tempo: 120, duration: 3, lyrics: ['Gi-', 'ta-', 'na', 'sol'] });
  const syl = [...xml.matchAll(/<syllabic>(\w+)<\/syllabic><text>([^<]*)<\/text>/g)].map((m) => `${m[1]}:${m[2]}`);
  assert.deepStrictEqual(syl, ['begin:Gi', 'middle:ta', 'end:na', 'single:sol']);
});

test('caracteres especiales de la letra se escapan', () => {
  const { xml } = buildMusicXML({ notes: [n(60, 0, 1)], beats, tempo: 120, duration: 2, lyrics: ['<a&b>'], title: 'Tú & yo' });
  assert.ok(xml.includes('&lt;a&amp;b&gt;'));
  assert.ok(xml.includes('Tú &amp; yo'));
});

test('grilla: ida y vuelta tiempo <-> unidad, aun si los beats empiezan tarde', () => {
  const { grid } = buildGrid([0.37, 0.87, 1.37, 1.87, 2.37], 0, 5);
  assert.ok(grid[0] <= 0);
  const u = timeToUnit(grid, 1.37);
  assert.ok(Math.abs(unitToTime(grid, u) - 1.37) < 1e-6);
});

test('canción larga y densa (2000 notas) en menos de 1 s, todos los compases completos', () => {
  const notes = Array.from({ length: 2000 }, (_, i) => n(60 + ((i * 7) % 12), i * 0.21, i * 0.21 + 0.17));
  const longBeats = Array.from({ length: 1000 }, (_, i) => i * 0.5);
  const t0 = Date.now();
  const { xml, measures } = buildMusicXML({ notes, beats: longBeats, tempo: 120, duration: 430 });
  assert.ok(Date.now() - t0 < 1000);
  assert.ok(measures > 100);
  for (const m of readScore(xml)) assert.strictEqual(m.total, 16, `compás ${m.number}`);
});
