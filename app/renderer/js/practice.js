// Vista de práctica: une reproductor, piano roll, micrófono, puntaje y editor.

import { bindRoles, cleanRoles, selectVoice, otherVoice } from './roles.js';
import { beforeSinging } from './routines.js';
import { Player } from './player.js';
import { PianoRoll } from './pianoroll.js';
import { Mic } from './mic.js';
import { ScoreSession, tiempoLectura } from './scoring.js';
import { SongReport } from './song-report.js';
import { NoteEditor } from './editor.js';
import { parseNotes, serializeNotes, midiName, fmtTime, noteVoice } from './notation.js';
import { settings } from './settings.js';
import { onTheme } from './theme.js';
import { ScoreView } from './score-view.js';
import { letraPorNota, corregirLetra } from './silabas.js';
import { alinearLetra, letraSobreNotas, coincidencias, leerLrc, revisarEntradas, palabrasDe, revisarRepeticiones } from './letra.js';
import { detectarFrases, fraseEn, recomendarFrase } from './frases.js';
import { rangoDe, sumarLectura, tonoSugerido } from './rango.js';
import { sumarIntento, fallo, peores } from './calor.js';

const RANGO_KEY = 'solfy.rangoVocal';
const CALOR_KEY = (id) => 'solfy.calor.' + id;
function leer(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {
    return {};
  }
}

const $ = (s) => document.querySelector(s);
const TRAIL_SECONDS = 10;

export class Practice {
  constructor({ toast, onResult }) {
    this.toast = toast;
    this.onResult = onResult;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.player = new Player(this.ctx);
    this.roll = new PianoRoll($('#roll'));
    this.mic = new Mic(this.ctx);
    this.mic.onReading = (r) => this._reading(r);
    this.data = null;
    this.id = null;
    this.mode = 'listen';
    this.diff = 'normal';
    this.transpose = 0;
    this.session = null;
    this.visible = false;
    this.words = null;
    this.noteLyrics = [];
    this.voice = null;
    this.trail = [];
    this.loopA = null;
    this.rangoHist = leer(RANGO_KEY); // histograma de tu voz (para el tono sugerido)
    this.calor = {}; // mapa de notas falladas de la canción abierta
    this._raf = null;
    this._lastLive = 0;

    this.score = new ScoreView($('#score'), (t) => this.player.seek(t));
    this.view = settings.scoreView || 'roll'; // 'roll' | 'score' | 'both'
    this._notesVersion = 0;
    onTheme((t) => {
      this.roll.setTokens(t);
      this.tokens = t;
      this._scheduleScore();
    });
    this.editor = new NoteEditor({
      roll: this.roll,
      player: this.player,
      lyricInput: $('#lyric-input'),
      getNotes: () => this.notes,
      setNotes: (notes, lyrics) => this._setNotes(notes, lyrics),
      getLyrics: () => this.noteLyrics,
      setLyrics: (l) => {
        this.noteLyrics = l;
        this.roll.noteLyrics = l;
      },
      onDirty: () => this._updateEditBar(),
      onSelect: () => this._updateEditBar(),
    });

    this.player.addEventListener('ended', () => this._finishSession('ended'));
    this.player.addEventListener('play', () => this._syncPlayBtn());
    this.player.addEventListener('pause', () => this._syncPlayBtn());
    this.player.addEventListener('seek', () => (this.trail = []));
    this.player.addEventListener('loop', () => {
      this.trail = [];
      this._phrasePass();
    });
    this.player.addEventListener('countin', (e) => {
      // "4, 3, 2, 1" en el HUD durante la cuenta regresiva
      const { beats, seconds } = e.detail;
      for (let k = 0; k < beats; k++) setTimeout(() => (this._countLabel = String(beats - k)), k * seconds * 1000);
      setTimeout(() => (this._countLabel = null), beats * seconds * 1000);
    });
    this._bindUi();
    this.previewVolume=()=>settings.volVoice/100;
    bindRoles(this);
  }

  get notes() { return this.activeNotes ?? this.allNotes; }

  get allNotes() {
    return this.diff === 'learning' ? this.notesLearning : this.notesNormal;
  }

  set notes(v) {
    this.activeNotes=null;
    if (this.diff === 'learning') this.notesLearning = v;
    else this.notesNormal = v;
  }

  // ---------- carga ----------
  async open(id) {
    if (this.editor.dirty && !(await this._confirmDiscard())) return false;
    this.player.pause();
    this._finishSession('switch', true);
    this.cancelHints();
    this.pairSamples=null;
    const data = await window.solfy.library.load(id);
    this.id = id;
    this.previousLyrics = null;
    this.data = data;
    this.practiceVoice = 1;
    this.roles=cleanRoles(leer('solfy.roles.'+id),data.meta.duration);
    this.activeNotes=null;
    this.notesNormal = parseNotes(data.notes);
    this.notesLearning = parseNotes(data.notesLearning);
    this.words = data.lyrics;
    this.calor = leer(CALOR_KEY(this.id));
    this.player.detuneCents = data.meta.tuning_offset_cents || 0;
    this.roll.curve = data.pitchCurve;
    this.loopA = null;
    this.player.loop = null;
    this.roll.loop = null;
    this.phraseLoop = false;
    this.phraseIdx = 0;
    $('#phrase-loop').classList.remove('on');
    this.player.beats = (data.meta.beats || []).map(Number).filter(Number.isFinite);
    this.transpose = 0;
    this.editor.reset();
    this.editor.enable(false);
    $('#editor-bar').hidden=true;
    $('#btn-edit').classList.remove('on');
    $('#tr-out').value = '0';
    $('#hud-title').textContent = data.song.title;
    $('#lyrics-toggle-wrap').hidden = !this.words;
    const media = data.media || { instrumental: true, vocals: true };
    const url = (f) => window.solfy.mediaUrl(id, f);
    await this.player.load(media.instrumental ? url('instrumental.ogg') : null, data.meta.duration, media.vocals ? url('vocals.ogg') : null);
    this.hints=[];
    if(settings.suggestChorus) this.detectRoles();
    this._syncMixOptions(media);
    this._applyTrackShift(); // canción nueva: tono original
    this._applyNotes();
    this._applyMix();
    this.player.seek(0);
    this._updateEditBar();
    return true;
  }

  _visibleLyrics() {
    $('#subtitle-wrap').hidden=!this.words?.length;
    $('#show-subtitles').disabled=!settings.showLyrics;
    const words=this.editor.active ? this.words : this.words?.filter(w=>!otherVoice(this.roles,(w.start+w.end)/2));
    this.clockWords=(words||[]).filter(w=>!w.pending).sort((a,b)=>a.start-b.start);
    this.clockIndex=null;
    return letraPorNota(this.notes,words,settings.lyricsBy !== 'syllable');
  }

  _lyricClock(now) {
    const ws=this.clockWords||[];
    let lo=0, hi=ws.length;
    if(settings.showLyrics && settings.showSubtitles && !this.editor.active && this.view!=='score'){
      while(lo<hi){
        const m=(lo+hi)>>>1;
        if(ws[m].start<=now) lo=m+1;
        else hi=m;
      }
    }
    const i=lo && now<ws[lo-1].end ? lo-1 : -1;
    if(i===this.clockIndex) return;
    this.clockIndex=i;
    const el=$('#lyric-clock');
    el.hidden=i<0;
    if(i<0) return;
    const [left,mid,right]=el.children;
    left.textContent=ws[i].lineStart?'':ws[i-1]?.word||'';
    mid.textContent=ws[i].word;
    right.textContent=ws[i+1]?.lineStart?'':ws[i+1]?.word||'';
  }

  _practiceNotes() {
    const notes=this.allNotes.filter(n=>noteVoice(n)===this.practiceVoice);
    return selectVoice(notes,this.roles);
  }

  _applyNotes() {
    const voices=[...new Set(this.allNotes.map(noteVoice))].sort();
    if(!voices.includes(this.practiceVoice)) this.practiceVoice=voices[0]??1;
    const picker=$('#practice-voice');
    picker.replaceChildren(...voices.map(n=>new Option('Voz '+n,n,false,n===this.practiceVoice)));
    $('#practice-voice-wrap').hidden=!voices.some(n=>n>1);
    picker.disabled=this.editor.active;
    this.activeNotes=this.editor.active ? this.allNotes : this._practiceNotes();
    if(!this.activeNotes.length && this.allNotes.length){
      this.roles.mode='all';
      this.roles.excluded=[];
      this.activeNotes=this._practiceNotes();
      this.toast('No había notas en ese tramo para la voz elegida. Se muestran sus otros tramos.');
    }
    const filtered=this.roles.mode!=='all' || !!this.roles.excluded?.length || voices.some(n=>n>1);
    $('#btn-voice-solfy').hidden=!filtered;
    $('#role-open').textContent=({lead:'Voz principal',chorus:'Coro',all:'Voces'})[this.roles.mode];
    $('#btn-edit').textContent=this.editor.active?'Cerrar editor':'Editar notas';
    this.roll.curve=filtered?null:this.data.pitchCurve;
    this.noteLyrics = this._visibleLyrics(); // por palabra (predeterminado) o por sílaba
    this.roll.noteLyrics = this.noteLyrics;
    this.roll.setNotes(this.notes, this.transpose);
    this.player.setNotes(this.notes);
    this.player.setTranspose(this.transpose);
    this.phrases = detectarFrases(this.notes);
    this._notesVersion++;
    this._scheduleScore();
  }

  // ---------- frases ----------
  /** Va a la frase `i`; si el modo frase está activo, la deja en bucle. */
  _goPhrase(i) {
    const f = this.phrases && this.phrases[Math.max(0, Math.min(this.phrases.length - 1, i))];
    if (!f) return;
    this.phraseIdx = this.phrases.indexOf(f);
    const a = Math.max(0, f.start - 0.6); // un respiro antes de la frase
    if (this.phraseLoop) {
      this.player.loop = { a, b: f.end + 0.4 };
      this.roll.loop = this.player.loop;
      this._resetSession();
    }
    this.player.seek(a);
  }

  _setPhraseLoop(on) {
    this.phraseLoop = on;
    $('#phrase-loop').classList.toggle('on', on);
    if (on) {
      this._goPhrase(fraseEn(this.phrases, this.player.time));
      this.toast(this.mode === 'sing' ? '🔁 Repite la frase: al lograr 80 o más pasa sola a la siguiente.' : '🔁 Frase en bucle. Activa "Tu turno" para practicarla con puntaje.');
    } else {
      this.player.loop = null;
      this.roll.loop = null;
    }
  }

  /** Al terminar cada vuelta de la frase en "Tu turno": si salió bien, a la siguiente. */
  _phrasePass() {
    if (!this.phraseLoop || this.mode !== 'sing' || !this.session) return;
    const r = this.session.result();
    if (r.count < 2) return;
    const score = Math.round(r.score);
    if (score >= 80 && this.phraseIdx < this.phrases.length - 1) {
      this.toast(`¡Frase lograda (${score})! Vamos con la siguiente.`);
      this._goPhrase(this.phraseIdx + 1);
    } else if (score >= 80) {
      this.toast(`¡Frase lograda (${score})! Era la última: canción completa.`);
      this._setPhraseLoop(false);
    } else {
      this.toast(`${score}/100 en esta frase: otra vez.`);
    }
    this.session = null;
    this._startSession();
  }

  _setNotes(notes, lyrics) {
    this.notes = notes;
    this.noteLyrics = lyrics;
    this.roll.noteLyrics = lyrics;
    this.roll.setNotes(notes, this.transpose);
    this.player.setNotes(notes);
    this.phrases = detectarFrases(notes);
    this._resetSession();
    this._notesVersion++;
    this._scheduleScore();
  }

  // ---------- partitura ----------
  setView(view) {
    this.view = ['roll', 'score', 'both'].includes(view) ? view : 'roll';
    settings.scoreView = this.view;
    $('#stage').dataset.view = this.view;
    document.querySelectorAll('[data-view-mode]').forEach((b) => b.classList.toggle('active', b.dataset.viewMode === this.view));
    $('#score-tools').hidden = this.view === 'roll';
    this.roll.resize();
    this._scheduleScore(0);
  }

  /** Vuelve a dibujar la partitura (con una pequeña espera para agrupar cambios seguidos). */
  _scheduleScore(delay = 350) {
    clearTimeout(this._scoreTimer);
    if (!this.data || this.view === 'roll') return;
    this._scoreTimer = setTimeout(() => this._renderScore(), delay);
  }

  async _renderScore() {
    if (!this.data || this.view === 'roll' || !this.tokens) return;
    const info = $('#score-info');
    try {
      info.textContent = 'Dibujando partitura…';
      const cs = getComputedStyle(document.documentElement);
      await this.score.render({
        notes: this.notes,
        transpose: this.transpose,
        beats: this.data.meta.beats,
        tempo: this.data.meta.tempo_bpm,
        duration: this.data.meta.duration,
        title: this.data.song.title,
        lyrics: settings.showLyrics ? this.noteLyrics : null,
        solfege: settings.scoreSolfege,
        notation: settings.notation,
        colors: { text: cs.getPropertyValue('--text').trim(), cursor: cs.getPropertyValue('--accent').trim() },
        version: this._notesVersion,
      });
      this.score.setTime(this.player.time);
      info.textContent = `Tonalidad: ${this.score.keyName(settings.notation)} · clic en una nota para saltar ahí`;
    } catch (e) {
      info.textContent = 'No se pudo dibujar la partitura: ' + e.message;
    }
  }

  /** Refrescar cuando cambian ajustes que afectan la partitura (notación, letra, Do-Re-Mi). */
  refreshScore() {
    this._scheduleScore(0);
  }

  // ---------- visibilidad y dibujo ----------
  show(on) {
    this.visible = on;
    if (on && !this._raf) this._loop();
    if (!on) {
      this.cancelHints();
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = null;
      this.player.pause();
      this.mic.stop();
      if (this.mode === 'sing') this._setMode('listen');
    }
  }

  _loop() {
    this._raf = requestAnimationFrame(() => this._loop());
    const now = this.player.time;
    const cutoff = now - TRAIL_SECONDS;
    while (this.trail.length && this.trail[0].t < cutoff) this.trail.shift();
    this.roll.trail = this.trail;
    this.roll.voice = this.voice && performance.now() - this.voice.at < 200 ? this.voice : null;
    // nota pintada de verde si se acertó según el nivel de exigencia (1 = acertada, 0 = no, null = sin datos)
    this.roll.noteStatus = this.session ? (i) => (this.session.noteRatio(i) == null ? null : this.session.isHit(i) ? 1 : 0) : null;
    this._lyricClock(now);
    if (this.view !== 'score') this.roll.draw(now);
    if (this.view !== 'roll') this.score.setTime(now);
    this._hud(now);
  }

  _hud(now) {
    const notes = this.notes || [];
    let lo = 0;
    let hi = notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].end <= now) lo = mid + 1;
      else hi = mid;
    }
    const n = notes[lo];
    const resting = otherVoice(this.roles,now);
    const target = n && n.start - now < 2.5 ? n.pitch + this.transpose : null;
    $('#hud-note').textContent = resting || target == null ? '–' : midiName(target);
    $('#hud-label').textContent = this._countLabel ? `Entra en ${this._countLabel}…` : resting ? 'Descanso' : this.mode === 'sing' ? 'Tu turno' : 'Escucha';

    const dur = this.player.duration || 0;
    $('#time').textContent = `${fmtTime(now)} / ${fmtTime(dur)}`;
    if (!this._seeking && dur) $('#seek').value = String(Math.round((now / dur) * 1000));

    if (this.session && performance.now() - this._lastLive > 500) {
      this._lastLive = performance.now();
      const r = this.session.result();
      $('#hud-live').textContent = r.count ? `${Math.round(r.score)}` : '';
    }
    if (!this.session) {
      const t = this._tuner;
      if (this.mode === 'sing' && !this.player.playing && t && performance.now() - t.at < 400) {
        const nearest = Math.round(t.midi);
        const cents = Math.round((t.midi - nearest) * 100);
        $('#hud-live').textContent = `🎤 ${midiName(nearest)} ${cents >= 0 ? '+' : '−'}${Math.abs(cents)}¢`;
      } else $('#hud-live').textContent = this.mode === 'sing' && !this.player.playing ? '🎤 Canta una nota…' : '';
    }
  }

  // ---------- micrófono ----------
  _reading({ midi, ctxTime, rms, peak }) {
    const tuning = (this.player.detuneCents || 0) / 100;
    const rate = this.player.rate || 1;
    const songT = tiempoLectura(this.player.time, rate, this.ctx.currentTime, ctxTime, settings.latencyMs);
    let shown = midi == null ? null : midi - tuning;

    const res = this.session && this.player.playing ? this.session.frame(songT, midi) : null;
    if (this.player.playing) this.session?.diagnostics?.add(songT, ctxTime, midi, rms, peak, res);
    if (shown != null && settings.octaveFree && res) {
      // con octava libre, dibujar la voz en la octava de la nota objetivo
      const target = this.notes[res.idx].pitch + this.transpose;
      shown += 12 * Math.round((target - shown) / 12);
    }
    if (this.player.playing) this.trail.push({ t: songT, midi: shown });
    if (midi != null && this.mode === 'sing' && this.player.playing) sumarLectura(this.rangoHist, midi);
    // afinador libre (canción en pausa): nota más cercana y desvío en cents, sin la desafinación de la grabación
    if (midi != null) this._tuner = { midi, at: performance.now() };
    if (shown != null) this.voice = { midi: shown, at: performance.now(), inTune: !!(res && this.session && this.session.inTune(res.cents)) };
  }

  async _setMode(mode) {
    if (mode === this.mode) return;
    if (mode === 'sing') {
      try {
        await this.mic.start(settings.micId, settings.wasmPitch);
        if (!this.mic.active) return;
      } catch (e) {
        this.toast('No se pudo abrir el micrófono: ' + (e.message || e.name));
        return;
      }
      const android = window.solfy.platform && window.solfy.platform.name === 'android';
      this.toast(android
        ? '🎧 Usa audífonos, mejor con cable: los Bluetooth agregan retraso. Calibra la latencia en Ajustes.'
        : '🎧 Usa audífonos: así el micrófono no capta el piano ni la música.');
    } else {
      this._finishSession('mode');
      this.mic.stop();
      this.voice = null;
      this.trail = [];
    }
    this.mode = mode;
    document.querySelectorAll('[data-play]').forEach((b) => b.classList.toggle('active', b.dataset.play === mode));
    if (mode === 'sing' && this.player.playing) this._startSession();
  }

  async restartMic() {
    if (this.mode !== 'sing') return;
    this.mic.stop();
    try {
      await this.mic.start(settings.micId, settings.wasmPitch);
    } catch (e) {
      this.toast('No se pudo abrir el micrófono: ' + (e.message || e.name));
    }
  }

  // ---------- puntaje ----------
  _startSession() {
    if (this.session || this.mode !== 'sing') return;
    this.session = new ScoreSession(this.notes, {
      transpose: this.transpose,
      octaveFree: settings.octaveFree,
      tuningCents: this.player.detuneCents,
      level: settings.scoreLevel,
    });
    if (settings.songReport) {
      this.session.diagnostics = new SongReport(this.notes, {
        rate: this.player.rate || 1,
        tolerance: this.session.rule.full,
        automaticGain: this.mic.stream?.getAudioTracks()[0]?.getSettings?.().autoGainControl,
      });
    }
    this.sessionLoop = !!this.player.loop;
    this._startTake();
  }

  // ---------- tu toma (grabación en memoria, nunca se guarda en disco) ----------
  _startTake() {
    if (this._rec || !this.mic.stream || typeof MediaRecorder === 'undefined') return;
    try {
      const chunks = this._takeChunks = [];
      this.takePosition = {start:Math.max(0,this.player.time),rate:this.player.rate};
      this._rec = new MediaRecorder(this.mic.stream);
      this._rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      this._rec.start(1000);
    } catch {
      this._rec = null;
    }
  }

  /** Detiene la grabación y deja la toma lista en this.lastTake (URL en memoria). */
  _stopTake() {
    const rec = this._rec;
    const position = this.takePosition;
    const chunks = this._takeChunks;
    this._rec = null;
    if (!rec) return Promise.resolve(null);
    return new Promise((resolve) => {
      rec.onstop = () => {
        if (this.lastTake) URL.revokeObjectURL(this.lastTake);
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        this.lastTakePosition = position;
        this.lastTake = blob.size > 2000 ? URL.createObjectURL(blob) : null;
        this.lastTakeBlob = this.lastTake ? blob : null;
        resolve(this.lastTake);
      };
      try {
        rec.stop();
      } catch {
        resolve(null);
      }
    });
  }

  _resetSession() {
    if (this.session) {
      this.session = null;
      if (this.player.playing) this._startSession();
    }
  }

  async _finishSession(reason, silent = false) {
    const s = this.session;
    this.session = null;
    if (!s) return;
    await this._stopTake();
    const r = s.result();
    try {
      localStorage.setItem(RANGO_KEY, JSON.stringify(this.rangoHist));
    } catch {}
    if (silent || r.count < 3) return;
    r.report = s.diagnostics?.summary();
    const capabilities = window.solfy.platform;
    if (settings.recommendPhrase && (capabilities?.canTrain ?? capabilities?.canProcess))
      r.focus = recomendarFrase(this.phrases, s);
    if (this.id) {
      sumarIntento(this.calor, this.notes, r.detalle);
      try {
        localStorage.setItem(CALOR_KEY(this.id), JSON.stringify(this.calor));
      } catch {}
      const p = peores(this.calor, this.notes, 3);
      if (p.length) r.peores = p.map((x) => midiName(this.notes[x.idx].pitch + this.transpose, settings.notation) + ' (' + fmtTime(this.notes[x.idx].start) + ')');
    }
    const entry = {
      songId: this.id,
      mode: this.diff,
      speed: this.player.rate,
      transpose: this.transpose,
      octaveFree: settings.octaveFree,
      score: r.score,
      hitPct: r.hitPct,
      grade: r.grade,
      notes: r.count,
      hits: r.hits,
      coverage: r.coverage,
      latencyMs: settings.latencyMs,
      detector: this.mic.backend,
      mix: this._mix,
      voiceRole:this.roles.mode,
      ...(this.allNotes.some(n=>noteVoice(n)>1)?{voiceTrack:this.practiceVoice}:{}),
      report: r.report,
      partial: this.roles.mode!=='all' || !!this.roles.excluded?.length || this.sessionLoop || r.coverage < 0.9,
      level: r.level,
    };
    try {
      await window.solfy.scores.add(entry);
    } catch (e) {
      this.toast('No se pudo guardar el puntaje: ' + e.message);
    }
    this.onResult(r, entry, reason);
  }

  // ---------- controles ----------
  /** Qué se escucha en cada opción de "Suena": [instrumental, piano, voz original]. */
  static MIXES = {
    both: [1, 1, 0],
    piano: [0, 1, 0],
    inst: [1, 0, 0],
    pianoSoft: [1, 0.35, 0],
    original: [1, 0, 1], // la canción como era, con el cantante
    originalPiano: [1, 0.35, 1],
  };

  /** Oculta las mezclas que esta canción no puede dar (sin voz separada o sin audio, p. ej. un .mid). */
  _syncMixOptions(media) {
    const sel = $('#mix');
    for (const opt of sel.options) {
      const [inst, , voice] = Practice.MIXES[opt.value] || [0, 0, 0];
      opt.hidden = (inst > 0 && !media.instrumental) || (voice > 0 && !media.vocals);
      opt.disabled = opt.hidden;
    }
    const current = sel.querySelector(`option[value="${settings.mix}"]`);
    sel.value = current && !current.disabled ? settings.mix : media.instrumental ? 'both' : 'piano';
    this._mix = sel.value;
  }

  _applyMix() {
    const m = this._mix || settings.mix;
    const [inst, piano, voice] = Practice.MIXES[m] || Practice.MIXES.both;
    this.player.restVoice = this.roles?.hear && this.roles.mode!=='all' && !voice
      ? t=>otherVoice(this.roles,t) ? settings.volVoice/100 : 0 : null;
    this.player.setMix(inst * (settings.volInst / 100), piano * (settings.volPiano / 100), voice * (settings.volVoice / 100));
    $('#transpose-hint').hidden = !(this.transpose % 12 !== 0 && inst > 0 && !settings.shiftTrack);
  }

  applySettings() {
    this._applyMix();
    // 'lenta' = "3, 2, 1" con un segundo por número; si no, N tiempos al pulso de la canción
    const lenta = settings.countIn === 'slow';
    this.player.countIn = lenta ? 3 : Number(settings.countIn) || 0;
    this.player.countInStep = lenta ? 1 : 0;
    this.player.metronome = !!settings.metronome;
    this.roll.showCurve = settings.showCurve;
    this.roll.followVoice = !!settings.zoomFollowVoice;
    this.roll.zoom = Math.max(0, Math.min(1, (Number(settings.rollZoom) || 0) / 100));
    this.roll.heat = settings.showHeat ? (i) => fallo(this.calor, this.notes[i]) : null;
    this.roll.showLyrics = settings.showLyrics;
  }

  async togglePlay() {
    if (!this.data) return;
    if (this.player.playing) {
      this.player.pause();
      return;
    }
    if (this.editor.active && !this._toggleEdit(false)) return;
    try {
      await this.player.play();
      if (this.mode === 'sing') this._startSession();
    } catch (e) {
      this.toast('No se pudo reproducir: ' + e.message);
    }
  }

  _syncPlayBtn() {
    $('#btn-play').textContent = this.player.playing ? '❚❚' : '▶';
  }

  /** 🎯 Mi tono: la transposición que deja la melodía dentro de tu rango vocal medido. */
  _tonoSugerido() {
    const rango = rangoDe(this.rangoHist);
    if (!rango) {
      this.toast('Todavía no conozco tu voz: canta unos segundos en "Tu turno" con la canción sonando y vuelve a tocar 🎯.');
      return;
    }
    const s = tonoSugerido(this.notes, rango);
    if (!s) return;
    const n = (m) => midiName(m, settings.notation);
    this._setTranspose(s.tono);
    const tono = s.tono === 0 ? 'el tono original' : (s.tono > 0 ? '+' : '') + s.tono + ' semitonos';
    this.toast(`Tu rango: ${n(rango.bajo)}–${n(rango.alto)}. Te sugiero ${tono}: ${s.dentro} % de la melodía te queda cómoda.`);
  }

  _setTranspose(t) {
    this.transpose = Math.max(-12, Math.min(12, t));
    $('#tr-out').value = (this.transpose > 0 ? '+' : '') + this.transpose;
    this.roll.setNotes(this.notes, this.transpose);
    this.player.setTranspose(this.transpose);
    this._applyTrackShift();
    this._applyMix();
    this._resetSession();
    this._scheduleScore();
  }

  /**
   * Tono de la pista: el mismo intervalo que la melodía, por el camino más corto (−6..+5).
   * Bajar una octava para tu voz no toca la banda; +7 se hace como −5 (igual de afinado, menos artefactos).
   */
  _applyTrackShift() {
    const t = this.transpose;
    const shift = settings.shiftTrack ? ((((t + 6) % 12) + 12) % 12) - 6 : 0;
    this.player.setInstrumentShift(this.player.hasAudio ? shift : 0).catch((e) => this.toast('No se pudo cambiar el tono de la pista: ' + e.message));
  }

  async _setDiff(diff) {
    if (diff === this.diff) return;
    if (this.editor.dirty && !(await this._confirmDiscard())) return;
    if (this.editor.dirty) this.notes=this.editBaseline;
    this.editor.reset();
    this.diff = diff;
    if (this.editor.active) this.editBaseline=this.allNotes;
    document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b.dataset.diff === diff));
    if (this.data) {
      this._applyNotes();
      this._resetSession();
    }
    this._updateEditBar();
  }

  _toggleEdit(on = !this.editor.active) {
    const filtered=this.roles.mode!=='all'||this.roles.excluded?.length||this.allNotes.some(n=>noteVoice(n)>1);
    if (!on && this.editor.dirty) {
      if(!confirm('Hay cambios sin guardar. ¿Descartarlos? Pulsa Cancelar para volver al editor y guardarlos.')) return false;
      this.notes=this.editBaseline;
      this.editor.reset();
    }
    if (on) {
      this.editBaseline=this.allNotes;
      this.player.pause();
      this._finishSession('edit', true);
      window.__solfyClosePracticeControls?.(false);
      if (filtered) this.toast('Editas todas las notas. Al cerrar volverán tus filtros de voz.');
    }
    if(!on) this.pairSamples=null;
    this.editor.enable(on);
    if (filtered || !on) this._applyNotes();
    $('#btn-edit').textContent=on?'Cerrar editor':'Editar notas';
    $('#btn-edit').classList.toggle('on', on);
    $('#editor-bar').hidden = !on;
    this._updateEditBar();
    return true;
  }

  _updateEditBar() {
    const edited = this.data && this.data.edited && this.data.edited[this.diff];
    $('#ed-save').disabled = !this.editor.dirty;
    $('#ed-restore').disabled = !edited && !this.editor.dirty;
    const selected=this.notes?.[this.roll.selected];
    $('#ed-voice').disabled=!selected;
    $('#ed-voice').value=String(noteVoice(selected));
  }

  async _confirmDiscard() {
    return window.confirm('Tienes cambios sin guardar en el editor. ¿Descartarlos?');
  }

  async _save() {
    if(!this.editor.active) return;
    try {
      const words=this.editor.editedText && corregirLetra(this.notes,this.words,settings.lyricsBy!=='syllable',this.noteLyrics);
      const saved = await window.solfy.notes.save(this.id, this.diff, serializeNotes(this.notes));
      this.notes = parseNotes(saved);
      if (words) {
        const old=this.words||[];
        this.words = await window.solfy.lyrics.save(this.id, words);
        this.previousLyrics={old,saved:this.words,source:this.data.lyricSource??null};
        $('#lyrics-toggle-wrap').hidden = false;
      }
      this.data.edited[this.diff] = true;
      this.editBaseline=this.allNotes;
      this.editor.dirty = false;
      this._applyNotes();
      this._updateEditBar();
      this.toast('Cambios guardados (también en el MIDI).');
    } catch (e) {
      this.toast('No se pudo guardar: ' + e.message);
    }
  }

  async _restore() {
    if (!window.confirm('¿Volver a las notas que generó el análisis automático? Se pierden tus ediciones de este modo.')) return;
    const restored = await window.solfy.notes.restore(this.id, this.diff);
    this.notes = parseNotes(restored);
    this.editBaseline=this.allNotes;
    this.data.edited[this.diff] = false;
    this.editor.reset();
    this._applyNotes();
    this._updateEditBar();
    this.toast('Notas originales restauradas.');
  }

  _bindUi() {
    $('#btn-play').addEventListener('click', () => this.togglePlay());
    $('#btn-stop').addEventListener('click', () => {
      this.player.pause();
      this._finishSession('stop');
      this.player.seek(this.player.loop ? this.player.loop.a : 0);
    });
    const seek = $('#seek');
    seek.addEventListener('input', () => {
      this._seeking = true;
      this.player.seek((Number(seek.value) / 1000) * (this.player.duration || 0));
    });
    seek.addEventListener('change', () => (this._seeking = false));

    document.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => {
      const mode = b.dataset.play;
      if (mode !== 'sing' || this.mode === mode) return this._setMode(mode);
      const wasPlaying=this.player.playing;
      beforeSinging(async () => {
        await this._setMode(mode);
        if(wasPlaying && this.visible && this.mode==='sing' && !this.player.playing)
          await this.togglePlay();
      }, () => this.player.pause());
    }));
    document.querySelectorAll('[data-diff]').forEach((b) => b.addEventListener('click', () => this._setDiff(b.dataset.diff)));

    const mix = $('#mix');
    mix.value = settings.mix;
    mix.addEventListener('change', () => {
      settings.mix = mix.value;
      this._mix = mix.value;
      this._applyMix();
      if (Practice.MIXES[mix.value][2] > 0 && this.mode === 'sing') this.toast('🎧 Con el cantante sonando, usa audífonos: si no, el micrófono lo capta y el puntaje no vale.');
    });

    const speed = $('#speed');
    speed.addEventListener('input', () => {
      $('#speed-out').value = `${speed.value}%`;
      this.player.setRate(Number(speed.value) / 100);
    });

    $('#tr-down').addEventListener('click', () => this._setTranspose(this.transpose - 1));
    $('#tr-up').addEventListener('click', () => this._setTranspose(this.transpose + 1));

    const shiftTrack = $('#shift-track');
    shiftTrack.checked = settings.shiftTrack;
    shiftTrack.addEventListener('change', () => {
      settings.shiftTrack = shiftTrack.checked;
      this._applyTrackShift();
      this._applyMix();
    });

    const oct = $('#octave-free');
    oct.checked = settings.octaveFree;
    oct.addEventListener('change', () => {
      settings.octaveFree = oct.checked;
      this._resetSession();
    });

    $('#loop-a').addEventListener('click', () => {
      this.loopA = this.player.time;
      this.player.loop = null;
      this.roll.loop = { a: this.loopA, b: this.loopA + 0.01 };
      this.toast('Inicio del bucle marcado. Ahora marca el fin (B).');
    });
    $('#loop-b').addEventListener('click', () => {
      const b = this.player.time;
      if (this.loopA == null || b <= this.loopA + 0.5) {
        this.toast('Marca primero A y luego B más adelante en la canción.');
        return;
      }
      this.player.loop = { a: this.loopA, b };
      this.roll.loop = this.player.loop;
      this.player.seek(this.loopA);
      this._resetSession();
    });
    $('#phrase-prev').addEventListener('click', () => {
      // como "anterior" en un reproductor: al inicio de la frase va a la anterior; si no, a su inicio
      const t = this.player.time;
      const i = fraseEn(this.phrases, t);
      const f = this.phrases[i];
      this._goPhrase(f && t - f.start < 1.2 ? i - 1 : i);
    });
    $('#phrase-next').addEventListener('click', () => this._goPhrase(fraseEn(this.phrases, this.player.time + 0.7) + 1));
    $('#phrase-loop').addEventListener('click', () => this._setPhraseLoop(!this.phraseLoop));
    const metro = $('#metronome');
    metro.checked = settings.metronome;
    metro.addEventListener('change', () => {
      settings.metronome = metro.checked;
      this.applySettings();
    });

    $('#loop-clear').addEventListener('click', () => {
      if (this.phraseLoop) this._setPhraseLoop(false);
      this.loopA = null;
      this.player.loop = null;
      this.roll.loop = null;
    });

    const heat = $('#show-heat');
    heat.checked = settings.showHeat;
    heat.addEventListener('change', () => {
      settings.showHeat = heat.checked;
      this.applySettings();
    });
    $('#tr-auto').addEventListener('click', () => this._tonoSugerido());

    // zoom vertical: control, Ctrl + rueda y pellizco con dos dedos
    const zoom = $('#roll-zoom');
    zoom.value = settings.rollZoom || 0;
    const setZoom = (v) => {
      v = Math.max(0, Math.min(100, Math.round(v)));
      settings.rollZoom = v;
      zoom.value = v;
      this.applySettings();
    };
    zoom.addEventListener('input', () => setZoom(Number(zoom.value)));
    const cv = $('#roll');
    cv.addEventListener(
      'wheel',
      (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setZoom((Number(settings.rollZoom) || 0) - Math.sign(e.deltaY) * 10);
      },
      { passive: false, capture: true },
    );
    const touches = new Map();
    let pinch = null;
    const dist = () => {
      const [a, b] = [...touches.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) pinch = { d: dist(), z: Number(settings.rollZoom) || 0 };
    });
    cv.addEventListener('pointermove', (e) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) setZoom(pinch.z + (dist() / pinch.d - 1) * 150);
    });
    const up = (e) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);

    const curve = $('#show-curve');
    curve.checked = settings.showCurve;
    curve.addEventListener('change', () => {
      settings.showCurve = curve.checked;
      this.applySettings();
    });
    const lyr = $('#show-lyrics');
    const subtitles = $('#show-subtitles');
    subtitles.checked = settings.showSubtitles;
    subtitles.onchange = () => {
      settings.showSubtitles = subtitles.checked;
      this._lyricClock(this.player.time);
    };
    lyr.checked = settings.showLyrics;
    lyr.addEventListener('change', () => {
      settings.showLyrics = lyr.checked;
      subtitles.disabled = !lyr.checked;
      this.applySettings();
      this.refreshScore();
    });
    const porPal = $('#lyrics-by');
    porPal.value = settings.lyricsBy === 'syllable' ? 'syllable' : 'word';
    porPal.addEventListener('change', () => {
      if (this.editor.dirty) {
        porPal.value=settings.lyricsBy;
        this.toast('Guarda la edición antes de cambiar entre palabras y sílabas.');
        return;
      }
      settings.lyricsBy = porPal.value;
      this.editor.undo=[];
      if (!this.notes) return;
      this.noteLyrics = this._visibleLyrics();
      this.roll.noteLyrics = this.noteLyrics;
      this._notesVersion++;
      this.refreshScore();
    });

    $('#ed-lyric').onclick=()=>{
      const idx=this.roll.selected;
      if(!this.notes[idx]) return this.toast('Selecciona primero una barra de nota.');
      const dlg=$('#edit-text'), input=$('#edit-text-value');
      $('#edit-text-title').textContent=settings.lyricsBy==='syllable'?'Editar sílaba':'Editar palabra';
      input.value=this.noteLyrics[idx]||'';
      dlg.returnValue='';
      dlg.onclose=()=>{
        if(dlg.returnValue==='apply') {
          this.editor.changeText(idx,input.value);
          this._notesVersion++;
          this.refreshScore();
        }
      };
      dlg.showModal();
      input.focus();
      input.select();
    };
    $('#btn-edit').addEventListener('click', () => {
      if (!this.editor.active && this.view === 'score') this.setView('both'); // el editor trabaja sobre las barras
      this._toggleEdit();
    });

    // pegar la letra real: se alinea con lo que reconoció Whisper (o sílaba por nota si no hay transcripción)
    const lyricsDialog = $('#lyrics-dialog');
    const query = $('#lyrics-query');
    const status = $('#lyrics-status');
    const input = $('#lyrics-text');
    const msg = $('#lyrics-msg');
    const fileInput = $('#lyrics-file');
    const textoGuardado = () => (this.words || []).map((w,i) =>
      (i ? w.lineStart ? '\n' : ' ' : '') + w.word).join('');
    $('#lyrics-draft').onclick = async () => {
      if (lyricsSong !== this.id || !input.value.trim()) return;
      const id = this.id, text = input.value;
      if (this.data.lyricDraft && this.data.lyricDraft !== text && !confirm('¿Reemplazar el borrador anterior?')) return;
      try {
        await window.solfy.lyrics.draft(id,text);
        if (id !== this.id) return;
        this.data.lyricDraft = text;
        $('#lyrics-recover').hidden = false;
        msg.textContent = 'Borrador guardado solo en este equipo. Se conserva la letra sincronizada.';
      } catch { msg.textContent = 'No se pudo guardar el borrador.'; }
    };
    $('#lyrics-recover').onclick = () => {
      if (lyricsSong !== this.id || !this.data.lyricDraft) return;
      if (input.value !== textoGuardado() && input.value && !confirm('¿Descartar el texto sin guardar?')) return;
      input.value = this.data.lyricDraft;
      msg.textContent = 'Borrador local sin sincronizar.';
    };
    let lyricsSong;
    let searching = false;
    $('#lyrics-source').onclick=()=>{
      if (lyricsSong !== this.id || this.data.lyricSource==null) return;
      if(input.value!==textoGuardado() && !confirm('¿Reemplazar el texto sin guardar?')) return;
      input.value=this.data.lyricSource;
      msg.textContent='Texto original. Aplicar volverá a sincronizarlo.';
    };
    const openLyrics = (search) => {
      $('#lyrics-source').hidden=this.data?.lyricSource==null;
      if(this.editor.dirty) return this.toast('Guarda la edición antes de reemplazar la letra.');
      if (!this.data) return;
      lyricsSong = this.id;
      avisos = revisarEntradas(this.words || [], this.data.notes || []);
      $('#lyrics-review').hidden = !avisos.length || search;
      $('#lyrics-review').textContent = 'Revisar entradas (' + avisos.length + ')';
      msg.textContent = '';
      $('#lyrics-undo').hidden = !this.previousLyrics || this.previousLyrics.saved !== this.words;
      searching = false;
      $('#lyrics-search').hidden = !search;
      query.value = [this.data.song.artist, this.data.song.title || this.data.meta.title]
        .filter(Boolean).join(' ').replace(/\.(mp3|solfy|midi?)$/i, '').replace(/_/g, ' ').trim().slice(0,160);
      status.textContent = 'El navegador enviará a Google este texto seguido de «letra». El audio se queda en tu equipo.';
      $('#lyrics-help').textContent = this.words && this.words.length
        ? 'Solfy estima los tiempos de la letra. Revisa las repeticiones y las palabras pendientes. El paquete .solfy incluirá el texto original que apliques.'
        : 'Sin transcripción, la letra se reparte sobre las notas. Revisa los tiempos. El paquete .solfy incluirá el texto original que apliques.';
      input.value = textoGuardado();
      $('#lyrics-recover').hidden = !this.data.lyricDraft;
      lyricsDialog.showModal();
      if (search) query.focus();
      else input.select();
    };
    $('#btn-paste-lyrics').addEventListener('click', () => openLyrics(false));
    $('#btn-find-lyrics').addEventListener('click', () => openLyrics(true));
    $('#lyrics-open').addEventListener('click', async () => {
      if (!lyricsDialog.open || lyricsSong !== this.id) return;
      if (!query.value.trim() || /[\\/]/.test(query.value)) {
        status.textContent = 'Escribe un título sin rutas ni enlaces.';
        return;
      }
      searching = true;
      status.textContent = 'Copia la letra en el navegador y vuelve aquí.';
      try {
        await window.solfy.lyrics.search(query.value);
      } catch {
        searching = false;
        status.textContent = 'No se pudo abrir el navegador. Puedes pegar la letra manualmente.';
      }
    });
    window.addEventListener('focus', () => {
      if (!searching || !lyricsDialog.open || lyricsSong !== this.id) return;
      searching = false;
      input.select();
      status.textContent = 'Pulsa «Pegar del portapapeles» o Ctrl+V y revisa la letra.';
    });
    input.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text/plain');
      if (!text?.trim() || text.length + input.value.length - (input.selectionEnd - input.selectionStart) > 20000) {
        event.preventDefault();
        msg.textContent = 'Copia una letra de hasta 20.000 caracteres.';
        return;
      }
      msg.textContent = 'Revisa la letra y pulsa «Acomodar letra» para sincronizar.';
    });
    $('#lyrics-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      const id = this.id;
      try {
        if (file.size > 80000 || !/\.(txt|lrc)$/i.test(file.name)) throw new Error('Elige un TXT o LRC de hasta 80 kB.');
        const text = await file.text();
        if (!lyricsDialog.open || id !== this.id) return;
        if (!text.trim() || text.length > 20000 || text.includes('\u0000')) throw new Error('Revisa el archivo. Máximo 20.000 caracteres de texto.');
        input.value = text;
        msg.textContent = 'Texto cargado. Revisa las líneas antes de guardar.';
      } catch (e) { msg.textContent = e.message; }
    });
    lyricsDialog.addEventListener('close', () => {
      searching = false;
      input.value = '';
    });
    $('#lyrics-cancel').addEventListener('click', () => $('#lyrics-dialog').close());
    const saveLyrics = async (words, message, undo = false, source = undefined) => {
      const id = this.id;
      const old = this.words || [];
      $('#review-save').disabled = $('#lyrics-apply').disabled = $('#lyrics-undo').disabled = true;
      try {
        const previousSource=this.data.lyricSource??null;
        if(undo) source=this.previousLyrics.source;
        const saved = await window.solfy.lyrics.save(id, words, source);
        if (id !== this.id) return;
        this.words = saved;
        this.editor.undo=[];
        if(source!==undefined) this.data.lyricSource=source;
        this.previousLyrics = undo ? null : { old, saved, source:previousSource };
        if (review.open) review.close();
        lyricsDialog.close();
        $('#lyrics-toggle-wrap').hidden = !saved.length;
        settings.showLyrics = true;
        $('#show-lyrics').checked = true;
        this.applySettings();
        this._applyNotes();
        this.toast(message);
      } catch (e) {
        msg.textContent = 'No se pudo guardar la letra: ' + e.message;
        if (review.open) $('#review-status').textContent = msg.textContent;
      } finally {
        $('#review-save').disabled = $('#lyrics-apply').disabled = $('#lyrics-undo').disabled = false;
      }
    };
    const review = $('#review-dialog');
    const preview = $('#review-audio');
    const inicio = $('#review-time');
    const aviso = $('#review-status');
    let avisos = [], pos = 0, hasta = 0;
    const stop = () => {
      preview.pause();
      $('#review-play').textContent = '▶ Escuchar voz';
    };
    const mostrar = (idx) => {
      stop();
      pos = idx;
      const {i,min,max,sugerencia} = avisos[pos];
      const w = this.words[i];
      const vecinos = this.words.slice(Math.max(0,i-2),i+3);
      $('#review-context').replaceChildren(...vecinos.map(p => {
        const el = document.createElement(p === w ? 'strong' : 'span');
        el.textContent = p.word + ' ';
        return el;
      }));
      $('#review-count').textContent = (pos+1) + ' de ' + avisos.length;
      $('#review-prev').disabled = !pos;
      $('#review-next').disabled = pos === avisos.length-1;
      $('#review-hint').textContent = (w.pending?'Sin confirmar. Tiempo estimado de ':'Inicio guardado a los ') + w.start.toFixed(2) + ' s. ' +
        (sugerencia == null ? 'Sin nota cercana. Comprueba la entrada de oído.' :
          'La siguiente nota empieza a los ' + sugerencia.toFixed(2) + ' s.');
      inicio.min = w.pending ? 0 : Math.ceil(min*100-1e-7)/100;
      inicio.max = Math.floor((w.pending ? this.player.duration-0.03 : max)*100+1e-7)/100;
      inicio.value = w.start.toFixed(2);
      $('#review-suggest').hidden = sugerencia == null;
      $('#review-play').disabled = !this.player.hasVoice;
      inicio.disabled = $('#review-save').disabled = Number(inicio.min) > Number(inicio.max);
      aviso.textContent = inicio.disabled ? 'Sin espacio entre palabras. Usa el editor.' :
        this.player.hasVoice ? '' : 'Esta canción no incluye voz aislada.';
    };
    $('#lyrics-review').onclick = () => {
      if (!avisos.length || lyricsSong !== this.id) return;
      if (input.value !== textoGuardado()) {
        msg.textContent = 'Acomoda primero el texto que acabas de modificar.';
        return;
      }
      this.player.pause();
      if (this.player.hasVoice) preview.src = this.player.voice.src;
      mostrar(0);
      review.showModal();
    };
    $('#review-prev').onclick = () => mostrar(pos-1);
    $('#review-next').onclick = () => mostrar(pos+1);
    $('#review-suggest').onclick = () => { inicio.value = avisos[pos].sugerencia.toFixed(2); };
    $('#review-close').onclick = () => review.close();
    review.onclose = () => { stop(); preview.removeAttribute('src'); preview.load(); };
    preview.ontimeupdate = () => { if (preview.currentTime >= hasta) stop(); };
    preview.onended = stop;
    $('#review-play').onclick = async () => {
      if (!preview.paused) return stop();
      if (!inicio.value || !inicio.reportValidity()) return;
      const t = Number(inicio.value);
      hasta = t + 2;
      preview.currentTime = Math.max(0,t-0.65);
      try {
        await preview.play();
        $('#review-play').textContent = '■ Detener';
      } catch (e) {
        if (e.name !== 'AbortError') aviso.textContent = 'No se pudo reproducir la voz.';
      }
    };
    $('#review-save').onclick = () => {
      if (this.id !== lyricsSong || !inicio.value || !inicio.reportValidity()) return;
      const {i} = avisos[pos];
      const start = Number(inicio.value);
      if (!this.words[i].pending && start === this.words[i].start) {
        aviso.textContent = 'El inicio sigue igual. Ajusta el tiempo o vuelve sin guardar.';
        return;
      }
      stop();
      const updated=this.words.map((w,k) => {
        if(k!==i) return w;
        if(!w.pending) return {...w,start};
        const end=Math.min(this.player.duration,start+0.4,this.words.find(v=>!v.pending && v.start>start)?.start??Infinity);
        return {...w,start,end,pending:false};
      });
      saveLyrics(updated.sort((a,b)=>a.start-b.start),
        'Inicio guardado. Puedes deshacerlo en Pegar letra.');
    };
    $('#lyrics-undo').addEventListener('click', () => {
      if (lyricsSong === this.id && this.previousLyrics && this.previousLyrics.saved === this.words)
        saveLyrics(this.previousLyrics.old, 'Cambio de letra deshecho.', true);
    });
    $('#lyrics-apply').addEventListener('click', () => {
      if (lyricsSong !== this.id) return lyricsDialog.close();
      const source = $('#lyrics-text').value;
      let text = source;
      const rec = this.data.originalLyrics?.length ? this.data.originalLyrics :
        this.data.lyrics?.length ? this.data.lyrics : this.words || [];
      const lrc = /\[\d{1,3}:\d\d/.test(text);
      const informe = [];
      let words;
      try {
        if(!lrc && rec.length) {
          const r=revisarRepeticiones(text,rec);
          if(r && confirm(`Hay ${r.copies} repeticiones seguidas. La transcripción respalda aproximadamente ${r.keep}. ¿Probar sin las líneas ${r.first}–${r.last}? Cancelar mantiene todas. El texto pegado queda intacto.`))
            text=r.text;
        }
        words = lrc ? leerLrc(text, this.data.meta.duration) :
          rec.length ? alinearLetra(text, rec, this.data.meta.duration, informe, this.notesNormal) : letraSobreNotas(text, this.allNotes);
      } catch (e) {
        msg.textContent = e.message;
        return;
      }
      if (!words.length) {
        msg.textContent = lrc ? 'No hay marcas válidas dentro de la canción.' : 'No hay letra para acomodar.';
        return;
      }
      if (!lrc && !rec.length && words.length < palabrasDe(text).length &&
        !confirm('Faltan notas para el final de la letra. ¿Sincronizar únicamente las primeras ' + words.length + ' palabras?')) return;
      const dudosas = informe.filter(f => f.anchors * 2 < f.words).map(f => f.line);
      const resumen = informe.length ? `${informe.length-dudosas.length} de ${informe.length} líneas con coincidencias suficientes.` +
        (dudosas.length ? ' Revisa las líneas ' + dudosas.slice(0,15).join(', ') + (dudosas.length>15 ? '…' : '.') : '') : '';
      if (informe.length && informe.every(f => !f.anchors)) {
        msg.textContent = 'No hay coincidencias fiables con la voz. Revisa la canción o abre un LRC.' +
          (window.solfy.lyrics.draft ? ' Puedes guardar sin sincronizar.' : '');
        return;
      }
      if (rec.length && !window.confirm([resumen,words.some(w=>w.pending) ? words.filter(w=>w.pending).length+' palabras sin tiempo fiable. Quedarán en Revisar entradas, fuera de las barras.' : '', '¿Reemplazar la letra actual con el texto revisado?'].filter(Boolean).join('\n'))) return;
      saveLyrics(words, lrc ? 'Letra LRC guardada. Los tiempos por palabra son aproximados.' :
        rec.length ? `Letra acomodada: ${coincidencias(text, rec)} de ${rec.length} palabras de la referencia aparecen en el texto.` : 'Letra repartida sobre las notas. Corrige lo que haga falta en el editor.', false, source);
    });

    // botones táctiles del editor (en el celular no hay teclado): equivalen a las teclas
    const pairDialog=$('#pitch-pair');
    let example, endExample;
    const stopExample=()=>{ clearTimeout(endExample); example?.pause(); example=null; };
    pairDialog.onclose=stopExample;
    $('#pair-close').onclick=()=>pairDialog.close();
    $('#ed-voices').onclick=async()=>{
      const idx=this.roll.selected, note=this.notes[idx], id=this.id;
      if(!note) return this.toast('Selecciona una barra de nota.');
      if(!this.player.hasVoice || this.player.duration>600) return this.toast('Necesitas una pista de voz de hasta diez minutos.');
      const valid=()=>this.id===id && this.editor.active && this.notes[idx]===note && pairDialog.open;
      const info=$('#pair-info'), options=$('#pair-options');
      options.replaceChildren();
      info.textContent='Buscando alturas simultáneas en la voz…';
      pairDialog.showModal();
      $('#pair-hear').onclick=()=>{
        stopExample();
        example=new Audio(this.player.voiceSource);
        example.volume=this.previewVolume();
        example.currentTime=Math.max(0,note.start-0.15);
        example.play().then(()=>{if(example) endExample=setTimeout(stopExample,(note.end-note.start+0.3)*1000);})
          .catch(()=>this.toast('No se pudo reproducir el tramo.'));
      };
      try{
        if(!this.pairSamples){
          const response=await fetch(window.solfy.mediaUrl(id,'vocals.ogg'));
          if(!response.ok || Number(response.headers.get('content-length'))>48000000) throw Error();
          const bytes=await response.arrayBuffer();
          if(bytes.byteLength>48000000 || !valid()) throw Error();
          const sound=await new OfflineAudioContext(1,128,8000).decodeAudioData(bytes);
          if(!valid() || sound.duration>601) return;
          this.pairSamples=sound.getChannelData(0).slice();
        }
        const {simultaneous}=await import('./chorus.js');
        if(!valid()) return;
        const pair=simultaneous(this.pairSamples,note.start,note.end,this.data.meta.tuning_offset_cents||0);
        if(!pair){
          info.textContent='No se distinguen dos alturas estables aquí. Prueba otra nota de al menos 0,20 s.';
          return;
        }
        info.textContent='Dos alturas en '+pair.hits+' de '+pair.frames+' ventanas. También podrían ser instrumentos. Elegir cambia solo esta nota de la guía.';
        for(const pitch of pair.pitches){
          const row=document.createElement('p');
          for(const action of ['Oír','Elegir']){
            const b=document.createElement('button');
            b.className='btn'; b.textContent=action+' '+midiName(pitch);
            b.onclick=()=>{
              if(!valid()) return;
              stopExample();
              if(action==='Oír') this.player.preview(pitch+this.player.transpose);
              else { this.editor.choosePitch(idx,pitch); pairDialog.close(); }
            };
            row.append(b);
          }
          if(pitch!==note.pitch && noteVoice(note)===1){
            const add=document.createElement('button');
            add.className='btn';
            add.textContent='Añadir '+midiName(pitch)+' a voz 2';
            add.onclick=()=>{
              if(!valid()) return;
              if(this.editor.assignVoice(idx,2,pitch)) pairDialog.close();
              else this.toast('Ya hay una nota de voz 2 en ese tramo.');
            };
            row.append(add);
          }
          options.append(row);
        }
      }catch{ if(valid()) info.textContent='No se pudo analizar este tramo de voz.'; }
    };
    $('#ed-add').onclick=()=>{
      if(!this.editor.addAtCursor()) this.toast('Mueve la línea central al hueco o al interior de una nota. Deja al menos 50 ms por lado.');
    };
    document.querySelectorAll('[data-edge]').forEach(b=>b.onclick=()=>{
      const idx=this.roll.selected,n=this.notes[idx];
      if(!n) return this.toast('Selecciona una nota.');
      const edge=b.dataset.edge;
      this.editor.resize(idx,edge,n[edge]+Number(b.dataset.delta));
    });
    document.querySelectorAll('[data-ed-key]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!this.editor.key({ key: b.dataset.edKey, ctrlKey: !!b.dataset.edCtrl, metaKey: false })) this.toast('Toca primero una nota para seleccionarla.');
      }),
    );

    document.querySelectorAll('[data-view-mode]').forEach((b) => b.addEventListener('click', () => this.setView(b.dataset.viewMode)));
    const solf = $('#score-solfege');
    solf.checked = settings.scoreSolfege;
    solf.addEventListener('change', () => {
      settings.scoreSolfege = solf.checked;
      this.refreshScore();
    });
    $('#btn-musicxml').addEventListener('click', async () => {
      if (!this.score.xml) return;
      try {
        const ok = await window.solfy.library.exportMusicXml(this.id, this.diff, this.score.xml);
        if (ok) this.toast('Partitura guardada (MusicXML): ábrela en MuseScore u otro editor.');
      } catch (e) {
        this.toast('No se pudo guardar: ' + e.message);
      }
    });
    this.setView(this.view);
    $('#ed-save').addEventListener('click', () => this._save());
    $('#ed-restore').addEventListener('click', () => this._restore());
    $('#ed-voice').onchange=({target})=>{
      if(!this.editor.assignVoice(this.roll.selected,Number(target.value))){
        this._updateEditBar();
        this.toast('La voz elegida ya tiene una nota en ese tramo.');
      }
    };
    $('#practice-voice').onchange=({target})=>{
      this._finishSession('voice',true);
      this.practiceVoice=Number(target.value);
      this._applyNotes();
      this._applyMix();
      this._resetSession();
    };
    $('#btn-midi').addEventListener('click', async () => {
      if (!this.id) return;
      if (this.editor.dirty) return this.toast('Guarda los cambios del editor para incluirlos en el MIDI.');
      const assigned=this.allNotes.some(n=>noteVoice(n)>1);
      const filtered=assigned||this.roles.mode!=='all'||!!this.roles.excluded?.length;
      const prompt=assigned ? '¿Exportar la voz '+this.practiceVoice+' con los filtros de práctica actuales?' :
        '¿Exportar solo las notas de la práctica? Para guardar la melodía completa, vuelve a Voces y activa todas las partes.';
      if(filtered && !confirm(prompt)) return;
      try {
        const ok = await window.solfy.library.exportMidi(this.id, this.diff, filtered ? serializeNotes(this._practiceNotes()) : null);
        if (ok) this.toast('MIDI guardado.');
      } catch(e) { this.toast('No se pudo guardar el MIDI: '+e.message); }
    });
    $('#btn-voice-solfy').addEventListener('click', async () => {
      if (!this.id) return;
      if (this.editor.dirty) return this.toast('Guarda los cambios del editor para incluirlos en el paquete.');
      const notes=serializeNotes(this._practiceNotes());
      const voice=this.allNotes.some(n=>noteVoice(n)>1) ? this.practiceVoice : 0;
      const part=voice ? 'la voz '+voice : 'la selección';
      if (!notes.length || !confirm(`¿Exportar ${part} como canción independiente? El paquete incluye la guía actual y el acompañamiento disponible.`)) return;
      try {
        const result=await window.solfy.library.exportPackage(this.id,{voice,notes});
        if (result) this.toast('Paquete .solfy de '+part+' guardado.');
      } catch(e) { this.toast('No se pudo guardar el paquete: '+e.message); }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.visible || e.target.closest('input, select, textarea, dialog[open]')) return;
      if (this.editor.key(e)) {
        e.preventDefault();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.player.seek(this.player.time + (e.key === 'ArrowLeft' ? -5 : 5));
      }
    });

    this.applySettings();
  }
}
