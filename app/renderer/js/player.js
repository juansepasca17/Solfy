// Reloj maestro = <audio> del instrumental (o un reloj virtual si la canción no trae audio,
// por ejemplo un .mid importado). El piano se agenda contra ese reloj y la voz original
// (opcional) se mantiene sincronizada con él, así velocidad, bucles y saltos siempre cuadran.

import { Piano } from './piano.js';

const LOOKAHEAD = 0.2; // segundos de canción agendados por adelantado
const VOICE_MAX_DRIFT = 0.06; // la voz se reajusta si se desfasa más que esto del instrumental

function mediaElement(ctx, gain) {
  const el = new Audio();
  el.preload = 'auto';
  el.preservesPitch = true;
  ctx.createMediaElementSource(el).connect(gain);
  return el;
}

export class Player extends EventTarget {
  constructor(ctx) {
    super();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.instGain = ctx.createGain();
    this.voiceGain = ctx.createGain();
    this.pianoGain = ctx.createGain();
    // instrumental y voz pasan por `bus`; con tono ≠ 0 el bus va por el procesador de tono
    this.bus = ctx.createGain();
    this.bus.connect(this.master);
    this.instGain.connect(this.bus);
    this.voiceGain.connect(this.bus);
    this.shift = null; // nodo Signalsmith Stretch (se crea la primera vez que se cambia el tono)
    this.shiftSemitones = 0;
    this.shiftLatency = 0;
    this.pianoGain.connect(this.master);
    this.master.connect(ctx.destination);
    this.audio = mediaElement(ctx, this.instGain);
    this.voice = mediaElement(ctx, this.voiceGain);
    this.piano = new Piano(ctx, this.pianoGain);

    this.notes = [];
    this.transpose = 0;
    this.detuneCents = 0;
    this.loop = null;
    this.duration = 0;
    this.hasAudio = true;
    this.hasVoice = false;
    this._rate = 1;
    this._idx = 0;
    this._timer = null;
    // reloj virtual (sin audio)
    this._vPlaying = false;
    this._vOffset = 0;
    this._vStart = 0;

    this.audio.addEventListener('ended', () => this._ended());
    this.audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(this.audio.duration)) this.duration = this.audio.duration;
    });
  }

  /** url: instrumental (o null si no hay audio); voiceUrl: voz original (opcional). */
  async load(url, duration, voiceUrl = null) {
    this.pause();
    this.duration = duration || 0;
    this.hasAudio = !!url;
    this.hasVoice = !!(url && voiceUrl);
    this.audio.removeAttribute('src');
    this.voice.removeAttribute('src');
    for (const u of this._blobs || []) URL.revokeObjectURL(u);
    this._blobs = [];
    // El WebView de Android no reproduce audio servido por su interceptor de peticiones (se queda cargando):
    // ahí se descarga entero a memoria (~6 MB comprimido) y se reproduce desde un blob.
    const platform = window.solfy && window.solfy.platform;
    if (platform && platform.mediaAsBlob) {
      const aBlob = async (u) => {
        const b = URL.createObjectURL(await (await fetch(u)).blob());
        this._blobs.push(b);
        return b;
      };
      [url, voiceUrl] = await Promise.all([url ? aBlob(url) : null, this.hasVoice ? aBlob(voiceUrl) : null]);
    }
    if (url) {
      this.audio.src = url;
      this.audio.load();
    }
    if (this.hasVoice) {
      this.voice.src = voiceUrl;
      this.voice.load();
    }
    this._vOffset = 0;
    await this.piano.load();
  }

  get time() {
    // con el tono cambiado, lo que se oye va retrasado por la latencia del procesador
    if (this.hasAudio) return Math.max(0, (this.audio.currentTime || 0) - (this.playing ? this.shiftLatency : 0));
    if (!this._vPlaying) return this._vOffset;
    return this._vOffset + (this.ctx.currentTime - this._vStart) * this._rate;
  }

  get playing() {
    return this.hasAudio ? !this.audio.paused : this._vPlaying;
  }

  get rate() {
    return this._rate;
  }

  setNotes(notes) {
    this.notes = notes;
    this._resync();
  }

  setTranspose(t) {
    this.transpose = t;
    this._resync();
  }

  setRate(r) {
    if (!this.hasAudio && this._vPlaying) {
      this._vOffset = this.time;
      this._vStart = this.ctx.currentTime;
    }
    this._rate = r;
    this.audio.playbackRate = r;
    this.voice.playbackRate = r;
    this._resync();
  }

  /**
   * Cambia el tono real del instrumental (y de la voz original), sin cambiar la velocidad.
   * Usa Signalsmith Stretch (MIT, WebAssembly) solo mientras el tono sea ≠ 0.
   */
  async setInstrumentShift(semitones) {
    semitones = Math.max(-12, Math.min(12, Math.round(semitones) || 0));
    this.shiftSemitones = semitones;
    // cada llamada tiene su turno: si llega otra mientras esta espera, esta no aplica nada
    const turn = (this._shiftTurn = (this._shiftTurn || 0) + 1);
    if (semitones === 0) {
      if (this.shift) {
        this.bus.disconnect();
        this.bus.connect(this.master);
        this.shift.stop();
      }
      this.shiftActive = false;
      this.shiftLatency = 0;
      this._resync();
      return;
    }
    if (!this.shift) {
      if (!this._shiftLoading) {
        this._shiftLoading = (async () => {
          const { default: SignalsmithStretch } = await import('../vendor/signalsmith/SignalsmithStretch.mjs');
          const node = await SignalsmithStretch(this.ctx);
          node.connect(this.master);
          this._shiftLatencyValue = Number(await node.latency()) || 0; // latency() devuelve una Promise
          this.shift = node;
        })();
      }
      await this._shiftLoading;
    }
    if (turn !== this._shiftTurn) return; // llegó otro cambio mientras se cargaba
    this.bus.disconnect();
    this.bus.connect(this.shift);
    this.shift.schedule({ active: true, semitones, formantCompensation: false });
    this.shiftLatency = this._shiftLatencyValue;
    this.shiftActive = true;
    this._resync();
  }

  setMix(instVol, pianoVol, voiceVol = 0) {
    const now = this.ctx.currentTime;
    this.instGain.gain.setTargetAtTime(instVol, now, 0.02);
    this.pianoGain.gain.setTargetAtTime(pianoVol, now, 0.02);
    this.voiceGain.gain.setTargetAtTime(this.hasVoice ? voiceVol : 0, now, 0.02);
  }

  async play() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
    if (this.loop && (this.time < this.loop.a || this.time >= this.loop.b)) this._setTime(this.loop.a);
    if (this.duration && this.time >= this.duration - 0.05) this._setTime(0);
    if (this.hasAudio) {
      await this.audio.play();
      if (this.hasVoice) {
        this.voice.currentTime = this.audio.currentTime;
        this.voice.play().catch(() => {});
      }
    } else {
      this._vStart = this.ctx.currentTime;
      this._vPlaying = true;
    }
    this._resync();
    this._startScheduler();
    this.dispatchEvent(new Event('play'));
  }

  pause() {
    if (this.hasAudio) {
      this.audio.pause();
      this.voice.pause();
    } else if (this._vPlaying) {
      this._vOffset = this.time;
      this._vPlaying = false;
    }
    this._stopScheduler();
    this.piano.stopAll();
    this.dispatchEvent(new Event('pause'));
  }

  seek(t) {
    const max = this.duration || (this.hasAudio && this.audio.duration) || 0;
    this._setTime(Math.max(0, Math.min(t, max ? max - 0.05 : t)));
    this._resync();
    this.dispatchEvent(new Event('seek'));
  }

  /** Nota de prueba (editor). */
  preview(midi) {
    if (this.ctx.state !== 'running') this.ctx.resume();
    this.piano.play(midi, this.ctx.currentTime, 0.35, { detuneCents: this.detuneCents });
  }

  _setTime(t) {
    if (this.hasAudio) {
      this.audio.currentTime = t;
      if (this.hasVoice) this.voice.currentTime = t;
    } else {
      this._vOffset = t;
      this._vStart = this.ctx.currentTime;
    }
  }

  _ended() {
    this._stopScheduler();
    this.voice.pause();
    this.dispatchEvent(new Event('ended'));
  }

  _resync() {
    this.piano.stopAll();
    const t = this.time;
    let lo = 0;
    let hi = this.notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.notes[mid].start < t - 0.001) lo = mid + 1;
      else hi = mid;
    }
    this._idx = lo;
  }

  _startScheduler() {
    this._stopScheduler();
    this._timer = setInterval(() => this._tick(), 25);
    this._tick();
  }

  _stopScheduler() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
  }

  _tick() {
    if (!this.playing) return;
    const now = this.time;
    const rate = this._rate || 1;
    if (this.loop && now >= this.loop.b) {
      this._setTime(this.loop.a);
      this._resync();
      this.dispatchEvent(new Event('loop'));
      return;
    }
    if (!this.hasAudio && this.duration && now >= this.duration) {
      this._vOffset = this.duration;
      this._vPlaying = false;
      this._ended();
      return;
    }
    if (this.hasVoice && !this.voice.paused && Math.abs(this.voice.currentTime - this.audio.currentTime) > VOICE_MAX_DRIFT) {
      this.voice.currentTime = this.audio.currentTime;
    }
    const horizon = now + LOOKAHEAD * rate;
    const limit = this.loop ? this.loop.b : Infinity;
    while (this._idx < this.notes.length && this.notes[this._idx].start < horizon) {
      const n = this.notes[this._idx++];
      if (n.start < now - 0.03 || n.start >= limit) continue;
      const when = this.ctx.currentTime + (n.start - now) / rate;
      const end = Math.min(n.end, limit);
      this.piano.play(n.pitch + this.transpose, when, (end - n.start) / rate, { detuneCents: this.detuneCents });
    }
  }
}
