const ENTRY_MARGIN = { relaxed: 0.2, normal: 0.15, strict: 0.1 };
const MATCH_WINDOW = 0.3;
const NOTE_GAP = 0.09;
const MIN_VOICE = 0.065;
const SAMPLE_GAP = 0.06;

export const PULSE_METRIC = 'pulse-onset-v1';

export function pulseExercise(steps, pitch, bpm) {
  const beat = 60 / bpm;
  const notes = steps.map((step, i) => ({
    pitch: step === null ? null : pitch,
    start: i * beat,
    end: (i + 1) * beat,
  }));
  const accompaniment = notes.map(({start}, i) => ({
    pitch: pitch - 12, start, end: start + 0.09, velocity: i === 0 ? 0.48 : 0.32,
  }));
  const example = notes.filter(note => note.pitch !== null)
    .map(note => ({ ...note, end: note.start + 0.29 }));
  return { notes, accompaniment, demo: [...accompaniment, ...example] };
}

// An onset starts a run of clear pitch. Ignore clicks and brief loss of periodicity.
function voiceRuns(readings) {
  const runs = [];
  let run = null;
  for (const {t, midi} of readings) {
    if (run && t - run.end > NOTE_GAP) {
      if (run.end - run.start >= MIN_VOICE) runs.push(run);
      run = null;
    }
    if (!Number.isFinite(midi)) continue;
    run ??= { start: t, end: t };
    run.end = t;
  }
  if (run && run.end - run.start >= MIN_VOICE) runs.push(run);
  return runs;
}

export function scorePulse(notes, readings, level) {
  const margin = ENTRY_MARGIN[level] ?? ENTRY_MARGIN.normal;
  const runs = voiceRuns(readings);
  let hits = 0, count = 0, quiet = 0, rests = 0;
  const feedback = [];
  for (const note of notes) {
    let covered = 0, previous;
    for (const {t} of readings) {
      if (Number.isFinite(previous) && t - previous <= SAMPLE_GAP)
        covered += Math.max(0, Math.min(t, note.end) - Math.max(previous, note.start));
      previous = t;
      if (t >= note.end) break;
    }
    if (covered < (note.end - note.start) * 0.8) return { estado: 'captura incompleta' };

    if (note.pitch === null) {
      rests++;
      const voice = runs.some(r => Math.min(r.end, note.end - NOTE_GAP) -
        Math.max(r.start, note.start + NOTE_GAP) >= MIN_VOICE);
      if (!voice) quiet++;
      feedback.push({ rest: true, ok: !voice });
      continue;
    }

    count++;
    // At supported tempos these matching windows never overlap.
    const onset = runs.find(r => Math.abs(r.start - note.start) <= MATCH_WINDOW);
    const error = onset ? onset.start - note.start : null;
    const ok = error !== null && Math.abs(error) <= margin;
    if (ok) hits++;
    feedback.push({ rest: false, ok, ms: error === null ? null : Math.round(1000 * error) });
  }
  if (!runs.some(r => r.end > 0 && r.start < notes.at(-1).end)) return { estado: 'voz insuficiente' };
  return { estado: 'medida', puntos: 100 * (hits + quiet) / (count + rests),
    hits, count, quiet, rests, marginMs: Math.round(margin * 1000), feedback };
}
