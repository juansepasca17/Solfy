"""Audición local de cinco segundos de voz y de sus notas con tono puro."""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf


def render(folder, start, output):
    with sf.SoundFile(folder / "vocals.ogg") as source:
        rate = source.samplerate
        if start < 0 or start >= source.frames / rate:
            raise ValueError("El inicio está fuera de la canción")
        source.seek(round(start * rate))
        voice = source.read(5 * rate, always_2d=True).mean(axis=1)
    guide = np.zeros_like(voice)
    for note in json.loads((folder / "notes.json").read_text(encoding="utf-8")):
        a = max(0, round((note["start"] - start) * rate))
        b = min(len(guide), round((note["end"] - start) * rate))
        if b <= a:
            continue
        t = np.arange(b - a) / rate
        envelope = np.minimum(1, np.minimum(t, t[::-1]) * 100)
        guide[a:b] = np.sin(2 * np.pi * note["freq"] * t) * envelope
        print(note["note"], note["start"], note["end"])
    clip = np.concatenate((voice / max(0.01, np.max(abs(voice))), np.zeros(rate // 3), guide * 0.4))
    with output.open("xb") as stream:
        sf.write(stream, clip, rate, format="WAV")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("start", type=float, help="Segundo inicial")
    parser.add_argument("output", type=Path, help="WAV nuevo en una carpeta privada")
    args = parser.parse_args()
    render(args.folder, args.start, args.output)
