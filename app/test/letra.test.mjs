import test from 'node:test';
import assert from 'node:assert';
import { alinearLetra, letraSobreNotas, normalizar, palabrasDe, leerLrc } from '../renderer/js/letra.js';

test('LRC ordena repeticiones, ignora metadatos y limita los tiempos', () => {
  const result = leerLrc('[ar:Prueba]\n[00:08.50][00:01.5]Sol y luz\n[00:02.50]Vuelve\n[01:00]Tarde\n[offset:-500]', 9);
  assert.deepEqual(result.map(w => w.word), ['Sol','y','luz','Vuelve','Sol','y','luz']);
  assert.deepEqual([result[0].start, result[3].start, result[4].start], [1,2,8]);
  assert.ok(result.every(w => w.end > w.start && w.end <= 9));
});

test('LRC sin marcas válidas no reemplaza la letra', () => {
  assert.deepEqual(leerLrc('[10:00]Texto\n[00:77]Incorrecto', 8), []);
});

const w = (word, start, end) => ({ word, start, end });

test('normaliza tildes, mayúsculas y puntuación', () => {
  assert.strictEqual(normalizar('¡Corazón,'), 'corazon');
  assert.deepStrictEqual(palabrasDe('Por si un día [Coro] me muero (x2)\nGitana'), ['Por', 'si', 'un', 'día', 'me', 'muero', 'Gitana']);
});

test('corrige lo que Whisper entendió mal y conserva sus tiempos', () => {
  // Whisper oyó "y tú le este papel" en vez de "y tú lees este papel"
  const rec = [w('y', 1, 1.2), w('tú', 1.2, 1.4), w('le', 1.4, 1.6), w('este', 1.6, 1.9), w('papel', 1.9, 2.5)];
  const out = alinearLetra('y tú lees este papel', rec);
  assert.deepStrictEqual(out.map((x) => x.word), ['y', 'tú', 'lees', 'este', 'papel']);
  assert.deepStrictEqual(out.map((x) => x.start), [1, 1.2, 1.4, 1.6, 1.9]);
});

test('palabras que Whisper se saltó quedan repartidas entre sus vecinas', () => {
  const rec = [w('que', 0, 0.3), w('sepas', 0.3, 0.8), w('quiero', 2.0, 2.6)];
  const out = alinearLetra('que sepas lo mucho que te quiero', rec);
  assert.strictEqual(out.length, 7);
  const lo = out[2];
  assert.ok(lo.start >= 0.8 && lo.start < 2.0, `lo empieza en ${lo.start}`);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].start >= out[i - 1].start);
  assert.strictEqual(out[6].start, 2.0);
});

test('palabras inventadas por Whisper (ruido, coros) se ignoran', () => {
  const rec = [w('eh', 0, 0.2), w('gitana', 0.5, 1.2), w('oh', 1.3, 1.4), w('gitana', 1.5, 2.2)];
  const out = alinearLetra('Gitana, gitana', rec);
  assert.deepStrictEqual(out.map((x) => [x.word, x.start]), [['Gitana,', 0.5], ['gitana', 1.5]]);
});

test('sin transcripción: una sílaba por nota, en orden', () => {
  const notes = [0, 1, 2, 3, 4].map((i) => ({ start: i, end: i + 0.8 }));
  const out = letraSobreNotas('Gitana mía', notes);
  // "mía" = mí-a (hiato): dos notas
  assert.deepStrictEqual(out, [w('Gitana', 0, 2.8), w('mía', 3, 4.8)]);
});

test('revisión de entradas sin cambiar la letra ni saltar a otra palabra', async () => {
  const { revisarEntradas } = await import('../renderer/js/letra.js');
  const words = [{start:0.08,end:1.86},{start:60.14,end:61.54},{start:61.54,end:61.9}];
  const notes = [{start:61.35,end:61.49},{start:2.26,end:2.37}];
  const r = revisarEntradas(words,notes);
  assert.deepEqual(r.map(x=>x.sugerencia),[null,61.35]);
  assert.equal(words[1].start,60.14);
  assert.equal(revisarEntradas([],notes).length,0);
  assert.equal(revisarEntradas(words,[]).length,3);
});

test('la letra conserva líneas repetidas y distingue coincidencias de tiempos estimados', () => {
  const informe=[];
  const out=alinearLetra('Uno dos\nOtra frase\nUno dos',
    ['uno','dos','gris','verde','uno','dos'].map((word,i)=>w(word,i,i+0.5)),6,informe);
  assert.deepStrictEqual(out.map(x=>!!x.lineStart),[false,false,true,false,true,false]);
  assert.deepStrictEqual(informe.map(x=>x.anchors),[2,0,2]);
  assert.equal(out[4].start,4);
  assert.equal(leerLrc('[00:01]Una\n[00:02]Dos',4)[1].lineStart,true);
});
