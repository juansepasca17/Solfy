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

test('el ejercicio conserva las tres exigencias y no puntúa una desconexión', () => {
  const datos = registro(() => 69.9);
  for (const [nivel, puntos] of [['relaxed',100],['normal',50],['strict',50]]) {
    assert.equal(evaluarNota(datos,69,0,2,nivel).puntos, puntos);
  }
  const corte = evaluarNota(datos.filter(x => x.t < 0.5 || x.t > 1.5),69,0,2);
  assert.equal(corte.estado,'captura incompleta');
  assert.equal(corte.puntos,undefined);
});

test('la compensación resta el retardo y mantiene el puntaje incluso a media velocidad', async () => {
  const { tiempoLectura } = await import('../renderer/js/scoring.js');
  for (const rate of [0.5,1,1.25]) {
    const intento = (demora, ajuste) => evaluarNota(Array.from({length:210}, (_,i) => {
      const t = (i-50+0.5)/50;
      const posicion = 4+t+(demora/1000+0.03)*rate;
      return {t:tiempoLectura(posicion,rate,10.03,10,ajuste),midi:t < 0 || t >= 2 ? 60 : t < 0.6 ? 68 : 69};
    }),69,4,6);
    const base = intento(0,0);
    for (const ms of [60,180,320]) {
      const r = intento(ms,ms);
      assert.equal(r.estado,'medida');
      assert.ok(Math.abs(base.puntos-r.puntos)<=2);
    }
    assert.ok(intento(320,-320).puntos < base.puntos-2);
  }
});
