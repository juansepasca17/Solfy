import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acousticReport } from '../renderer/js/acoustics.js';

const tone=(fn,rate=44)=>Array.from({length:rate*2},(_,i)=>({
  t:i/rate,midi:fn(i/rate),rms:i<rate?0.1:0.2,
}));
test('distingue una oscilación de 5,5 Hz de una nota plana, silencio y un salto',()=>{
  for (const rate of [43,47]) {
    const report=acousticReport(tone(t=>69+0.5*Math.sin(2*Math.PI*5.5*t),rate));
    assert.ok(Math.abs(report.oscillation.hz-5.5)<=0.1);
    assert.ok(Math.abs(report.oscillation.width-100)<6);
    assert.ok(Math.abs(report.rangeDb-6.02)<0.01);
  }
  assert.equal(acousticReport(tone(()=>69)).oscillation,null);
  assert.equal(acousticReport(tone(t=>t<1?69:71)).oscillation,null);
  assert.equal(acousticReport(tone(()=>null)),null);
  assert.equal(acousticReport(tone(t=>t>1&&t<1.3?null:69+0.5*Math.sin(35*t))).oscillation,null);
});
