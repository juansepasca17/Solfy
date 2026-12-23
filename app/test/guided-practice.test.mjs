import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GuidedPractice} from '../renderer/js/guided-practice.js';
import {arrangePiece, pieces} from '../renderer/js/lessons.js';
import {harmonicPeaks} from '../renderer/js/acoustics.js';

test('las dos sesiones respetan su duración y se pueden pausar sin perder tiempo', () => {
  for (const minutes of [5, 12]) {
    const practice = new GuidedPractice(minutes);
    assert.equal(practice.plan.reduce((sum, step) => sum + step.seconds, 0), minutes * 60);
    practice.resume(1000);
    practice.pause(3250);
    const left = practice.remaining(9000);
    assert.equal(left, practice.step.seconds - 2.25);
    practice.resume(9000);
    assert.equal(practice.remaining(10000), left - 1);
    practice.next();
    assert.equal(practice.remaining(20000), practice.step.seconds);
  }
});

test('los bajos de las miniaturas caben en la frase y se transportan con la voz', () => {
  for (const piece of pieces) {
    const first = arrangePiece(piece, 60);
    const raised = arrangePiece(piece, 62);
    for (const [i, bass] of first.accompaniment.entries()) {
      assert.ok(bass.end <= first.notes.at(-1).end);
      assert.equal(raised.accompaniment[i].pitch, bass.pitch + 2);
    }
  }
});

test('el espectro identifica tres armónicos conocidos sin asignar nivel absoluto', () => {
  const spectrum = new Float32Array(500).fill(-100);
  spectrum[44] = -20;
  spectrum[88] = -26;
  spectrum[132] = -32;
  assert.deepEqual(harmonicPeaks(spectrum, 10, 440), [
    {number:1,hz:440,relativeDb:0}, {number:2,hz:880,relativeDb:-6}, {number:3,hz:1320,relativeDb:-12},
  ]);
  assert.deepEqual(harmonicPeaks(spectrum, 10, 0), []);
});
