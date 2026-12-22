"""Compare CPU decoding boundaries while keeping CREPE probabilities fixed."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchcrepe

from bench_decoder import decode_pitch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
from solfy_engine.pitch import FMAX, FMIN, pitch_windows, to_mono_16k
from solfy_engine.pitch import frame_rms_db, voiced_midi
from solfy_engine.notes import segment


def synthetic():
    # A continuous phase voice with attack changes near the old batch boundaries.
    t = np.arange(24 * 16000) / 16000
    reference = np.select([t < 5.12, t < 10.24, t < 15.36, t < 20.16],
                          [220, 293.66, 196, 261.63], default=329.63)
    reference *= 2 ** ((30 * np.sin(2 * np.pi * 5.5 * t)) / 1200)
    glide = (t >= 14.8) & (t < 15.36)
    reference[glide] *= 2 ** (200 * (t[glide] - 14.8) / 0.56 / 1200)
    phase = np.cumsum(reference) * (2 * np.pi / 16000)
    voice = 0.4 * sum(np.sin(k * phase) / k for k in range(1, 6))
    silent = ((t >= 7) & (t < 8)) | ((t >= 18) & (t < 19.25))
    voice[silent] = 0
    reference[silent] = 0
    leakage = 0.025 * np.sin(2 * np.pi * 123.47 * t)
    noise = np.random.default_rng(73).normal(0, 0.01, len(t))
    return (voice + leakage + noise).astype(np.float32), reference[::160]


def centered_viterbi(logits):
    bins, _ = torchcrepe.decode.viterbi(logits)
    return bins, torchcrepe.convert.cents_to_frequency(1997.3794084376191 + 20 * bins)


def infer_cpu(frames):
    return torchcrepe.core.infer(frames, "full", "cpu")


@torch.inference_mode()
def compare(audio, reference=None, score=None, inference=infer_cpu):
    paths = {label: [] for label in ("batch", "block", "weighted")}
    boundaries = []
    frame = 0
    for chunk, keep, _ in pitch_windows(audio):
        batches = [
            inference(x).T.unsqueeze(0)
            for x in torchcrepe.core.preprocess(torch.from_numpy(chunk)[None], 16000, 160, 512, "cpu", True)
        ]
        def decode(parts, decoder):
            return np.concatenate([
                torch.stack(torchcrepe.core.postprocess(
                    p.clone(), FMIN, FMAX, decoder, return_periodicity=True
                ))[:, 0].numpy() for p in parts
            ], axis=1)[:, keep]

        full = [torch.cat(batches, dim=2)]
        paths["batch"].append(decode(batches, centered_viterbi))
        paths["block"].append(decode(full, centered_viterbi))
        paths["weighted"].append(decode(full, decode_pitch))
        boundaries.extend(frame + i - keep.start for i in range(512, keep.stop, 512) if i >= keep.start)
        frame += keep.stop - keep.start

    paths = {name: np.concatenate(parts, axis=1) for name, parts in paths.items()}
    near = np.zeros(frame, dtype=bool)
    for p in boundaries:
        near[max(0, p - 10):p + 10] = True
    report = {}
    for band, mask in (("all", np.ones(frame, dtype=bool)), ("near_batch", near), ("away", ~near)):
        anchored = mask & (paths["batch"][1] >= 0.35) & (paths["block"][1] >= 0.35)
        delta = np.abs(1200 * np.log2(paths["batch"][0, anchored] / paths["block"][0, anchored]))
        report[band] = {"frames": int(mask.sum()), "joint_voiced": len(delta),
                        "different_bins": int((delta > 5).sum()), "over_50c": int((delta > 50).sum())}
        if reference is None:
            continue
        # The final frame can be centered just past the last input sample.
        ref = np.pad(reference, (0, max(0, frame - len(reference))))[:frame]
        voiced = mask & (ref > 0)
        silent = mask & (ref == 0)
        for name, (f, confidence) in paths.items():
            cents = abs(1200 * np.log2(f[voiced] / ref[voiced]))
            detected = confidence >= 0.35
            report[band][name] = {
                "rpa_pct": round(100 * np.mean((cents <= 50) & detected[voiced]), 3) if voiced.any() else None,
                "voicing_false_alarm_pct": round(100 * np.mean(detected[silent]), 3) if silent.any() else None,
            }
    if score is not None:
        import mir_eval

        intervals, pitches = score
        reference_hz = 440 * np.exp2((pitches - 69) / 12)
        rms_db = frame_rms_db(audio, frame)
        results = {}
        for name, (frequency, confidence) in paths.items():
            notes = segment(voiced_midi(frequency, confidence, rms_db), 0.01)
            est_intervals = np.asarray([(n.start, n.end) for n in notes]).reshape(-1, 2)
            est_hz = 440 * np.exp2((np.asarray([n.pitch for n in notes]) - 69) / 12)
            _, _, f1, _ = mir_eval.transcription.precision_recall_f1_overlap(
                intervals, reference_hz, est_intervals, est_hz,
                onset_tolerance=0.05, pitch_tolerance=50, offset_ratio=None,
            )
            results[name] = {"onset_pitch_f1": round(100 * f1, 3)}
        report["annotations"] = results
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stems", nargs="*", type=Path, help="already separated vocals")
    parser.add_argument("--seconds", default=24, type=float)
    parser.add_argument("--start", default=0, type=float)
    parser.add_argument("--csd", type=Path, help="local folder with matching CSD WAV and CSV files")
    parser.add_argument("--directml", action="store_true", help="reuse DirectML inference for all decoders")
    args = parser.parse_args()
    torch.set_num_threads(4)
    inference = infer_cpu
    if args.directml:
        from solfy_engine.backends.onnx_dml import make_session

        session = make_session(Path(__file__).resolve().parents[1] / "models/onnx/crepe_full.onnx")

        def inference(frames):
            return torch.from_numpy(session.run(None, {"frames": frames.numpy()})[0])

    data = {"synthetic": compare(*synthetic(), inference=inference)}
    for stem in args.stems:
        with sf.SoundFile(stem) as source:
            source.seek(int(args.start * source.samplerate))
            audio = source.read(int(args.seconds * source.samplerate), dtype="float32", always_2d=True)
            data[str(stem.parent.name)] = compare(to_mono_16k(audio.T, source.samplerate), inference=inference)
    if args.csd:
        for stem in sorted(args.csd.glob("*.wav")):
            annotation = np.loadtxt(stem.with_suffix(".csv"), delimiter=",", skiprows=1, usecols=(0, 1, 2), ndmin=2)
            with sf.SoundFile(stem) as source:
                rate = source.samplerate
                end = min(source.frames, round(args.seconds * rate))
                audio = source.read(end, dtype="float32", always_2d=True)
            cutoff = end / rate
            annotation = annotation[annotation[:, 0] < cutoff]
            annotation[:, 1] = np.minimum(annotation[:, 1], cutoff)
            mono = to_mono_16k(audio.T, rate)
            # Measure central score pitch separately from the note attacks and releases.
            times = np.arange(len(mono) // 160 + 1) * 0.01
            reference = np.zeros(len(times))
            for start, end, midi in annotation:
                margin = min(0.05, (end - start) / 4)
                reference[(times >= start + margin) & (times < end - margin)] = 440 * 2 ** ((midi - 69) / 12)
            data[stem.stem] = compare(mono, reference, (annotation[:, :2], annotation[:, 2]), inference=inference)
            print(f"Evaluado {stem.stem}", file=sys.stderr, flush=True)
    print(json.dumps(data, indent=2))
