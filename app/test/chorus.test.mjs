import test from 'node:test';
import assert from 'node:assert/strict';
import {layered,chorusHints} from '../renderer/js/chorus.js';
import {cleanRoles,otherVoice,selectVoice} from '../renderer/js/roles.js';
import {ScoreSession} from '../renderer/js/scoring.js';
import {recomendarFrase,detectarFrases} from '../renderer/js/frases.js';

const signal=(...freqs)=>Float32Array.from({length:80000},(_,i)=>freqs.reduce((v,f)=>{
  const a=i*f*2*Math.PI/8000;
  return v+0.2*Math.sin(a)+0.1*Math.sin(2*a)+0.06*Math.sin(3*a)+0.04*Math.sin(4*a);
},0));

test('silencio, una voz armónica y octava no bastan para proponer coro',()=>{
  assert.equal(layered(signal()),false);
  assert.equal(layered(signal(220)),false);
  assert.equal(layered(signal(220,440)),false);
  assert.equal(layered(signal(220,277)),true);
});

test('un acorde sostenido no es un coro, tres respuestas con movimiento sí pueden serlo',()=>{
  assert.deepEqual(chorusHints(signal(220,277)),[]);
  const x=new Float32Array(8000*16);
  const phrase=signal(220,277).slice(0,32000);
  for(let i=0;i<4;i++) phrase.set(signal(200+30*i,251+38*i).slice(0,8000),i*8000);
  x.set(phrase,0);
  x.set(phrase,40000);
  assert.equal(chorusHints(x).length,0);
  x.set(phrase,80000);
  assert.equal(chorusHints(x).length,3);
});

test('el modo a dúo conserva las notas y cantar solo excluye la respuesta del puntaje',()=>{
  const notes=[0,1,2,3].map(start=>({pitch:60,start,end:start+1}));
  const r=cleanRoles({mode:'lead',spans:[null,{a:-1,b:1},{a:1,b:2.2},{a:2,b:3}]},4);
  assert.deepEqual(r.spans,[{a:1,b:3}]);
  assert.equal(otherVoice(r,1),true);
  assert.equal(otherVoice(r,3),false);
  const s=new ScoreSession(selectVoice(notes,r));
  for(let i=0;i<200;i++) s.frame(i/50,i>=50&&i<150?null:60);
  assert.equal(s.result().count,2);
  assert.equal(s.result().score,100);
  assert.deepEqual(selectVoice(notes,{...r,mode:'chorus'}),notes.slice(1,3));
  assert.equal(selectVoice(notes,{...r,mode:'all'}),notes);
  assert.equal(notes.length,4);
});

test('repaso selecciona tres desviaciones con señal y conserva el sentido de cada una',()=>{
  const notes=[0,1,2,3,4].map(start=>({pitch:60,start,end:start+1}));
  const s=new ScoreSession(notes);
  for(let i=0;i<250;i++) s.frame(i/50,[58,62,58,62,null][Math.floor(i/50)]);
  const f=recomendarFrase(detectarFrases(notes),s);
  assert.deepEqual(f.difficult.map(n=>n.direction),['grave','agudo','grave']);
});

test('una nota larga se recorta en los dos límites sin cambiar el original',()=>{
  const note={start:0,end:4,pitch:60};
  const r={mode:'lead',spans:[{a:1,b:3}]};
  assert.deepEqual(selectVoice([note],r),[{...note,end:1},{...note,start:3}]);
  assert.deepEqual(selectVoice([note],{...r,mode:'chorus'}),[{...note,start:1,end:3}]);
  assert.equal(note.end,4);
});

test('la mezcla de descanso abre la voz únicamente en la respuesta y la cierra al volver',async()=>{
  const {Player}=await import('../renderer/js/player.js');
  const volumes=[];
  const r={mode:'lead',spans:[{a:1,b:3}]};
  const fake={playing:true,hasVoice:true,hasAudio:true,voice:{paused:true},ctx:{currentTime:0},
    voiceGain:{gain:{setTargetAtTime:v=>volumes.push(v)}},
    restVoice:t=>otherVoice(r,t)?0.9:0,audio:{},beats:[],notes:[],_bIdx:0,_idx:0};
  for(const t of [0,0.5,1,1.25,2.9,3,4]){
    fake.time=fake.audio.currentTime=t;
    Player.prototype._tick.call(fake);
  }
  assert.deepEqual(volumes,[0,0.9,0]);
});

test('dos alturas simultáneas requieren series independientes y estables',async()=>{
  const {simultaneous}=await import('../renderer/js/chorus.js');
  const x=signal(220,277);
  assert.deepEqual(simultaneous(x,0,0.8).pitches,[57,61]);
  assert.equal(simultaneous(x,0,0.12),null);
  assert.equal(simultaneous(signal(220),0,1),null);
  assert.equal(simultaneous(signal(220,440),0,1),null);
  assert.equal(simultaneous(signal(),0,1),null);
});

test('una frase sin confirmar no oculta el aviso de posible instrumental',async()=>{
  const {lyricGaps}=await import('../renderer/js/roles.js');
  const words=[{start:4,end:6,pending:true},{start:11,end:12}];
  assert.deepEqual(lyricGaps(words,[{start:3,end:3.5}],14),[{a:0,b:10.25}]);
});
