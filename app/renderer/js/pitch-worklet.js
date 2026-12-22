// AudioWorklet: detección de tono YIN sobre el micrófono (~43 lecturas por segundo).
/* global sampleRate, currentTime, registerProcessor, AudioWorkletProcessor */

const N = 1024; // ventana (tras diezmar a ~22 kHz ≈ 46 ms)
const HOP = 512;
const FMIN = 65;
const FMAX = 1100;
const THRESH = 0.15;

class PitchDetector extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.dec = Math.max(1, Math.round(sampleRate / 22050));
    this.sr = sampleRate / this.dec;
    this.ring = new Float32Array(N);
    this.pos = 0;
    this.since = 0;
    this.acc = 0;
    this.accN = 0;
    this.peak = 0;
    this.frame = new Float32Array(N);
    this.W = N / 2;
    this.tauMin = Math.max(2, Math.floor(this.sr / FMAX));
    this.tauMax = Math.min(this.W - 1, Math.ceil(this.sr / FMIN));
    this.d = new Float32Array(this.tauMax + 2);
    const module = options?.processorOptions?.yin;
    if (module) {
      try {
        const kernel = new WebAssembly.Instance(module).exports;
        const frame = new Float32Array(kernel.memory.buffer, kernel.samples(), N);
        const diffs = new Float32Array(kernel.memory.buffer, kernel.differences(), this.W + 1);
        if (kernel.yin(this.tauMin, this.tauMax) !== 0) throw Error('YIN');
        this.frame = frame;
        this.d = diffs;
        this.yin = kernel.yin;
      } catch {
        this.yin = null;
      }
      this.port.postMessage({ backend: this.yin ? 'wasm' : 'js' });
    }
  }

  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      if (ch[i] > this.peak) this.peak = ch[i];
      else if (-ch[i] > this.peak) this.peak = -ch[i];
      this.acc += ch[i];
      if (++this.accN < this.dec) continue;
      this.ring[this.pos] = this.acc / this.accN;
      this.pos = (this.pos + 1) % N;
      this.acc = 0;
      this.accN = 0;
      if (++this.since >= HOP) {
        this.since = 0;
        this.analyze();
        this.peak = 0;
      }
    }
    return true;
  }

  analyze() {
    const x = this.frame;
    for (let i = 0; i < N; i++) x[i] = this.ring[(this.pos + i) % N];
    let energy = 0;
    for (let i = 0; i < N; i++) energy += x[i] * x[i];
    const rms = Math.sqrt(energy / N);
    if (rms < 0.004) {
      this.port.postMessage({ f: 0, clarity: 0, rms, peak: this.peak, t: currentTime });
      return;
    }
    const { W, tauMin, tauMax, d } = this;
    if (this.yin) {
      try {
        const lag = this.yin(tauMin, tauMax);
        if (lag) return this.emitPitch(lag, rms);
        this.port.postMessage({ f: 0, clarity: 0, rms, peak: this.peak, t: currentTime });
        return;
      } catch {
        this.yin = null;
        this.port.postMessage({ backend: 'js' });
      }
    }
    d[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) {
        const diff = x[j] - x[j + tau];
        s += diff * diff;
      }
      running += s;
      d[tau] = running > 0 ? (s * tau) / running : 1;
      // En cuanto el mínimo tiene vecino derecho, ya podemos interpolar.
      // El resto de retardos solo hace falta si no se alcanza el umbral.
      const t = tau - 1;
      if (t >= tauMin && d[t] < THRESH && (t === tauMax || d[tau] >= d[t])) {
        return this.emitPitch(t, rms);
      }
    }
    let tau = tauMin;
    for (let t = tauMin; t <= tauMax; t++) if (d[t] < d[tau]) tau = t;
    if (d[tau] >= 0.3) {
      this.port.postMessage({ f: 0, clarity: 0, rms, peak: this.peak, t: currentTime });
      return;
    }
    this.emitPitch(tau, rms);
  }

  emitPitch(tau, rms) {
    const d = this.d;
    const a = d[tau - 1];
    const b = d[tau];
    const c = d[tau + 1];
    const denom = a - 2 * b + c;
    const shift = denom !== 0 ? (0.5 * (a - c)) / denom : 0;
    const f = this.sr / (tau + Math.max(-1, Math.min(1, shift)));
    this.port.postMessage({ f, clarity: 1 - b, rms, peak: this.peak, t: currentTime });
  }
}

registerProcessor('pitch-detector', PitchDetector);
