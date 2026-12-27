"""Measure the existing two-pitch helper on offline mixtures of annotated voices."""

import json
import subprocess

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

from bench_notes13 import ROOT


DURATION = 12
RATE = 8000
PAIRS = [
    ("en007a", 7, "en028a", 8),
    ("en019b", 26, "kr029b", 28),
    ("en040b", 42, "kr017a", 40),
    ("kr006b", 12, "kr041a", 5),
]
EVALUATOR = """
import fs from 'node:fs';
import {simultaneous} from './app/renderer/js/chorus.js';
const {audio, labels} = JSON.parse(fs.readFileSync(0, 'utf8'));
const signal = Float32Array.from(audio);
const tally = {samples: 0, two: 0, predicted: 0, correct: 0, falsePair: 0, excluded: 0};
for (const [t, ...expected] of labels) {
  tally.samples++;
  if (expected.length === 2) {
    tally.two++;
    const ratio = 2 ** ((expected[1] - expected[0]) / 12);
    if (ratio < 1.10 || ratio > 1.89) tally.excluded++;
  }
  const answer = simultaneous(signal, t - 0.13, t + 0.13);
  if (!answer) continue;
  tally.predicted++;
  if (expected.length !== 2) tally.falsePair++;
  else if (answer.pitches.every((pitch, i) => pitch === expected[i])) tally.correct++;
}
console.log(JSON.stringify(tally));
"""


def read_voice(name, start):
    from math import gcd

    base = ROOT / "eval/data/csd-local" / name
    with sf.SoundFile(base.with_suffix(".wav")) as stream:
        rate = stream.samplerate
        stream.seek(start * rate)
        audio = stream.read(DURATION * rate, dtype="float32", always_2d=True).mean(axis=1)
    common = gcd(RATE, rate)
    mono = resample_poly(audio, RATE // common, rate // common)
    mono = np.pad(mono, (0, max(0, DURATION * RATE - len(mono))))
    mono *= 0.09 / max(float(np.sqrt(np.mean(mono ** 2))), 1e-6)
    notes = np.loadtxt(base.with_suffix(".csv"), delimiter=",", skiprows=1, usecols=(0, 1, 2), ndmin=2)
    notes[:, :2] -= start
    return mono, notes


def reference_pitch(notes, t):
    live = notes[(notes[:, 0] <= t + 0.09) & (notes[:, 1] >= t - 0.09)]
    if not len(live):
        return 0
    if len(live) == 1 and live[0, 0] <= t - 0.09 and live[0, 1] >= t + 0.09:
        return int(live[0, 2])
    return None


def measure_case(audio, a, b):
    labels = []
    for t in np.arange(0.16, DURATION - 0.16, 0.12):
        pitches = [reference_pitch(a, t), reference_pitch(b, t)]
        if None not in pitches:
            labels.append([t, *sorted(p for p in pitches if p)])
    result = subprocess.run(
        ["node", "--input-type=module", "-e", EVALUATOR], cwd=ROOT,
        input=json.dumps({"audio": audio.tolist(), "labels": labels}),
        text=True, capture_output=True, check=True,
    )
    return json.loads(result.stdout)


def main():
    totals = {"solo": {}, "both": {}, "quiet": {}}
    for name_a, start_a, name_b, start_b in PAIRS:
        lead, a = read_voice(name_a, start_a)
        second, b = read_voice(name_b, start_b)
        for mode, gain in (("solo", 0), ("both", 1), ("quiet", 0.45)):
            values = measure_case(lead + gain * second, a, b if gain else b[:0])
            print(name_a, name_b, mode, values)
            for key, value in values.items():
                totals[mode][key] = totals[mode].get(key, 0) + value
    for mode, values in totals.items():
        print(mode, values)


if __name__ == "__main__":
    main()
