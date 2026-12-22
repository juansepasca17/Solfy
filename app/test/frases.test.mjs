import test from 'node:test';
import assert from 'node:assert';
import { detectarFrases, fraseEn } from '../renderer/js/frases.js';

const nota = (start, end) => ({ pitch: 60, start, end });

test('los silencios largos separan frases', () => {
  const notes = [nota(0, 1), nota(1, 2), nota(2, 3), nota(4, 5), nota(5, 6.5), nota(7.5, 8.5), nota(8.5, 11)];
  const f = detectarFrases(notes);
  assert.deepStrictEqual(f.map((x) => [x.first, x.last]), [[0, 2], [3, 4], [5, 6]]);
  assert.strictEqual(fraseEn(f, 3.5), 1);
  assert.strictEqual(fraseEn(f, 100), 2);
});

test('una frase muy corta se une a la siguiente', () => {
  const notes = [nota(0, 0.4), nota(1.5, 3), nota(3, 4.5)];
  const f = detectarFrases(notes);
  assert.strictEqual(f.length, 1);
  assert.deepStrictEqual([f[0].start, f[0].end], [0, 4.5]);
});

test('una frase sin pausas se corta al llegar al máximo', () => {
  const notes = Array.from({ length: 40 }, (_, i) => nota(i * 0.5, i * 0.5 + 0.5));
  const f = detectarFrases(notes, { maxDur: 6 });
  assert.ok(f.length >= 3);
  for (const x of f) assert.ok(x.end - x.start <= 6.5);
});

test('sin notas', () => assert.deepStrictEqual(detectarFrases([]), []));

test('el repaso prioriza una frase con voz y omite silencios y notas afinadas', async () => {
  const { recomendarFrase } = await import('../renderer/js/frases.js');
  const { ScoreSession } = await import('../renderer/js/scoring.js');
  const notes = [nota(0,3),nota(4,7),nota(8,11)];
  const s = new ScoreSession(notes,{transpose:2});
  const frases = detectarFrases(notes);
  for (let i=0;i<100;i++) {
    s.frame(i/40,null);
    s.frame(4+i/40,62);
  }
  assert.equal(recomendarFrase(frases,s),null);
  for (let i=0;i<100;i++) s.frame(8+i/40,60);
  const f=recomendarFrase(frases,s);
  assert.equal(f.start,8);
  assert.equal(f.target,62);
  assert.equal(f.direction,'grave');
});
