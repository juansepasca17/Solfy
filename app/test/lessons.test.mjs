import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons,pattern,recommended,scorePattern,impostorRound,chorusExercise,soneroExercise,scoreResponse} from '../renderer/js/lessons.js';
import {PULSE_METRIC} from '../renderer/js/pulse.js';
const sing=(seq, fn)=>Array.from({length:Math.ceil(seq.at(-1).end*44)},(_,i)=>{
  const t=i/44;
  const n=seq.find(x=>t<x.end);
  return {t,midi:fn?fn(n,t):n.pitch};
});
test('las diez unidades tienen ejemplos vocales con variantes transportables',()=>{
  assert.equal(new Set(lessons.map(l => l.unit)).size,10);
  assert.equal(lessons.length,18);
  for (const l of lessons) {
    assert.notDeepEqual(l.demo,l.transfer);
    for(const steps of [l.demo,l.transfer])for(const base of [48,60,72]){
      const seq=pattern(steps,base);
      assert.equal(scorePattern(seq,sing(seq),75).puntos,100);
      assert.equal(scorePattern(seq,sing(seq,()=>null),75).estado,'voz insuficiente');
    }
  }
});

test('El impostor cambia exactamente una nota y conserva el ritmo al transportar', () => {
  const positions = new Set();
  for (let i = 0; i < 8; i++) {
    const low = impostorRound(i, 48);
    const high = impostorRound(i, 60);
    positions.add(low.changed);
    for (let j = 0; j < low.reference.length; j++) {
      const a = low.reference[j];
      const b = low.variant[j];
      assert.equal(a.start, b.start);
      assert.equal(a.end, b.end);
      assert.equal(a.pitch !== b.pitch, low.changed === j);
      assert.equal(high.variant[j].pitch, b.pitch + 12);
    }
  }
  assert.equal(positions.size, 3);
});

test('El coro perdido mide la voz objetivo frente a una segunda melodía', () => {
  const {notes, accompaniment} = chorusExercise(60);
  assert.ok(notes.every((note, i) => accompaniment[i].start === note.start && accompaniment[i].pitch !== note.pitch));
  assert.equal(scorePattern(notes, sing(notes), 75).puntos, 100);
  assert.equal(scorePattern(notes, sing(accompaniment), 75).puntos, 0);
});

test('Duelo de soneros acepta distintas alturas y exige conservar la pausa', () => {
  const {notes} = soneroExercise(60);
  const response = sing(notes, n => n.pitch === null ? null : 71);
  assert.equal(scoreResponse(notes, response).puntos, 100);
  assert.equal(scoreResponse(notes, sing(notes, () => 71)).puntos, 75);
  assert.equal(scoreResponse(notes, response.slice(0, 20)).estado, 'captura incompleta');
});
test('una pausa cantada pierde el punto y las desconexiones invalidan la prueba',()=>{
  const seq=pattern([0,null,0,0],69);
  assert.equal(scorePattern(seq,sing(seq,()=>69),75).puntos,75);
  assert.equal(scorePattern(seq,sing(seq).slice(0,20),75).estado,'captura incompleta');
  const two=pattern([0,2],69);
  assert.equal(scorePattern(two,sing(two,()=>69),75).puntos,50);
});
test('la ruta distingue la práctica y la variante, respeta la exigencia y permite completar',()=>{
  const h=lessons.map(l=>({lesson:l.id,transfer:true,points:80,level:'normal',
    ...(l.rhythm ? {metric:PULSE_METRIC} : {})}));
  assert.equal(recommended(h,'normal'),-1);
  assert.equal(recommended(h,'strict'),0);
  const firstRhythm = lessons.findIndex(l=>l.rhythm);
  delete h[firstRhythm].metric;
  assert.equal(recommended(h,'normal'),firstRhythm);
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
