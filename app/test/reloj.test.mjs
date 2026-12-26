import test from 'node:test';
import assert from 'node:assert/strict';
import { alinearLetra, revisarEntradas } from '../renderer/js/letra.js';
import { letraPorNota, corregirLetra } from '../renderer/js/silabas.js';

test('las palabras sin respaldo quedan para revisión sin invadir una entrada',()=>{
  const rec=[{word:'sur',start:142,end:143.54},{word:'norte',start:143.76,end:144.2}];
  const words=alinearLetra('sur\nuno dos tres cuatro cinco seis siete ocho nueve\nnorte',rec,145);
  assert.equal(words.length,11);
  assert.equal(words.filter(w=>w.pending).length,9);
  for(const start of [143.76,143.801]) for(const mode of [true,false]){
    const notes=[{start,end:144.2}];
    assert.deepEqual(letraPorNota(notes,words,mode),['norte']);
    assert.equal(revisarEntradas(words,notes).filter(x=>words[x.i].pending).length,9);
    assert.deepEqual(corregirLetra(notes,words,mode,['luz']).slice(0,10),words.slice(0,10));
  }
});
test('tres palabras a un mismo tono siguen siendo editables sin perder las otras',()=>{
  const notes=[{start:0,end:2}];
  const words=['sol','y','mar'].map((word,i)=>({word,start:i/2,end:(i+1)/2}));
  assert.deepEqual(letraPorNota(notes,words,true),['sol']);
  assert.deepEqual(corregirLetra(notes,words,true,['luz']).map(w=>w.word),['luz','y','mar']);
});
test('un estribillo de más queda completo para revisión y no consume los ataques de la voz',()=>{
  const block='uno dos tres cuatro\ncinco seis siete ocho';
  const ref=block.replace('\n',' ').split(' ').map((word,i)=>({word,start:i+1,end:i+1.5}));
  const out=alinearLetra(block+'\n'+block,ref,12);
  assert.equal(out.length,16);
  assert.deepEqual(out.filter(w=>!w.pending).map(w=>w.start),ref.map(w=>w.start));
  const twice=ref.concat(ref.map(w=>({...w,start:w.start+10,end:w.end+10})));
  assert.equal(alinearLetra(block+'\n'+block,twice,21).filter(w=>w.pending).length,0);
});
