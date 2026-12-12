import test from 'node:test';
import assert from 'node:assert';
import { ScoreSession } from '../renderer/js/scoring.js';

const notes = [{ pitch: 60, start: 0, end: 1 }, { pitch: 62, start: 1, end: 2 }];

/** Canta todas las notas con un error fijo en cents, 40 lecturas por segundo. */
function cantar(level, cents, { entradaTarde = 0 } = {}) {
  const s = new ScoreSession(notes, { level });
  for (let t = 0.0125; t < 2; t += 0.025) {
    const n = notes.find((x) => t >= x.start && t < x.end);
    // en los primeros `entradaTarde` s de cada nota se canta la nota anterior (desafinado 200 cents)
    const tarde = t - n.start < entradaTarde;
    s.frame(t, tarde ? n.pitch - 2 : n.pitch + cents / 100);
  }
  return s.result();
}

test('afinado: 100 en cualquier nivel', () => {
  for (const level of ['relaxed', 'normal', 'strict']) assert.strictEqual(Math.round(cantar(level, 0).score), 100);
});

test('80 cents de error: relajada lo da por bueno, estricta no', () => {
  const relajada = cantar('relaxed', 80);
  const normal = cantar('normal', 80);
  const estricta = cantar('strict', 80);
  assert.strictEqual(Math.round(relajada.score), 100);
  assert.strictEqual(relajada.hitPct, 100);
  assert.strictEqual(Math.round(normal.score), 50); // dentro de ±125: medio punto
  assert.strictEqual(Math.round(estricta.score), 50);
  assert.strictEqual(estricta.hitPct, 0);
});

test('entrar a la nota un poco tarde (100 ms) no castiga en relajada', () => {
  const relajada = cantar('relaxed', 0, { entradaTarde: 0.1 });
  const estricta = cantar('strict', 0, { entradaTarde: 0.1 });
  assert.strictEqual(Math.round(relajada.score), 100);
  assert.ok(estricta.score < 92, `estricta ${estricta.score}`);
});

test('nivel desconocido usa normal y el resultado dice el nivel', () => {
  assert.strictEqual(cantar('xyz', 0).level, 'normal');
  assert.strictEqual(cantar('relaxed', 0).level, 'relaxed');
});
