'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Takes } = require('../lib/takes');

const ID = '0123abcd-0000-4000-8000-000000000001';

function fakeLibrary(root) {
  return {
    dir: (id) => path.join(root, id),
    song: (id) => (id === ID ? { id, title: 'Gitana' } : null),
    list: () => [{ id: ID, title: 'Gitana' }],
  };
}

test('guardar, listar, leer y borrar una toma', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'solfy-takes-'));
  const t = new Takes(fakeLibrary(root));
  const buf = Buffer.alloc(500, 7);
  const file = await t.save(ID, 'audio/webm;codecs=opus', buf);
  assert.match(file, /^toma-\d{13}\.webm$/);
  const lista = t.list();
  assert.strictEqual(lista.length, 1);
  assert.deepStrictEqual([lista[0].title, lista[0].file, lista[0].bytes], ['Gitana', file, 500]);
  const r = await t.read(ID, file);
  assert.strictEqual(r.mime, 'audio/webm');
  assert.deepStrictEqual(Buffer.from(r.b64, 'base64'), buf);
  await t.remove(ID, file);
  assert.strictEqual(t.list().length, 0);
});

test('rechaza tipos, tamaños y nombres de archivo inválidos', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'solfy-takes-'));
  const t = new Takes(fakeLibrary(root));
  await assert.rejects(t.save(ID, 'text/html', Buffer.alloc(500)));
  await assert.rejects(t.save(ID, 'audio/webm', Buffer.alloc(10)));
  await assert.rejects(t.read(ID, '../song.json'));
  await assert.rejects(t.remove(ID, '..\\..\\x.webm'));
  assert.throws(() => t.path(ID, 'toma-1.webm'));
});

test('el tiempo de la toma se guarda localmente y se borra junto a ella', async () => {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'solfy-timing-'));
  const t=new Takes(fakeLibrary(root));
  const file=await t.save(ID,'audio/webm',Buffer.alloc(300,1),{start:76.25,rate:0.7,other:'privado'});
  assert.deepStrictEqual((await t.read(ID,file)).position,{start:76.25,rate:0.7});
  const side=t.path(ID,file)+'.json';
  await t.remove(ID,file);
  assert.equal(fs.existsSync(side),false);
});
