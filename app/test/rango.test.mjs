import test from 'node:test';
import assert from 'node:assert/strict';
import { rangoDe, sumarLectura, tonoSugerido } from '../renderer/js/rango.js';

test('sin datos suficientes no hay rango', () => {
  assert.equal(rangoDe({}), null);
  assert.equal(rangoDe({ 60: 10 }), null);
});

test('el rango ignora las notas sueltas de los extremos', () => {
  const h = {};
  for (let m = 50; m <= 62; m++) for (let i = 0; i < 100; i++) sumarLectura(h, m + 0.2);
  for (let i = 0; i < 5; i++) sumarLectura(h, 75); // un gallo
  sumarLectura(h, null);
  sumarLectura(h, 200);
  const r = rangoDe(h);
  assert.ok(r.bajo <= 51 && r.alto >= 61 && r.alto < 75, JSON.stringify(r));
});

test('sugiere bajar el tono si la canción te queda alta', () => {
  const notas = [60, 62, 64, 65, 67, 69].map((p, i) => ({ pitch: p, start: i, end: i + 1 }));
  const s = tonoSugerido(notas, { bajo: 50, alto: 60 });
  assert.equal(s.tono, -9); // el cambio más chico que la deja entera dentro (51–60)
  assert.equal(s.dentro, 100);
});

test('si ya cabe, no cambia nada', () => {
  const notas = [{ pitch: 55, start: 0, end: 1 }];
  assert.deepEqual(tonoSugerido(notas, { bajo: 50, alto: 60 }), { tono: 0, dentro: 100 });
  assert.equal(tonoSugerido(notas, null), null);
});
