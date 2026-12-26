import test from 'node:test';
import assert from 'node:assert/strict';
import {NoteEditor} from '../renderer/js/editor.js';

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
