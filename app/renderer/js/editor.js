import { noteVoice } from './notation.js';

// Editor básico de notas: seleccionar, borrar, ±semitono, unir con la siguiente, letra por nota, deshacer.

export class NoteEditor {
  /**
   * host: {roll, player, getNotes, setNotes(notes, lyrics), getLyrics, setLyrics, onDirty, lyricInput}
   */
  constructor(host) {
    this.h = host;
    this.active = false;
    this.undo = [];
    this.dirty = false;
    this._drag = null;
    const cv = host.roll.canvas;
    // pointer events: sirven igual para mouse y para el dedo (celular)
    cv.addEventListener('pointerdown', (e) => this._down(e));
    cv.addEventListener('pointermove', (e) => {
      if (!this.active || e.pointerType !== 'mouse' || this._drag) return;
      const {x,y}=this._pos(e);
      const {roll,player}=this.h;
      const n=this.h.getNotes()[roll.hitTest(x,y,player.time)];
      const edge=n && Math.min(x-roll.x(n.start,player.time),roll.x(n.end,player.time)-x)<8;
      cv.style.cursor=edge?'ew-resize':n?'pointer':'grab';
    });
    window.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', () => (this._drag = null));
    window.addEventListener('pointercancel', () => (this._drag = null));
    cv.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    cv.addEventListener('dblclick', (e) => this._dbl(e));
    host.lyricInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this._commitLyric();
      if (e.key === 'Escape') this._closeLyric();
      e.stopPropagation();
    });
    host.lyricInput.addEventListener('blur', () => this._commitLyric());
  }

  enable(on) {
    this.active = on;
    if (!on) {
      this.h.roll.canvas.style.cursor='';
      this._drag=null;
      this.h.roll.selected = -1;
      this._closeLyric();
    }
  }

  reset() {
    this.editedText=false;
    this.undo = [];
    this.dirty = false;
    this.h.roll.selected = -1;
  }

  _snapshot() {
    this.undo.push({ editedText:this.editedText, notes: this.h.getNotes().map((n) => ({ ...n })), lyrics: [...this.h.getLyrics()] });
    if (this.undo.length > 100) this.undo.shift();
  }

  _changed() {
    this.dirty = true;
    this.h.onDirty(true);
  }

  _pos(e) {
    const r = this.h.roll.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _down(e) {
    if (!this.active || e.button !== 0) return;
    const { x, y } = this._pos(e);
    const idx = this.h.roll.hitTest(x, y, this.h.player.time);
    this.h.roll.selected = idx;
    this.h.onSelect?.();
    if (idx >= 0) this.h.player.preview(this.h.getNotes()[idx].pitch + this.h.player.transpose);
    if(idx>=0){
      const roll=this.h.roll, n=this.h.getNotes()[idx];
      const left=x-roll.x(n.start,this.h.player.time), right=roll.x(n.end,this.h.player.time)-x;
      if(Math.min(left,right)<(e.pointerType==='touch'?15:8)){
        this._drag={edge:left<right?'start':'end',idx,x0:e.clientX,initial:n,saved:false};
        return;
      }
    }
    this._drag = { x0: e.clientX, t0: this.h.player.time, moved: false };
  }

  _move(e) {
    if (!this.active || !this._drag) return;
    const dx = e.clientX - this._drag.x0;
    const d=this._drag;
    if(d.edge){
      if(!d.saved && Math.abs(dx)<3) return;
      const value=d.initial[d.edge]+dx/this.h.roll.pps;
      this.resize(d.idx,d.edge,value,!d.saved);
      d.idx=this.h.roll.selected;
      d.saved=true;
      return;
    }
    if (Math.abs(dx) > 3) this._drag.moved = true;
    if (this._drag.moved) this.h.player.seek(this._drag.t0 - dx / this.h.roll.pps);
  }

  resize(idx,edge,value,snapshot=true) {
    const ns=this.h.getNotes();
    const n=ns[idx];
    if(!n || !Number.isFinite(value)) return;
    const voice=noteVoice(n);
    const previous=ns.findLast((item,i)=>i<idx && noteVoice(item)===voice);
    const following=ns.find((item,i)=>i>idx && noteVoice(item)===voice);
    const lo=edge==='start' ? previous?.end??0 : n.start+0.05;
    const hi=edge==='start' ? n.end-0.05 : following?.start??this.h.player.duration;
    if(hi<lo) return;
    if(snapshot) this._snapshot();
    const next=ns.slice();
    const updated={...n,[edge]:Math.max(lo,Math.min(hi,value))};
    next[idx]=updated;
    let lyrics=this.h.getLyrics();
    if(updated.start<(ns[idx-1]?.start??0) || updated.start>(ns[idx+1]?.start??Infinity)){
      const sorted=next.map((note,i)=>({note,text:lyrics[i]})).sort((a,b)=>a.note.start-b.note.start);
      this.h.roll.selected=sorted.findIndex(item=>item.note===updated);
      lyrics=sorted.map(item=>item.text);
      this.h.setNotes(sorted.map(item=>item.note),lyrics);
    } else {
      this.h.roll.selected=idx;
      this.h.setNotes(next,lyrics);
    }
    this._changed();
  }

  choosePitch(idx,pitch){
    const ns=this.h.getNotes();
    if(!this.active || !ns[idx] || !Number.isInteger(pitch) || pitch<0 || pitch>127 || ns[idx].pitch===pitch) return;
    this._snapshot();
    this.h.setNotes(ns.map((n,i)=>i===idx?{...n,pitch}:n),this.h.getLyrics());
    this._changed();
  }

  assignVoice(idx,voice,pitch) {
    const ns=this.h.getNotes(), n=ns[idx];
    if(!this.active || !n || ![1,2,3,4].includes(voice) || noteVoice(n)===voice) return false;
    if(ns.some(other=>noteVoice(other)===voice && other.start<n.end && other.end>n.start)) return false;
    this._snapshot();
    const next=ns.slice(), lyrics=this.h.getLyrics().slice();
    if(pitch===undefined) next[idx]={...n,voice};
    else {
      next.splice(idx+1,0,{...n,voice,pitch});
      lyrics.splice(idx+1,0,'');
      this.h.roll.selected=idx+1;
    }
    this.h.setNotes(next,lyrics);
    this._changed();
    return true;
  }

  addAtCursor(){
    if(!this.active) return false;
    const ns=this.h.getNotes().slice(), lyrics=this.h.getLyrics().slice();
    const t=this.h.player.time;
    let i=ns.findIndex(n=>n.start>t);
    if(i<0) i=ns.length;
    const voice=noteVoice(ns[this.h.roll.selected]);
    const p=ns.findLastIndex((n,index)=>index<i && noteVoice(n)===voice);
    const prev=ns[p], following=ns.find((n,index)=>index>=i && noteVoice(n)===voice);
    const split=prev && prev.end>t;
    const end=split ? prev.end : Math.min(t+0.35,following?.start??this.h.player.duration);
    if(!Number.isFinite(end) || end-t<0.05 || (split && t-prev.start<0.05)) return false;
    this._snapshot();
    if(split) ns[p]={...prev,end:t};
    ns.splice(i,0,{start:t,end,pitch:prev?.pitch??following?.pitch??60,voice});
    lyrics.splice(i,0,'');
    this.h.setNotes(ns,lyrics);
    this.h.roll.selected=i;
    this._changed();
    return true;
  }

  _wheel(e) {
    if (!this.active) return;
    e.preventDefault();
    const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / this.h.roll.pps;
    this.h.player.seek(this.h.player.time + d);
  }

  _dbl(e) {
    if (!this.active) return;
    const { x, y } = this._pos(e);
    const idx = this.h.roll.hitTest(x, y, this.h.player.time);
    if (idx < 0) return;
    this.h.roll.selected = idx;
    this.h.onSelect?.();
    const inp = this.h.lyricInput;
    inp.value = this.h.getLyrics()[idx] || '';
    inp.style.left = `${Math.max(8, x - 40)}px`;
    inp.style.top = `${Math.max(8, y - 60)}px`;
    inp.hidden = false;
    inp.dataset.idx = String(idx);
    inp.focus();
    inp.select();
  }

  _commitLyric() {
    const inp = this.h.lyricInput;
    if (inp.hidden) return;
    const idx = Number(inp.dataset.idx);
    this.changeText(idx, inp.value);
    this._closeLyric();
  }

  changeText(idx, value) {
    if (!this.active || !Number.isInteger(idx) || idx<0 || idx>=this.h.getNotes().length) return;
    const lyrics = this.h.getLyrics();
    const text = value.trim();
    if ((lyrics[idx] || '') !== text) {
      this._snapshot();
      this.editedText=true;
      const next = [...lyrics];
      next[idx] = text;
      this.h.setLyrics(next);
      this._changed();
    }
  }

  _closeLyric() {
    this.h.lyricInput.hidden = true;
  }

  /** Devuelve true si consumió la tecla. */
  key(e) {
    if (!this.active) return false;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      const prev = this.undo.pop();
      if (prev) {
        this.editedText=prev.editedText;
        this.h.setNotes(prev.notes, prev.lyrics);
        this.h.roll.selected = Math.min(this.h.roll.selected, prev.notes.length - 1);
        this._changed();
      }
      return true;
    }
    const idx = this.h.roll.selected;
    const notes = this.h.getNotes();
    if (idx < 0 || idx >= notes.length) return false;
    const lyrics = this.h.getLyrics();

    if (e.key === 'Delete' || e.key === 'Backspace') {
      this._snapshot();
      this.h.setNotes(notes.filter((_, i) => i !== idx), lyrics.filter((_, i) => i !== idx));
      this.h.roll.selected = Math.min(idx, notes.length - 2);
      this._changed();
      return true;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      this._snapshot();
      const d = e.key === 'ArrowUp' ? 1 : -1;
      const next = notes.map((n, i) => (i === idx ? { ...n, pitch: Math.max(24, Math.min(96, n.pitch + d)) } : n));
      this.h.setNotes(next, lyrics);
      this.h.player.preview(next[idx].pitch + this.h.player.transpose);
      this._changed();
      return true;
    }
    if (e.key.toLowerCase() === 'm') {
      const next=notes.findIndex((n,i)=>i>idx && noteVoice(n)===noteVoice(notes[idx]));
      if(next<0) return false;
      this._snapshot();
      const merged = { ...notes[idx], end: Math.max(notes[idx].end, notes[next].end) };
      const text = lyrics[idx] || lyrics[next] || '';
      const nextNotes = notes.filter((_, i) => i !== next).map((n, i) => (i === idx ? merged : n));
      const nextLyrics = lyrics.filter((_, i) => i !== next).map((l, i) => (i === idx ? text : l));
      this.h.setNotes(nextNotes, nextLyrics);
      this._changed();
      return true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const j = idx + (e.key === 'ArrowRight' ? 1 : -1);
      if (j >= 0 && j < notes.length) {
        this.h.roll.selected = j;
        this.h.onSelect?.();
        this.h.player.seek(notes[j].start);
      }
      return true;
    }
    return false;
  }
}
