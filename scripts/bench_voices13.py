"""Offline 1.3 timbre experiment. Reads existing clips and emits counts, never audio."""

import argparse
import json
import subprocess
from math import gcd
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.cluster.vq import kmeans2
from scipy.fft import dct
from scipy.signal import resample_poly
from scipy.spatial.distance import cdist

from bench_duet13 import PAIRS


RATE = 16000
AMARRAME = ((11, 13, 1), (40, 43, 2), (86, 89, 2), (123, 126, 1),
            (61, 63, 3), (133, 135, 3), (170, 173, 4))
SALSA = ((159, 160.5, 1), (160.5, 162, 1), (2, 3, 4), (188, 190, 3))
DUET_REVIEW = ((11, 13, 1), (40, 43, 2), (90, 95, 2), *AMARRAME[3:])


def descriptors(audio, times, voiced=None):
    offsets = np.arange(-640, 640)
    locations = (times * RATE).round().astype(int)
    waves = np.pad(audio, (640, 640))[locations[:, None] + 640 + offsets]
    active = np.sqrt(np.mean(waves ** 2, axis=1)) >= .004
    if voiced is not None:
        active &= voiced
    waves = waves[active]
    emphasized = waves[:, 1:] - .95 * waves[:, :-1]
    power = abs(np.fft.rfft(emphasized * np.hanning(emphasized.shape[1]), n=2048)) ** 2
    mel = 1127 * np.log1p(np.fft.rfftfreq(2048, 1 / RATE) / 700)
    edges = 1127 * np.log1p(np.array([120, 7200]) / 700)
    bands = np.linspace(*edges, 34)
    triangle = np.maximum(0, 1 - abs(mel[:, None] - bands[1:-1]) / (bands[1] - bands[0]))
    energy = power @ triangle
    relative = energy / np.maximum(energy.max(axis=1, keepdims=True), 1e-12)
    coefficients = dct(np.log(np.maximum(relative, .0002)), type=2, norm="ortho")[:, 1:15]
    return active, coefficients


def predict(features, refs, mode, strict):
    minimum_reference = 1 if mode == "cluster" else 8
    if len(features) < 8 or any(len(ref) < minimum_reference for ref in refs):
        return np.zeros(len(features), dtype=int)
    training = features if mode == "cluster" else np.vstack(refs)
    scale = np.maximum(.1, training.std(axis=0))

    def normalize(values):
        values = values / scale
        return values / np.maximum(1e-10, np.linalg.norm(values, axis=1, keepdims=True))

    x = normalize(features)
    anchors = [normalize(ref) for ref in refs]
    if mode == "cluster":
        centers, _ = kmeans2(x, 2, minit="++", seed=42)
        distances = cdist(x, centers, "cosine")
        votes = [cdist(ref, centers, "cosine").mean(axis=0) for ref in anchors]
        if votes[0][0] + votes[1][1] > votes[0][1] + votes[1][0]:
            distances = distances[:, ::-1]
    else:
        distances = np.column_stack([
            np.median(np.partition(cdist(x, anchor, "cosine"), 4, axis=1)[:, :5], axis=1)
            for anchor in anchors
        ])
    margin, limit = (.20, .25) if strict else (.06, .55)
    confident = (abs(np.diff(distances, axis=1)[:, 0]) >= margin) & (distances.min(axis=1) <= limit)
    return np.where(confident, 1 + distances.argmin(axis=1), 0)


def counts(times, expected, predicted):
    rows = np.zeros((4, 3), dtype=int)
    seconds = times.astype(int)
    for second in np.unique(seconds):
        keep = seconds == second
        truth = np.bincount(expected[keep], minlength=5)[1:]
        target = truth.argmax() + 1
        if truth[target - 1] < 5 or np.count_nonzero(truth == truth[target - 1]) > 1:
            continue
        votes = np.bincount(predicted[keep], minlength=3)
        ranked = votes[1:].argsort()[::-1] + 1
        winner, other = ranked
        if votes[winner] < 3 or votes[winner] <= votes[other] or votes[winner] < votes.sum() / 2:
            winner = 0
        rows[target - 1, winner] += 1
    return rows


def run(times, active, features, truth, reference_features):
    for mode in ("cluster", "guided"):
        for strict in (False, True):
            predicted = np.zeros(len(times), dtype=int)
            predicted[active] = predict(features, reference_features, mode, strict)
            yield (mode, "strict" if strict else "standard"), counts(times, truth, predicted)


def csd_clip(data, name, start):
    base = data / name
    with sf.SoundFile(base.with_suffix(".wav")) as stream:
        rate = stream.samplerate
        stream.seek(start * rate)
        signal = stream.read(12 * rate, dtype="float32", always_2d=True).mean(axis=1)
    ratio = gcd(RATE, rate)
    audio = resample_poly(signal, RATE // ratio, rate // ratio)
    audio = np.pad(audio, (0, max(0, 12 * RATE - len(audio))))[:12 * RATE]
    audio *= .055 / max(float(np.sqrt(np.mean(audio ** 2))), 1e-6)
    notes = np.loadtxt(base.with_suffix(".csv"), delimiter=",", skiprows=1, usecols=(0, 1), ndmin=2)
    return audio, notes - start


def labels(times, intervals):
    return np.any((times[:, None] >= intervals[:, 0]) & (times[:, None] < intervals[:, 1]), axis=1)


def synthetic(data):
    scores = {}
    times = np.arange(120) / 10 + .05
    anchor = times < 5
    for name_a, offset_a, name_b, offset_b in PAIRS:
        a, na = csd_clip(data, name_a, offset_a)
        b, nb = csd_clip(data, name_b, offset_b)
        va, vb = labels(times, na), labels(times, nb)
        refs = [descriptors(audio, times[anchor])[1] for audio in (a, b)]
        same = [descriptors(a, times[part])[1] for part in (times < 2.5, (times >= 2.5) & anchor)]
        for tag, clip, truth, examples in (
            ("alternated", np.concatenate((a, b)), np.r_[va, vb.astype(int) * 2], refs),
            ("overlap", a + b, va.astype(int) + vb.astype(int) * 2, refs),
            ("quiet", a + .45 * b, va.astype(int) + vb.astype(int) * 2, refs),
            ("one singer", a, va, same),
        ):
            clock = np.arange(len(truth)) / 10 + .05
            truth = truth.copy()
            truth[(np.floor(clock).astype(int) % 12) < 5] = 0
            active, features = descriptors(clip, clock)
            for method, tally in run(clock, active, features, truth, examples):
                key = (tag, *method)
                scores[key] = scores.get(key, np.zeros_like(tally)) + tally
    return scores.items()


def real(library, windows, folds):
    audio = np.frombuffer(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(library / "vocals.ogg"),
        "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-",
    ]), dtype="<f4")
    clock = np.arange(0, len(audio) / RATE - .1, .1) + .05
    notes = json.loads((library / "notes.json").read_text(encoding="utf-8"))
    intervals = np.array([(n["start"] + .035, n["end"] - .035) for n in notes]).reshape(-1, 2)
    active, features = descriptors(audio, clock, labels(clock, intervals))
    for a, b in folds:
        def window(index):
            start, end, _ = windows[index]
            return (clock >= start) & (clock < end)

        refs = [features[window(index)[active]] for index in (a, b)]
        print(f"Reference frames {a + 1}/{b + 1}: {len(refs[0])}, {len(refs[1])}")
        truth = np.zeros(len(clock), dtype=int)
        for i, (_, _, role) in enumerate(windows):
            if i not in (a, b):
                truth[window(i)] = role
        for method, tally in run(clock, active, features, truth, refs):
            yield (f"refs {a + 1}/{b + 1}", *method), tally


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csd", type=Path)
    parser.add_argument("--duet", type=Path)
    parser.add_argument("--salsa", type=Path)
    args = parser.parse_args()
    print("Rows: voice 1 / voice 2 / overlap / non-singing. Columns: abstain / voice 1 / voice 2.")
    for title, scores in (
        ("CSD", synthetic(args.csd) if args.csd else ()),
        ("Amarrame", real(args.duet, AMARRAME, ((0, 1), (3, 2))) if args.duet else ()),
        ("Amarrame review", real(args.duet, DUET_REVIEW, ((0, 1), (3, 2))) if args.duet else ()),
        ("A fuego lento", real(args.salsa, SALSA, ((0, 1),)) if args.salsa else ()),
    ):
        for method, tally in scores:
            print(title, *method, tally.tolist())
            if method[0] == "alternated":
                solo = tally[:2]
                totals = solo.sum(axis=1) + solo[:, 1:].sum(axis=0)
                f1 = 2 * solo[:, 1:].diagonal() / np.maximum(1, totals)
                print("Macro F1 by second", f"{f1.mean():.1%}")


if __name__ == "__main__":
    main()
