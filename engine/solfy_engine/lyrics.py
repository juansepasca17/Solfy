"""Letra opcional: faster-whisper local sobre la voz separada, con tiempos por palabra."""

from pathlib import Path
from typing import Callable

import numpy as np

# "turbo" (large-v3-turbo int8: ganó en eval/RESULTADOS.md) o "small" (el anterior). Si el elegido
# no está instalado se usa el otro, así una instalación vieja o de desarrollo sigue funcionando.
MODEL = "turbo"
MODEL_DIRS = {"small": "whisper-small", "turbo": "whisper-turbo"}


def transcribe(vocals16k: np.ndarray, models_dir: Path, duration: float, report: Callable[[float], None],
               *, cpu_threads: int = 0) -> list[dict]:
    from faster_whisper import WhisperModel

    model_dir = models_dir / MODEL_DIRS[MODEL]
    if not (model_dir / "model.bin").is_file():
        other = models_dir / MODEL_DIRS["small" if MODEL == "turbo" else "turbo"]
        if not (other / "model.bin").is_file():
            raise FileNotFoundError("El modelo de letra no está instalado")
        model_dir = other
    model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", local_files_only=True, cpu_threads=cpu_threads)
    segments, _info = model.transcribe(
        vocals16k.astype(np.float32),
        word_timestamps=True,
        vad_filter=True,
        condition_on_previous_text=False,
        beam_size=5,
    )
    words: list[dict] = []
    for seg in segments:
        for w in seg.words or []:
            text = w.word.strip()
            if text:
                words.append({"word": text, "start": round(w.start, 3), "end": round(w.end, 3)})
        if duration > 0:
            report(min(1.0, seg.end / duration))
    report(1.0)
    return words
