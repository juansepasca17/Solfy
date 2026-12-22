'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../renderer/js/pitch-worklet.js'), 'utf8');

// Run the real worklet against known signals, without opening a microphone.
function detector(rate, yin, backend) {
  let Detector;
  const frames = [];
  const context = {
    sampleRate: rate, currentTime: 0, Math, Float32Array,
    AudioWorkletProcessor: class { port = { postMessage: f => frames.push(f) }; },
    registerProcessor: (_, cls) => { Detector = cls; },
  };
  vm.runInNewContext(source, context);
  const processor = new Detector({processorOptions:{yin}});
  if (yin) assert.equal(frames[0]?.backend,backend);
  return (hz, seconds = 0.24) => {
    frames.length = 0;
    for (let i = 0; i < seconds * rate; i += 128) {
      context.currentTime = i / rate;
      const block = Float32Array.from({ length: 128 }, (_, j) => {
        const x = 2 * Math.PI * hz * (i + j) / rate;
        return 0.35 * Math.sin(x) + 0.18 * Math.sin(2*x) + 0.08 * Math.sin(3*x);
      });
      processor.process([[block]]);
    }
    return frames.slice(3);
  };
}

for (const rate of [44100, 48000]) {
  test('YIN: tono con armónicos y silencio a ' + rate, () => {
    const run = detector(rate);
    const errors = [];
    for (const hz of [82.41, 100, 130.81, 220, 261.63, 440, 659.25, 800]) {
      const frames = run(hz);
      assert.ok(frames.length >= 6);
      for (const frame of frames) {
        assert.ok(frame.clarity > 0.8);
        errors.push(Math.abs(1200 * Math.log2(frame.f / hz)));
      }
    }
    assert.ok(run(0).every(frame => frame.f === 0));
    errors.sort((a,b) => a-b);
    assert.ok(errors[Math.floor(errors.length * 0.95)] < 25);
    assert.ok(errors[Math.floor(errors.length / 2)] < 10);
  });
}

for (const rate of [44100,48000]) {
  test('dos segundos de audio hasta el resultado individual a ' + rate, async () => {
    const { evaluarNota } = await import('../renderer/js/nota-sostenida.js');
    for (const [hz,cents] of [[440,0],[440*2**(-1/12),-100],[220,-1200],[0,null]]) {
      const frames = detector(rate)(hz,2.2);
      const datos = frames.map(({t,f}) => ({ t:t-frames[0].t, midi:f ? 69+12*Math.log2(f/440) : null }));
      const r = evaluarNota(datos,69,0,2);
      if (!hz) {
        assert.equal(r.estado,'voz insuficiente');
        assert.equal(r.puntos,undefined);
      } else {
        assert.equal(r.estado,'medida');
        assert.ok(Math.abs(r.centro-cents)<10);
        if (hz===440) assert.equal(r.puntos,100);
        if (hz===220) assert.equal(r.puntos,0);
      }
    }
  });
}

test('el módulo empaquetado conserva YIN y se recupera de un módulo inválido', () => {
  const module = new WebAssembly.Module(fs.readFileSync(require.resolve('../renderer/assets/yin4.wasm')));
  for (const rate of [44100,48000]) {
    const normal = detector(rate);
    const accelerated = detector(rate,module,'wasm');
    const recovered = detector(rate,{},'js');
    for (const hz of [0,65,82.41,110,220,440,659.25,987.77,0]) {
      const read = fn => fn(hz).map(({f,t,clarity,rms})=>[f,t,clarity,rms]);
      const expected = read(normal);
      assert.deepEqual(read(accelerated),expected);
      assert.deepEqual(read(recovered),expected);
    }
  }
});
