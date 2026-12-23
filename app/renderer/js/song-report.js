import { acousticReport } from './acoustics.js';

function percentile(values, p = 0.5) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.round(p * (sorted.length - 1))];
}

export class SongReport {
  constructor(notes, { rate = 1, automaticGain, tolerance }) {
    this.notes = notes;
    this.rate = rate;
    this.automaticGain = automaticGain;
    this.tolerance = tolerance;
    this.frames = [];
  }

  add(songTime, clock, midi, rms, peak, target) {
    // Limit the collection to one song's readings even when practice repeats.
    if (this.frames.length >= 80000) return;
    this.frames.push({
      songTime, clock, midi, rms, peak, index: target?.idx ?? -1,
      cents: target?.cents ?? null,
    });
  }

  summary() {
    const during = this.frames.filter(f => f.index >= 0);
    const voiced = during.filter(f => Number.isFinite(f.cents));
    const noteCount = new Set(voiced.map(f => f.index)).size;
    const summary = { voicedPct: during.length ? Math.round(100 * voiced.length / during.length) : 0 };
    if (voiced.length < 12 || noteCount < 3) return summary;

    const errors = voiced.map(f => f.cents);
    summary.centerCents = Math.round(percentile(errors));
    summary.errorCents = Math.round(percentile(errors.map(Math.abs)));
    summary.inTunePct = Math.round(100 * errors.filter(x => Math.abs(x) <= this.tolerance).length / errors.length);
    let runs = [];
    for (const f of voiced) {
      const run = runs.at(-1);
      const previous = run?.at(-1);
      if (!previous || previous.index !== f.index || !continuous(previous, f, this.rate)) runs.push([f]);
      else run.push(f);
    }
    runs = runs.filter(run => run.length >= 12 && run.at(-1).clock - run[0].clock >= 0.35);
    if (runs.length) {
      const spreads = runs.map(run => {
        const values = run.map(f => f.cents);
        const center = percentile(values);
        return percentile(values.map(x => Math.abs(x - center)));
      });
      summary.stabilityCents = Math.round(percentile(spreads));
    }

    const cleanLevel = !voiced.some(frame => frame.peak >= 0.995);
    if (cleanLevel && this.automaticGain === false) {
      const levels = voiced.filter(f => f.rms > 0).map(f => 20 * Math.log10(f.rms));
      if (levels.length >= 30) summary.dynamicsDb = Math.round(percentile(levels, 0.9) - percentile(levels, 0.1));
    }
    if (cleanLevel) {
      const sustained = runs.filter(run => run.at(-1).clock - run[0].clock >= 1.5)
        .sort((a, b) => b.length - a.length).slice(0, 8);
      for (const run of sustained) {
        const region = run.filter(f => f.clock <= run[0].clock + 3)
          .map(f => ({ t:f.clock - run[0].clock, midi:f.midi, rms:f.rms }));
        const oscillation = acousticReport(region)?.oscillation;
        if (!oscillation) continue;
        summary.vibratoHz = Math.round(oscillation.hz * 10) / 10;
        summary.vibratoCents = Math.round(oscillation.width);
        summary.vibratoAt = Math.round(run[0].songTime * 10) / 10;
        break;
      }
    }

    const offsets = entryOffsets(this.frames, this.notes, this.rate);
    if (offsets.length >= 2) {
      summary.entryMs = Math.round(percentile(offsets));
      summary.entryCount = offsets.length;
    }
    return summary;
  }
}

function continuous(a, b, rate) {
  const elapsed = b.clock - a.clock;
  return elapsed > 0 && elapsed <= 0.09 &&
    Math.abs(b.songTime - a.songTime - elapsed * rate) <= 0.075;
}

function entryOffsets(frames, notes, rate) {
  const entries = notes.filter((n, i) => i === 0 || n.start - notes[i - 1].end >= 0.3);
  let cursor = 0;
  let quietStart, candidate;
  const offsets = [];
  for (let i = 1; i < frames.length; i++) {
    const f = frames[i];
    if (!continuous(frames[i - 1], f, rate)) return []; // Skip timing when playback jumped or paused.
    if (!Number.isFinite(f.midi)) {
      quietStart ??= f.clock;
      candidate = null;
      continue;
    }
    if (quietStart !== undefined) {
      if (f.clock - quietStart >= 0.15) candidate = f;
      quietStart = undefined;
    }
    if (!candidate || f.clock - candidate.clock < 0.06) continue;
    const window = 0.25 * rate;
    while (cursor < entries.length && entries[cursor].start < candidate.songTime - window) cursor++;
    const expected = entries[cursor];
    if (expected && Math.abs(expected.start - candidate.songTime) <= window &&
        f.index >= 0 && notes[f.index] === expected) {
      offsets.push((candidate.songTime - expected.start) * 1000 / rate);
      cursor++;
      candidate = null;
    } else if (!expected || f.songTime >= expected.start) {
      candidate = null;
    }
  }
  return offsets;
}
