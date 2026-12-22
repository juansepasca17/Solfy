'use strict';
// Ejercicio de ida y vuelta de una salida del motor en perfiles desechables.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Library } = require('../lib/library');
const { Packager } = require('../lib/package');

async function verify(src, output) {
  const root = fs.mkdtempSync(path.join(path.dirname(output), 'qa-'));
  const origin = new Library(root);
  const target = new Library(path.join(root, 'dest'));
  const id = randomUUID();
  const dir = origin.dir(id);
  fs.mkdirSync(dir);
  for (const name of ['meta.json','notes.json','notes_learning.json','pitch_curve.json',
    'lyrics.json','instrumental.ogg','vocals.ogg']) {
    fs.copyFileSync(path.join(src,name),path.join(dir,name));
  }
  const { title, duration } = JSON.parse(fs.readFileSync(path.join(dir,'meta.json'),'utf8'));
  origin.update(id,{ id,title,duration,status:'ready',hasLyrics:true });
  await origin.writeMidis(id);
  const data = new Packager(origin,require('../package.json').version).exportSong(id);
  await new Packager(target,'qa').importPackage(data);
  const before = origin.load(id);
  const after = target.load(id);
  for (const k of ['notes','notesLearning','lyrics']) {
    assert.ok(before[k].length);
    assert.equal(after[k].length,before[k].length);
  }
  for (const f of ['vocals.ogg','instrumental.ogg','melody.mid','melody_learning.mid']) {
    const original = fs.readFileSync(path.join(dir,f));
    assert.ok(original.length);
    assert.ok(original.equals(fs.readFileSync(path.join(target.dir(id),f))),f);
  }
  fs.writeFileSync(output,data,{flag:'wx'});
  console.log({duration,notes:after.notes.length,learning:after.notesLearning.length,
    words:after.lyrics.length,first:after.lyrics[0].start,bytes:data.length});
}
verify(...process.argv.slice(2)).catch(e => {console.error(e); process.exitCode=1;});
