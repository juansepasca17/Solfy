import test from 'node:test';
import assert from 'node:assert/strict';
import {SongReport} from '../renderer/js/song-report.js';
import {ScoreSession} from '../renderer/js/scoring.js';

const notes = [0.5, 3, 5.5].map(start => ({start,end:start+2,pitch:69}));

function attempt({gain=false, signal=true, jump=false}={}) {
  const score = new ScoreSession(notes);
  const report = new SongReport(notes, {rate:1, tolerance:75, automaticGain:gain});
  for (let i=0;i<400;i++) {
    const clock = i/50;
    const t = jump && clock >= 4 ? clock+0.2 : clock;
    const inside = notes.some(note => t >= note.start+0.1 && t < note.end);
    const midi = signal && inside ? 69.3 + 0.22*Math.sin(2*Math.PI*5.5*clock) : null;
    report.add(t, clock, midi, inside ? 0.2 : 0, 0.25, score.frame(t,midi));
  }
  return report.summary();
}

test('resume afinación, estabilidad, vibrato, nivel y entradas con señal suficiente', () => {
  const report = attempt();
  assert.ok(Math.abs(report.centerCents-30) <= 2);
  assert.equal(report.inTunePct,100);
  assert.ok(report.stabilityCents > 0);
  assert.equal(report.vibratoHz,5.5);
  assert.equal(report.dynamicsDb,0);
  assert.equal(report.entryCount,3);
  assert.equal(report.entryMs,100);
});

test('suprime métricas cuando hay silencio, ganancia automática o un salto', () => {
  assert.deepEqual(attempt({signal:false}), {voicedPct:0});
  assert.equal(attempt({gain:true}).dynamicsDb,undefined);
  assert.equal(attempt({jump:true}).entryMs,undefined);
});
