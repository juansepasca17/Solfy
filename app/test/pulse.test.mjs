import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pulseExercise, scorePulse } from '../renderer/js/pulse.js';
import { lessons } from '../renderer/js/lessons.js';

function reads(notes, windows) {
  const frames = [];
  for (let i = -16; i <= Math.ceil(notes.at(-1).end * 50); i++) {
    const t = i/50;
    frames.push({ t, midi: windows.some(([start,end])=>t>=start && t<end) ? 53 : null });
  }
  return frames;
}

test('las variantes de pulso cambian las pausas y aceptan una vocal a cualquier altura', () => {
  for (const lesson of lessons.filter(l=>l.rhythm)) {
    assert.notDeepEqual(lesson.demo,lesson.transfer);
    for (const bpm of [64,80]) for (const steps of [lesson.demo,lesson.transfer]) {
      const {notes,accompaniment} = pulseExercise(steps,69,bpm);
      assert.equal(accompaniment.length,notes.length);
      const voice=notes.filter(n=>n.pitch!==null).map(n=>[n.start+0.05,n.start+0.28]);
      const result = scorePulse(notes,reads(notes,voice),'normal');
      assert.equal(result.puntos,100);
    }
  }
});

test('distingue entrada temprana, entrada tardía y voz durante la pausa', () => {
  const {notes} = pulseExercise([0,0,null,0],69,80);
  const samples = reads(notes,[[-0.24,0.12],[0.91,1.18],[1.7,2],[2.25,2.5]]);
  const result = scorePulse(notes,samples,'normal');
  assert.equal(result.puntos,25);
  assert.equal(result.feedback[0].ms,-240);
  assert.ok(result.feedback[1].ms>=160);
  assert.deepEqual(result.feedback[2],{rest:true,ok:false});
  assert.equal(scorePulse(notes,samples,'relaxed').puntos,50);
});

test('una nota sostenida no gana varios ataques y una captura rota no se puntúa', () => {
  const {notes} = pulseExercise([0,0,0,0],69,80);
  const samples=reads(notes,[[0,3]]);
  assert.equal(scorePulse(notes,samples,'normal').puntos,25);
  assert.equal(scorePulse(notes,reads(notes,[]),'normal').estado,'voz insuficiente');
  assert.equal(scorePulse(notes,samples.filter(f=>f.t<1 || f.t>1.6),'normal').estado,'captura incompleta');
});
