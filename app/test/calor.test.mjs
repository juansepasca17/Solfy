import test from 'node:test';
import assert from 'node:assert/strict';
import { sumarIntento, fallo, peores, claveNota } from '../renderer/js/calor.js';

const notas = [
  { pitch: 60, start: 0, end: 1 },
  { pitch: 62, start: 1.04, end: 2 },
  { pitch: 64, start: 2, end: 3 },
];

test('acumula aciertos y fallos por nota', () => {
  const m = {};
  sumarIntento(m, notas, [{ idx: 0, estado: 'hit' }, { idx: 1, estado: 'miss' }, { idx: 2, estado: 'half' }]);
  sumarIntento(m, notas, [{ idx: 0, estado: 'hit' }, { idx: 1, estado: 'miss' }, { idx: 2, estado: 'hit' }, { idx: 9, estado: 'miss' }]);
  assert.equal(fallo(m, notas[0]), 0);
  assert.equal(fallo(m, notas[1]), 1);
  assert.equal(fallo(m, notas[2]), 0.5 / 1.5);
  assert.equal(fallo(m, { pitch: 70, start: 5 }), null);
  assert.deepEqual(peores(m, notas).map((x) => x.idx), [1]);
});

test('la clave tolera pequeños corrimientos del inicio', () => {
  assert.equal(claveNota({ pitch: 62, start: 1.04 }), claveNota({ pitch: 62, start: 1.01 }));
});
