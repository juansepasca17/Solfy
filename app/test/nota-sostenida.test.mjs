import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluarNota } from '../renderer/js/nota-sostenida.js';

const registro = fn => Array.from({length:101}, (_,i) => ({t:i/50, midi:fn(i/50)}));
const medir = f => evaluarNota(registro(f), 69, 0, 2);

test('una sola nota distingue afinación central y dispersión del vibrato', () => {
  const r = medir(t => 69 + 0.6 * Math.sin(10 * Math.PI * t));
  assert.equal(r.estado, 'medida');
  assert.ok(Math.abs(r.centro) < 1);
  assert.ok(r.dispersion > 30);
  assert.equal(medir(() => 68.75).centro, -25);
  assert.equal(medir(() => 81).centro, 1200);
});

test('silencio y desconexión no se convierten en una nota mala', () => {
  assert.equal(medir(() => null).estado, 'voz insuficiente');
  const dos = [{t:0,midi:69},{t:2,midi:69}];
  assert.equal(evaluarNota(dos,69,0,2).estado, 'captura incompleta');
  assert.equal(medir(() => 69).errorAbsoluto, 0);
});
