import test from 'node:test';
import assert from 'node:assert/strict';
import { breathing, days, cards, technique, warmup, counting, needsWarmup, dayKey } from '../renderer/js/routine-plan.js';
import { cleanRoles, selectVoice, otherVoice, isolatedIntro } from '../renderer/js/roles.js';

test('una nota breve y aislada al inicio se puede excluir sin perder la entrada',()=>{
  const notes=[{start:2.26,end:2.37},{start:21.37,end:21.69}];
  const excluded=isolatedIntro(notes);
  assert.deepEqual(selectVoice(notes,{mode:'all',excluded}),notes.slice(1));
  assert.deepEqual(isolatedIntro([{start:1,end:2},notes[1]]),[]);
  assert.deepEqual(isolatedIntro([notes[0],{start:3,end:4}]),[]);
});

function duration(steps){
  assert.ok(steps.every(([t,name,text])=>t>0 && name && text));
  return steps.reduce((s,[n])=>s+n,0);
}
test('calentamiento, técnica y conteo incluyen sus pausas',()=>{
  assert.equal(duration(warmup),300);
  assert.equal(duration(technique),480);
  assert.equal(duration(counting),90);
  assert.match(counting[0][2],/bosque de Pinocho/);
  assert.match(warmup[1][1],/espalda/);
});
test('30 días válidos, 16 opciones libres y variación de tiempos',()=>{
  assert.equal(days.length,30);
  assert.equal(Object.keys(cards).length,16);
  assert.deepEqual([1,2,3,4,5].map(d=>breathing(d).find(s=>s[1].startsWith('Respiración suave ·'))[0]),[30,35,40,40,45]);
  for(let d=1;d<=30;d++) assert.equal(duration(breathing(d)),300);
  for(const id of Object.keys(cards)) assert.equal(duration(breathing(1,id)),60);
  assert.notDeepEqual(breathing(1),breathing(2));
  assert.throws(()=>breathing(31));
});
test('el recordatorio respeta la sesión, el día local y los ajustes',()=>{
  const now=new Date(2026,11,21,12).getTime();
  const s={warmReminder:true};
  assert.equal(needsWarmup(s,0,now),true);
  assert.equal(needsWarmup(s,now-60000,now),false);
  assert.equal(needsWarmup(s,now-2700000,now),true);
  s.warmSkip=dayKey(new Date(now));
  assert.equal(needsWarmup(s,0,now),false);
  assert.equal(needsWarmup(s,now,now+86400000),true);
  assert.equal(needsWarmup({warmReminder:false},0,now),false);
});
test('instrumentales se excluyen en ambas voces y se recuperan intactos',()=>{
  const notes=[{start:29,end:31},{start:31,end:33},{start:33,end:36}];
  for(const mode of ['all','lead','chorus']){
    const roles=cleanRoles({mode,spans:[{a:31,b:35}],excluded:[{a:30,b:32},{a:32,b:34}]},50);
    assert.equal(otherVoice(roles,32),true);
    assert.ok(selectVoice(notes,roles).every(n=>n.end<=30||n.start>=34));
  }
  assert.deepEqual(selectVoice(notes,cleanRoles({},50)),notes);
  assert.equal(notes[0].end,31);
});
test('rutina de aire con pasos diferenciados, intervalos y descanso',()=>{
  for(const seconds of [10,12,15,20,30]) for(const rounds of [1,2,3]){
    const steps=breathing(1,'B',{seconds,rounds});
    assert.equal(steps.filter(s=>s[1]==='Suelta el aire').length,rounds);
    assert.equal(steps[2][1],'Toma aire');
    assert.equal(steps[3][0],seconds);
    assert.equal(steps.at(-1)[1],'Descansa');
    assert.equal(duration(steps),10+rounds*(5+seconds+Math.max(5,20-seconds)));
  }
  assert.ok(!breathing(1,'A').some(s=>s[1]==='Toma aire'));
  assert.throws(()=>breathing(1,'B',{rounds:0}));
  assert.throws(()=>breathing(1,'B',{seconds:90}));
  assert.throws(()=>breathing(1,'X'));
});
