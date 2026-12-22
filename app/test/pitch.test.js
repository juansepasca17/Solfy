'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../renderer/js/pitch-worklet.js'), 'utf8');

// Run the real worklet against known signals, without opening a microphone.
function detector(rate) {
  let Detector;
  const frames = [];
  const context = {
    sampleRate: rate, currentTime: 0, Math, Float32Array,
    AudioWorkletProcessor: class { port = { postMessage: f => frames.push(f) }; },
    registerProcessor: (_, cls) => { Detector = cls; },
  };
  vm.runInNewContext(source, context);
  const processor = new Detector();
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
