'use strict';
// node --test test/*.test.js

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { zipSync, strToU8 } = require('fflate');
const { Library } = require('../lib/library');
const { Packager } = require('../lib/package');
const { buildMidi, parseMidi } = require('../lib/midi');

const OGG = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(200, 1)]);

function tmpLibrary() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'solfy-test-'));
  return new Library(dir);
}

/** Crea una canción "procesada" falsa en la biblioteca. */
async function fakeSong(lib, { lyrics = true } = {}) {
  const id = '11111111-2222-4333-8444-555555555555';
  const dir = path.join(lib.root, id);
  fs.mkdirSync(dir, { recursive: true });
  const notes = [
    { note: 'C4', freq: 261.63, start: 0.5, end: 1.0 },
    { note: 'E4', freq: 329.63, start: 1.0, end: 1.6 },
  ];
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify(notes));
  fs.writeFileSync(path.join(dir, 'notes_learning.json'), JSON.stringify(notes));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ title: 'Prueba', duration: 3, tuning_offset_cents: -12, tempo_bpm: 120, beats: [0, 0.5, 1], range: { low: 60, high: 64 } }));
  fs.writeFileSync(path.join(dir, 'pitch_curve.json'), JSON.stringify({ hop: 0.02, midi: [null, 60.1, 60.2] }));
  if (lyrics) fs.writeFileSync(path.join(dir, 'lyrics.json'), JSON.stringify([{ word: 'Hola', start: 0.5, end: 0.9 }]));
  fs.writeFileSync(path.join(dir, 'instrumental.ogg'), OGG);
  fs.writeFileSync(path.join(dir, 'vocals.ogg'), OGG);
  lib.update(id, { id, title: 'Prueba', status: 'ready', duration: 3, hasLyrics: lyrics, created: new Date().toISOString() });
  await lib.writeMidis(id);
  return id;
}

test('exportar e importar un .solfy en otra biblioteca conserva todo', async () => {
  const a = tmpLibrary();
  const id = await fakeSong(a);
  const source = "  ¿Hola?  (eco)\r\n\r\n¡Hola!  ";
  a.saveLyrics(id,[{word:'Hola', start:0.5,end:0.9,pending:true}],source);
  const buf = new Packager(a, 'test').exportSong(id);

  const b = tmpLibrary();
  const { song, updated } = await new Packager(b, 'test').importPackage(buf);
  assert.strictEqual(updated, false);
  assert.strictEqual(song.id, id);
  const loaded = b.load(id);
  assert.strictEqual(loaded.notes.length, 2);
  assert.strictEqual(loaded.lyrics[0].word, 'Hola');
  assert.equal(loaded.lyricSource, source);
  assert.equal(loaded.lyrics[0].pending,true);
  assert.strictEqual(loaded.meta.tuning_offset_cents, -12);
  assert.deepStrictEqual(loaded.media, { instrumental: true, vocals: true });
  assert.ok(fs.existsSync(path.join(b.dir(id), 'melody.mid')));
});

test('reimportar el mismo paquete con ediciones actualiza la canción sin duplicarla', async () => {
  const a = tmpLibrary();
  const id = await fakeSong(a);
  const pk = new Packager(a, 'test');
  const buf = pk.exportSong(id);
  await a.saveNotes(id, 'normal', [{ note: 'G4', start: 0.5, end: 1.0 }]); // edición local
  const { updated } = await pk.importPackage(buf);
  assert.strictEqual(updated, true);
  assert.strictEqual(a.list().length, 1);
  assert.strictEqual(a.load(id).notes[0].note, 'C4');
});

test('el paquete conserva las asignaciones y permite exportar una voz como canción independiente', async () => {
  const a=tmpLibrary(), id=await fakeSong(a);
  const notes=[
    {note:'C4',start:0.5,end:1.5},
    {note:'G4',start:0.5,end:1.5,voice:2},
    {note:'A4',start:1.5,end:2,voice:2},
  ];
  await a.saveNotes(id,'normal',notes);
  const exported=new Packager(a,'test').exportSong(id);
  const b=tmpLibrary();
  await new Packager(b,'test').importPackage(exported);
  const saved=b.load(id).notes;
  assert.deepEqual(saved.map(note=>note.voice),[undefined,2,2]);
  const notesVoice2=saved.filter(note=>note.voice===2);
  const selected=b.selectedMidi(id,notesVoice2);
  assert.deepEqual(parseMidi(selected).notes.map(note=>note.pitch),[67,69]);
  const voicePackager=new Packager(b,'test');
  const single=voicePackager.exportSong(id,{selection:{voice:2,notes:notesVoice2}});
  const {song,updated}=await voicePackager.importPackage(single);
  assert.equal(updated,false);
  assert.notStrictEqual(song.id,id);
  assert.equal(song.title,'Prueba (voz 2)');
  const reimported=b.load(song.id);
  assert.deepEqual(reimported.notes.map(n=>n.note),['G4','A4']);
  assert.deepEqual(reimported.notes,reimported.notesLearning);
  assert.equal(reimported.notes[0].voice,undefined);
  assert.deepEqual(reimported.media,{instrumental:true,vocals:false});
  assert.equal(reimported.lyrics,null);
  assert.deepEqual(parseMidi(fs.readFileSync(b.midiPath(song.id,'normal'))).notes.map(n=>n.pitch),[67,69]);
  assert.equal(b.load(id).notes.length,3);
  assert.throws(()=>voicePackager.exportSong(id,{selection:{voice:2,notes:[]}}),/No hay notas/);
});

test('un paquete con rutas peligrosas o archivos extra no escribe fuera de la biblioteca', async () => {
  const lib = tmpLibrary();
  const evil = zipSync({
    'manifest.json': strToU8(JSON.stringify({ app: 'solfy', format: 1, id: 'x', title: 'Mal' })),
    'notes.json': strToU8(JSON.stringify([{ note: 'C4', start: 0, end: 1 }])),
    'meta.json': strToU8(JSON.stringify({ duration: 2 })),
    '../../escape.txt': strToU8('mal'),
    'virus.exe': strToU8('MZ'),
  });
  const { song } = await new Packager(lib, 'test').importPackage(Buffer.from(evil));
  assert.ok(/^[0-9a-f-]{36}$/.test(song.id)); // id inválido -> uno nuevo
  assert.ok(!fs.existsSync(path.join(lib.root, '..', 'escape.txt')));
  assert.deepStrictEqual(fs.readdirSync(lib.dir(song.id)).sort(), ['meta.json', 'notes.json', 'melody.mid', 'melody_learning.mid', 'song.json'].sort());
});

test('rechaza paquetes con notas inválidas o de otra app', async () => {
  const lib = tmpLibrary();
  const pk = new Packager(lib, 'test');
  const bad = zipSync({
    'manifest.json': strToU8(JSON.stringify({ app: 'solfy', format: 1 })),
    'notes.json': strToU8(JSON.stringify([{ note: 'Z9', start: 0, end: 1 }])),
    'meta.json': strToU8('{}'),
  });
  await assert.rejects(() => pk.importPackage(Buffer.from(bad)), /Nota inválida/);
  const other = zipSync({ 'manifest.json': strToU8(JSON.stringify({ app: 'otra' })) });
  await assert.rejects(() => pk.importPackage(Buffer.from(other)), /no es un paquete de Solfy/);
  await assert.rejects(() => pk.importPackage(Buffer.from('no es zip')), /no es un paquete/);
  const future = zipSync({ 'manifest.json': strToU8(JSON.stringify({ app: 'solfy', format: 99 })) });
  await assert.rejects(() => pk.importPackage(Buffer.from(future)), /más nueva/);
});

test('leer un MIDI: ida y vuelta con el generador de Solfy', () => {
  const notes = [
    { note: 'C4', start: 0, end: 0.5 },
    { note: 'D4', start: 0.5, end: 1 },
    { note: 'E4', start: 1, end: 2 },
  ];
  const parsed = parseMidi(buildMidi(notes, { title: 'x' }));
  assert.deepStrictEqual(parsed.notes.map((n) => n.pitch), [60, 62, 64]);
  assert.ok(Math.abs(parsed.notes[2].end - 2) < 0.01);
  assert.ok(parsed.beats.length >= 4);
});

test('MIDI con acordes: se queda con la melodía (la nota más aguda)', () => {
  const chord = [
    { note: 'C4', start: 0, end: 1 },
    { note: 'E4', start: 0, end: 1 },
    { note: 'G4', start: 0, end: 1 },
    { note: 'A4', start: 1, end: 2 },
  ];
  const parsed = parseMidi(buildMidi(chord));
  assert.deepStrictEqual(parsed.notes.map((n) => n.pitch), [67, 69]);
});

test('importar un .mid crea una canción solo con piano (sin audio)', async () => {
  const lib = tmpLibrary();
  const mid = buildMidi([
    { note: 'A4', start: 0, end: 0.4 },
    { note: 'B4', start: 0.4, end: 0.8 },
    { note: 'C5', start: 0.8, end: 1.6 },
  ]);
  const { song } = await new Packager(lib, 'test').importMidi(mid, 'melodia.mid');
  const loaded = lib.load(song.id);
  assert.strictEqual(song.title, 'melodia');
  assert.strictEqual(song.source, 'midi');
  assert.deepStrictEqual(loaded.media, { instrumental: false, vocals: false });
  assert.deepStrictEqual(loaded.notes.map((n) => n.note), ['A4', 'B4', 'C5']);
  await assert.rejects(() => new Packager(lib, 'test').importMidi(Buffer.from('nada'), 'x.mid'), /MIDI/);
});

test('respaldo: restaurar en otra PC trae canciones e historial sin duplicar', async () => {
  const a = tmpLibrary();
  const id = await fakeSong(a);
  a.addScore({ songId: id, mode: 'normal', speed: 1, transpose: 0, octaveFree: false, score: 80, hitPct: 70, grade: 'A', notes: 2 });
  const { buffer, songs } = new Packager(a, 'test').exportBackup();
  assert.strictEqual(songs, 1);

  const b = tmpLibrary();
  const pk = new Packager(b, 'test');
  const r1 = await pk.importBackup(buffer);
  assert.deepStrictEqual(r1, { songs: 1, scores: 1 });
  const r2 = await pk.importBackup(buffer); // otra vez: nada nuevo
  assert.deepStrictEqual(r2, { songs: 1, scores: 0 });
  assert.strictEqual(b.scores().length, 1);
  assert.strictEqual(b.list().length, 1);
});

test('el borrador privado no sale en el paquete y se conservan los saltos de la letra sincronizada', async () => {
  const a=tmpLibrary(), b=tmpLibrary();
  const id=await fakeSong(a);
  const text='línea uno\nlínea dos';
  a.saveLyricDraft(id,text);
  assert.equal(a.load(id).lyricDraft,text);
  assert.equal(a.load(id).lyrics[0].word,'Hola');
  assert.throws(()=>a.saveLyricDraft(id,'x'.repeat(20001)));
  const lyrics=a.saveLyrics(id,[{word:'Luz',start:0,end:0.4},{word:'Sol',lineStart:true,start:1,end:1.5}]);
  const buf=new Packager(a,'test').exportSong(id);
  await new Packager(b,'test').importPackage(buf);
  assert.equal(b.load(id).lyricDraft,'');
  assert.deepStrictEqual(b.load(id).lyrics,lyrics);
  assert.equal(b.load(id).lyrics[1].lineStart,true);
});

test('MIDI de la voz elegida excluye las demás notas y no modifica la canción',async()=>{
  const lib=tmpLibrary(),id=await fakeSong(lib);
  const {selectVoice}=await import('../renderer/js/roles.js');
  const all=[{note:'D4',start:0,end:1},{note:'E4',start:1,end:2}];
  const selection=selectVoice(all,{mode:'chorus',spans:[{a:1,b:2}]});
  assert.deepEqual(parseMidi(lib.selectedMidi(id,selection)).notes.map(n=>n.pitch),[64]);
  assert.equal(lib.load(id).notes.length,2);
});
