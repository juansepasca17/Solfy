import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparePitch} from '../renderer/js/compare-take.js';

test('comparar en relativo conserva el dibujo pero retira la transposición global',()=>{
  const points=Array.from({length:30},(_,i)=>({ref:60+i%3,voice:72+i%3}));
  points.push({ref:null,voice:65});
  assert.equal(comparePitch(points,false).error,1200);
  assert.deepEqual(comparePitch(points,true),{offset:12,error:0,count:30});
  assert.equal(comparePitch(points.slice(0,3),true).error,null);
});

test('DTW mejora un contorno desplazado y respeta el límite temporal y los originales',async()=>{
  const {alignContour}=await import('../renderer/js/compare-take.js');
  const points=Array.from({length:100},(_,i)=>({t:i/40,voice:60+Math.max(0,i-7)/4,ref:60+i/4}));
  const original=JSON.stringify(points);
  const aligned=alignContour(points);
  assert.ok(aligned.every(p=>Math.abs(p.shift)<=0.35));
  assert.ok(comparePitch(aligned,false).error<comparePitch(points,false).error);
  assert.equal(JSON.stringify(points),original);
  assert.deepEqual(alignContour([]),[]);
  assert.equal(comparePitch(alignContour(points.map(p=>({...p,voice:null}))),false).error,null);
});
