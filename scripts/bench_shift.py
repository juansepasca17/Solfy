"""Mide la respuesta al acelerar una voz en razón 16/15, sin referencia anotada."""
import sys
import numpy as np
import soundfile as sf
import torch
import torchcrepe
from scipy.signal import resample_poly
from bench_decoder import decode_pitch
from solfy_engine.pitch import to_mono_16k


@torch.inference_mode()
def infer(audio, hop):
    frames = torchcrepe.core.preprocess(torch.from_numpy(audio)[None], 16000, hop, 128, "cpu", True)
    return torch.cat([torchcrepe.core.infer(f, "full", "cpu") for f in frames]).T.unsqueeze(0)


def compare(filename, start):
    with sf.SoundFile(filename) as song:
        song.seek(start * song.samplerate)
        x = to_mono_16k(song.read(10 * song.samplerate, dtype="float32").T, song.samplerate)
    # Los centros de los cuadros coinciden al reducir el paso en la misma proporción.
    a = infer(x, 160)
    b = infer(resample_poly(x, 15, 16), 150)
    for decoder in (torchcrepe.decode.viterbi, decode_pitch):
        def decode(probs):
            return torchcrepe.core.postprocess(probs.clone(), 65, 1100, decoder, return_periodicity=True)
        f, p = decode(a)
        g, q = decode(b)
        valid = (p >= 0.35) & (q >= 0.35)
        err = abs(1200 * torch.log2(g[valid] / f[valid] * (15 / 16))).numpy()
        print(decoder.__name__, len(err), "median/p95", np.percentile(err, [50, 95]) if len(err) else None)


if __name__ == "__main__":
    np.random.seed(17)
    torch.set_num_threads(3)
    compare(sys.argv[1], int(sys.argv[2]))
