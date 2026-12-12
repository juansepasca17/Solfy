import test from 'node:test';
import assert from 'node:assert';
import { racha } from '../renderer/js/racha.js';

const ahora = new Date(2026, 11, 12, 18, 0); // 12 de diciembre, 6 p. m. (hora local)
const dia = (d, h = 10) => ({ date: new Date(2026, 11, d, h, 0).toISOString() });

test('días seguidos hasta hoy', () => {
  assert.deepStrictEqual(racha([dia(10), dia(11), dia(12), dia(12, 15)], ahora), { dias: 3, hoy: 2, practicoHoy: true });
});

test('si hoy no practicaste, la racha de ayer sigue viva', () => {
  assert.deepStrictEqual(racha([dia(9), dia(10), dia(11)], ahora), { dias: 3, hoy: 0, practicoHoy: false });
});

test('un día sin práctica corta la racha', () => {
  assert.strictEqual(racha([dia(8), dia(9), dia(11), dia(12)], ahora).dias, 2);
  assert.strictEqual(racha([dia(5)], ahora).dias, 0);
  assert.strictEqual(racha([], ahora).dias, 0);
});
