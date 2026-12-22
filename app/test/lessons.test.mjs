import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,pattern,recommended,scorePattern} from '../renderer/js/lessons.js';
const sing=(seq, fn)=>Array.from({length:Math.ceil(seq.at(-1).end*44)},(_,i)=>{
  const t=i/44;
  const n=seq.find(x=>t<x.end);
  return {t,midi:fn?fn(n,t):n.pitch};
});
test('las doce lecciones tienen ejemplos distintos de su prueba y se pueden transportar',()=>{
  assert.equal(lessons.length,12);
  for (const l of lessons) {
    assert.notDeepEqual(l.demo,l.transfer);
    for(const steps of [l.demo,l.transfer])for(const base of [48,60,72]){
      const seq=pattern(steps,base);
      assert.equal(scorePattern(seq,sing(seq),75).puntos,100);
      assert.equal(scorePattern(seq,sing(seq,()=>null),75).estado,'voz insuficiente');
    }
  }
});
test('una pausa cantada pierde el punto y las desconexiones invalidan la prueba',()=>{
  const seq=pattern([0,null,0,0],69);
  assert.equal(scorePattern(seq,sing(seq,()=>69),75).puntos,75);
  assert.equal(scorePattern(seq,sing(seq).slice(0,20),75).estado,'captura incompleta');
  const two=pattern([0,2],69);
  assert.equal(scorePattern(two,sing(two,()=>69),75).puntos,50);
});
test('la ruta distingue la práctica y la variante, respeta la exigencia y permite completar',()=>{
  const h=lessons.map(l=>({lesson:l.id,transfer:true,points:80,level:'normal'}));
  assert.equal(recommended(h,'normal'),-1);
  assert.equal(recommended(h,'strict'),0);
  h[2].transfer=false;
  assert.equal(recommended(h,'normal'),2);
  h[1].points=79;
  assert.equal(recommended(h,'normal'),1);
});

test('el perfil sugiere, conserva objetivos explícitos y las tres piezas son cantables sin importación', async()=>{
  const {suggestBase,pieces}=await import('../renderer/js/lessons.js');
  assert.equal(suggestBase(null,[0,2]),null);
  assert.equal(suggestBase({low:55,high:58},[0,7]),null);
  assert.equal(pieces.length,3);
  for (const p of pieces) {
    const seq=pattern(p.steps,suggestBase({low:52,high:72},p.steps));
    assert.ok(seq.every(n=>n.pitch===null||n.pitch>=52&&n.pitch<=72));
    assert.equal(scorePattern(seq,sing(seq),50).puntos,100);
  }
});
