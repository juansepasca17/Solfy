"""Compara decodificadores sobre la MISMA salida CREPE, sin guardar audio."""
import sys
from pathlib import Path

import numpy as np
import torch
import torchcrepe

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "engine"))
def decode_pitch(probabilities):
    """Conserva el camino Viterbi y refina la frecuencia sin el dither aleatorio."""
    import torch
    import torchcrepe

    bins, _ = torchcrepe.decode.viterbi(probabilities)
    offsets = torch.arange(-4, 5, device=bins.device)
    neighbors = bins.unsqueeze(-1) + offsets
    valid = (neighbors >= 0) & (neighbors < probabilities.shape[1])
    indices = neighbors.clamp(0, probabilities.shape[1] - 1)
    weights = probabilities.transpose(1, 2).gather(2, indices)
    weights = weights.masked_fill(~valid | ~torch.isfinite(weights), 0).clamp_min(0)
    delta = (weights * offsets).sum(-1) / weights.sum(-1).clamp_min(1e-8)
    # Centro de la primera celda en cents sobre 10 Hz, de torchcrepe.convert.
    cents = 1997.3794084376191 + torchcrepe.CENTS_PER_BIN * (bins + delta)
    return bins, torchcrepe.convert.cents_to_frequency(cents)


def compare(signal, reference=None):
    with torch.inference_mode():
        frames = torchcrepe.core.preprocess(torch.from_numpy(signal)[None], 16000, 160, 128, "cpu", True)
        probs = torch.cat([torchcrepe.core.infer(f, "full", "cpu") for f in frames])
        probs = probs.T.unsqueeze(0)
        for decoder in [torchcrepe.decode.viterbi, decode_pitch]:
            values = []
            for _ in range(2):
                f, confidence = torchcrepe.core.postprocess(probs.clone(), 65, 1100, decoder, return_periodicity=True)
                valid = confidence[0].numpy() >= 0.35
                values.append(f[0].numpy())
            if reference is not None:
                valid &= reference > 0
            diff = 1200 * np.log2(values[0][valid] / values[1][valid])
            print(decoder.__name__, "frames", len(diff), "repeat_MAE", np.mean(abs(diff)))
            if reference is not None:
                err = 1200 * np.log2(values[0][valid] / reference[valid])
                print("median/p95 cents", np.percentile(abs(err), [50, 95]))


if __name__ == "__main__":
    np.random.seed(17)
    torch.set_num_threads(4)
    t = np.arange(16000) / 16000
    notes = [100, 130.81, 196, 220, 293.66, 349.23, 440, 523.25, 659.25, 800]
    audio = np.concatenate([sum(np.sin(2*np.pi*k*f*t)/k for k in range(1, 6)) for f in notes])
    ref = np.append(np.repeat(notes, 100), 0)
    ref[np.arange(len(ref)) % 100 < 10] = 0
    ref[np.arange(len(ref)) % 100 > 90] = 0
    compare(audio.astype(np.float32), ref)
    if len(sys.argv) > 1:
        import soundfile as sf
        from solfy_engine.pitch import to_mono_16k
        with sf.SoundFile(sys.argv[1]) as song:
            song.seek(30 * song.samplerate)
            compare(to_mono_16k(song.read(10 * song.samplerate, dtype="float32").T, song.samplerate))
