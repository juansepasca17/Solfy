"""Curva de tono de la voz separada con CREPE (monofónico, frame a frame)."""

from typing import Callable

import numpy as np

CREPE_SR = 16000
HOP_SECONDS = 0.01
FMIN = 65.0  # ~C2
FMAX = 1100.0  # ~C#6


def pitch_windows(audio: np.ndarray):
    """Bloques de 20 s con contexto real a ambos lados, sin duplicar frames.

    CREPE necesita 512 muestras por lado. Dejamos además contexto al
    decodificador Viterbi para que no reinicie una nota en plena sílaba.
    """
    hop = int(CREPE_SR * HOP_SECONDS)
    if len(audio) < hop:
        return
    frames = len(audio) // hop + 1
    block = 20 * CREPE_SR // hop
    margin = 16
    for first in range(0, frames, block):
        stop = min(first + block, frames)
        left = max(0, first - margin)
        chunk = audio[left * hop : (stop + margin) * hop]
        yield chunk, slice(first - left, stop - left), stop / frames


def to_mono_16k(audio: np.ndarray, sr: int) -> np.ndarray:
    import librosa

    mono = audio.mean(axis=0) if audio.ndim == 2 else audio
    return librosa.resample(mono.astype(np.float32), orig_sr=sr, target_sr=CREPE_SR, res_type="soxr_hq")


def frame_rms_db(mono16k: np.ndarray, n_frames: int) -> np.ndarray:
    """Energía por frame (dB relativos al máximo) alineada con los frames de CREPE."""
    hop = int(CREPE_SR * HOP_SECONDS)
    win = hop * 4
    padded = np.pad(mono16k, (win // 2, win // 2))
    if not n_frames:
        return np.empty(0, dtype=np.float32)
    rms = np.empty(n_frames, dtype=np.float32)
    windows = np.lib.stride_tricks.sliding_window_view(padded, win)[::hop][:n_frames]
    # Limitar la matriz temporal incluso para una pista de 15 minutos.
    for i in range(0, len(windows), 1024):
        group = windows[i : i + 1024]
        rms[i : i + len(group)] = np.sqrt(np.mean(group * group, axis=1))
    for i in range(len(windows), n_frames):
        seg = padded[i * hop : i * hop + win]
        rms[i] = np.sqrt(np.mean(seg * seg)) if len(seg) else 0.0
    db = 20 * np.log10(rms + 1e-9)
    return db - db.max()


def track(mono16k: np.ndarray, report: Callable[[float], None], model: str = "full") -> tuple[np.ndarray, np.ndarray]:
    """Devuelve (freq_hz, periodicity) por frame de 10 ms. Procesa por bloques para reportar avance."""
    import torch
    import torchcrepe

    hop = int(CREPE_SR * HOP_SECONDS)
    freqs, periods = [], []
    for chunk, keep, progress in pitch_windows(mono16k):
        with torch.inference_mode():
            f, p = torchcrepe.predict(
                torch.from_numpy(chunk)[None],
                CREPE_SR,
                hop,
                FMIN,
                FMAX,
                model,
                decoder=torchcrepe.decode.viterbi,
                return_periodicity=True,
                batch_size=512,
                device="cpu",
                pad=True,
            )
        freqs.append(f[0].numpy()[keep])
        periods.append(p[0].numpy()[keep])
        report(progress)
    freq = np.concatenate(freqs) if freqs else np.zeros(0, np.float32)
    period = np.concatenate(periods) if periods else np.zeros(0, np.float32)
    return freq.astype(np.float32), period.astype(np.float32)


def vocal_onsets(mono16k: np.ndarray, delta: float = 0.08) -> np.ndarray:
    """Ataques de la voz (inicio de sílabas), en segundos.

    Flujo espectral con máximo en frecuencia (max_size=3) para que el vibrato no cuente como ataque.
    """
    import librosa

    hop = int(CREPE_SR * HOP_SECONDS)
    env = librosa.onset.onset_strength(y=mono16k.astype(np.float32), sr=CREPE_SR, hop_length=hop, lag=2, max_size=3)
    frames = librosa.onset.onset_detect(onset_envelope=env, sr=CREPE_SR, hop_length=hop, delta=delta, wait=6, backtrack=False)
    return librosa.frames_to_time(frames, sr=CREPE_SR, hop_length=hop)


def voiced_midi(freq: np.ndarray, periodicity: np.ndarray, rms_db: np.ndarray, min_periodicity: float = 0.35, min_db: float = -40.0) -> np.ndarray:
    """Convierte a MIDI flotante; NaN donde no hay voz confiable."""
    from scipy.ndimage import median_filter

    per = median_filter(periodicity, size=3, mode="nearest")
    midi = 69 + 12 * np.log2(np.maximum(freq, 1e-6) / 440.0)
    ok = (per >= min_periodicity) & (rms_db >= min_db) & (freq > FMIN) & (freq < FMAX)
    return np.where(ok, midi, np.nan).astype(np.float64)
