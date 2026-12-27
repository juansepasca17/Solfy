import test from 'node:test';
import assert from 'node:assert/strict';
import {NoteEditor} from '../renderer/js/editor.js';
import {PianoRoll} from '../renderer/js/pianoroll.js';

test('el extremo de una nota larga sigue siendo editable al terminar la segunda voz',()=>{
  const roll=Object.assign(Object.create(PianoRoll.prototype),{W:400,H:400,pps:100});
  roll.setNotes([{start:0,end:3,pitch:60},{start:1,end:1.5,pitch:69,voice:2}],0);
  assert.equal(roll.hitTest(200,roll.y(60),2.98),0);
  assert.equal(roll.hitTest(200,roll.y(69),1.25),1);
});
import {parseNotes, serializeNotes} from '../renderer/js/notation.js';

test('agregar, recortar, ampliar hasta el límite y deshacer el arrastre completo',()=>{
  let notes=[{pitch:64,start:0,end:1},{pitch:65,start:2,end:3}], lyrics=['hoy','sol'];
  const ed=Object.create(NoteEditor.prototype);
  ed.h={roll:{selected:0,pps:100},player:{duration:4,time:1.4},getNotes:()=>notes,getLyrics:()=>lyrics,
    setNotes:(n,l)=>{notes=n; lyrics=l;},onDirty(){}};
  ed.reset();
  ed.active=true;
  ed.addAtCursor();
  assert.equal(notes.length,3);
  ed.resize(1,'start',0);
  assert.equal(notes[1].start,1);
  ed._drag={edge:'end',idx:1,x0:0,initial:notes[1],saved:false};
  ed._move({clientX:10});
  ed._move({clientX:500});
  assert.equal(notes[1].end,2);
  ed.key({ctrlKey:true,key:'z'});
  assert.equal(notes[1].end,1.75);
  ed.resize(1,'end',0);
  assert.equal(notes[1].end,1.05);
  ed.key({key:'Delete'});
  assert.deepEqual(lyrics,['hoy','sol']);
  ed.h.player.time=0.5;
  ed.addAtCursor();
  assert.equal(notes[0].end,notes[1].start);
  assert.equal(notes[1].end,1);
});

test('las voces simultáneas conservan su nota, tiempo y letra al editar y deshacer',()=>{
  let notes=[{pitch:64,start:1,end:2},{pitch:65,start:2,end:3}], lyrics=['hoy','sol'];
  const ed=Object.create(NoteEditor.prototype);
  ed.h={roll:{selected:0},player:{duration:4},getNotes:()=>notes,getLyrics:()=>lyrics,
    setNotes:(n,l)=>{notes=n; lyrics=l;},onDirty(){}};
  ed.reset();
  ed.active=true;
  assert.equal(ed.assignVoice(0,2,60),true);
  assert.equal(ed.assignVoice(0,2),false);
  assert.deepEqual(notes.map(n=>n.pitch),[64,60,65]);
  assert.equal(ed.h.roll.selected,1);
  ed.resize(1,'start',0.7);
  assert.deepEqual(notes.map(n=>n.start),[0.7,1,2]);
  assert.equal(ed.h.roll.selected,0);
  assert.deepEqual(lyrics,['','hoy','sol']);
  assert.equal(parseNotes(serializeNotes(notes))[0].voice,2);
  assert.equal(serializeNotes(notes)[1].voice,undefined);
  ed.key({ctrlKey:true,key:'z'});
  assert.deepEqual(notes.map(n=>n.start),[1,1,2]);
  ed.key({ctrlKey:true,key:'z'});
  assert.deepEqual(notes.map(n=>n.pitch),[64,65]);
  assert.deepEqual(lyrics,['hoy','sol']);
});
