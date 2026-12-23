// Micrófono -> AudioWorklet YIN -> lecturas {midi|null, rms, ctxTime}.

import { freqToMidi } from './notation.js';

const loaded = new WeakMap();
let compiled;
export async function preparePitch(ctx, accelerated = false) {
  if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(new URL('./pitch-worklet.js', import.meta.url)));
  try { await loaded.get(ctx); } catch (e) { loaded.delete(ctx); throw e; }
  if (!accelerated) return null;
  try {
    compiled ??= fetch(new URL('../assets/yin4.wasm', import.meta.url))
      .then(r => r.arrayBuffer()).then(b => WebAssembly.compile(b));
    return await compiled;
  } catch {
    compiled = null;
    return null;
  }
}

export function pitchNode(ctx, yin) {
  try {
    return new AudioWorkletNode(ctx, 'pitch-detector', { processorOptions: { yin } });
  } catch (e) {
    if (!yin) throw e;
    return new AudioWorkletNode(ctx, 'pitch-detector');
  }
}

export class Mic {
  constructor(ctx) {
    this.ctx = ctx;
    this.stream = null;
    this.node = null;
    this.src = null;
    this.onReading = null;
    this._hist = [];
    this.turn = 0;
    this.backend = 'js';
  }

  get active() {
    return !!this.stream;
  }

  async start(deviceId, accelerated = false) {
    if (this.stream) return;
    const turn = ++this.turn;
    const yin = await preparePitch(this.ctx, accelerated);
    if (turn !== this.turn) return;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
    } catch (e) {
      // algunos celulares no abren el micrófono con estos ajustes (o el elegido ya no existe): se reintenta simple
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) throw e;
      if (turn !== this.turn) return;
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    }
    if (turn !== this.turn) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    this.stream = stream;
    try {
      this.backend = 'js';
      this.src = this.ctx.createMediaStreamSource(stream);
      this.node = pitchNode(this.ctx, yin);
      this.sink = this.ctx.createGain();
      this.sink.gain.value = 0;
      this.src.connect(this.node).connect(this.sink).connect(this.ctx.destination);
      this.node.port.onmessage = ({data}) => {
        if (data.backend) this.backend = data.backend;
        else this._handle(data);
      };
    } catch (e) {
      this.stop();
      throw e;
    }
  }

  stop() {
    this.turn++;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.src) this.src.disconnect();
    if (this.node) {
      this.node.port.close();
      this.node.disconnect();
    }
    this.sink?.disconnect();
    this.stream = this.src = this.node = this.sink = null;
    this._hist = [];
  }

  spectrumAnalyser() {
    if (!this.src) return null;
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0.15;
    this.src.connect(analyser);
    return analyser;
  }

  _handle({ f, clarity, rms, t, peak }) {
    let midi = null;
    if (f > 0 && clarity > 0.8) {
      const m = freqToMidi(f);
      // mediana de 3 para quitar picos sueltos
      this._hist.push(m);
      if (this._hist.length > 3) this._hist.shift();
      const sorted = [...this._hist].sort((a, b) => a - b);
      midi = sorted[sorted.length >> 1];
    } else {
      this._hist = [];
    }
    if (this.onReading) this.onReading({ midi, rms, peak, ctxTime: t });
  }
}

export async function listMics() {
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    return devs.filter((d) => d.kind === 'audioinput');
  } catch {
    return [];
  }
}
