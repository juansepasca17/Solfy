import test from 'node:test';
import assert from 'node:assert';
import { silabas, letraPorNota } from '../renderer/js/silabas.js';

test('silabeo del español', () => {
  const casos = {
    corazón: ['co', 'ra', 'zón'],
    pedacito: ['pe', 'da', 'ci', 'to'],
    gitana: ['gi', 'ta', 'na'],
    quiero: ['quie', 'ro'],
    nunca: ['nun', 'ca'],
    hombre: ['hom', 'bre'],
    instrumento: ['ins', 'tru', 'men', 'to'],
    poeta: ['po', 'e', 'ta'],
    país: ['pa', 'ís'],
    muchacho: ['mu', 'cha', 'cho'],
    calle: ['ca', 'lle'],
    perro: ['pe', 'rro'],
    sol: ['sol'],
    y: ['y'],
  };
  for (const [p, esperado] of Object.entries(casos)) assert.deepStrictEqual(silabas(p), esperado, p);
});

test('conserva mayúsculas y puntuación', () => {
  assert.deepStrictEqual(silabas('Gitana,'), ['Gi', 'ta', 'na,']);
  assert.deepStrictEqual(silabas('¡Ay!'), ['¡Ay!']);
});

test('una palabra que cubre tres notas se reparte en sílabas', () => {
  const notes = [{ start: 0, end: 0.3 }, { start: 0.3, end: 0.6 }, { start: 0.6, end: 1.2 }, { start: 1.3, end: 1.6 }];
  const words = [{ word: 'Gitana', start: 0, end: 1.2 }, { word: 'mía', start: 1.3, end: 1.6 }];
  assert.deepStrictEqual(letraPorNota(notes, words), ['Gi-', 'ta-', 'na', 'mía']);
});

test('melisma: más notas que sílabas deja notas sin texto', () => {
  const notes = [{ start: 0, end: 0.2 }, { start: 0.2, end: 0.4 }, { start: 0.4, end: 0.6 }];
  assert.deepStrictEqual(letraPorNota(notes, [{ word: 'sol', start: 0, end: 0.6 }]), ['sol', '', '']);
});

test('más sílabas que notas: las sobrantes van en la última', () => {
  const notes = [{ start: 0, end: 0.5 }, { start: 0.5, end: 1 }];
  assert.deepStrictEqual(letraPorNota(notes, [{ word: 'pedacito', start: 0, end: 1 }]), ['pe-', 'dacito']);
});

test('sin letra o sin notas no falla', () => {
  assert.deepStrictEqual(letraPorNota([{ start: 0, end: 1 }], null), ['']);
  assert.deepStrictEqual(letraPorNota([], [{ word: 'x', start: 0, end: 1 }]), []);
});

test('por palabras: cada palabra entera en su primera nota, como antes', () => {
  const notes = [0, 0.3, 0.6, 0.9].map((s) => ({ start: s, end: s + 0.3 }));
  const words = [{ word: 'Gitana', start: 0, end: 0.9 }, { word: 'mía', start: 0.9, end: 1.2 }];
  assert.deepStrictEqual(letraPorNota(notes, words, true), ['Gitana', '', '', 'mía']);
});

test('por palabras junta la letra que ya venía en sílabas ("ca-" "ra,")', () => {
  const notes = [0, 0.3, 0.6].map((s) => ({ start: s, end: s + 0.3 }));
  const words = [{ word: 'tu', start: 0, end: 0.3 }, { word: 'ca-', start: 0.3, end: 0.6 }, { word: 'ra,', start: 0.6, end: 0.9 }];
  assert.deepStrictEqual(letraPorNota(notes, words, true), ['tu', 'cara,', '']);
  assert.deepStrictEqual(letraPorNota(notes, words), ['tu', 'ca-', 'ra,']);
});
