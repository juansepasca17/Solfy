"""Decodificación local y escritura de las pistas separadas."""

from pathlib import Path

import numpy as np
import soundfile as sf

MAX_BYTES = 60 * 1024 * 1024
MAX_LOSSLESS_BYTES = 256 * 1024 * 1024
MAX_SECONDS = 15 * 60
CONTAINERS = {
    ".opus": ("ogg", {"opus"}),
    ".ogg": ("ogg", {"opus", "vorbis"}),
    ".m4a": ("mov", {"aac", "alac"}),
    ".flac": ("flac", {"flac"}),
    ".wav": ("wav", {"pcm_u8", "pcm_s16le", "pcm_s24le", "pcm_s32le", "pcm_f32le", "pcm_f64le"}),
}


class InputError(ValueError):
    """La entrada no se puede decodificar dentro de los límites."""


def _looks_like_mp3(head: bytes) -> bool:
    if head[:3] == b"ID3":
        return True
    # MPEG audio frame sync: 11 bits en 1, layer III (bits 01)
    return len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0 and (head[1] & 0x06) == 0x02


def validate_mp3(path: Path) -> None:
    if path.suffix.lower() != ".mp3":
        raise InputError("Solo se aceptan archivos .mp3")
    if not path.is_file():
        raise InputError("El archivo no existe")
    size = path.stat().st_size
    if size == 0 or size > MAX_BYTES:
        raise InputError(f"El MP3 debe pesar entre 1 byte y {MAX_BYTES // (1024 * 1024)} MB")
    with path.open("rb") as f:
        head = f.read(4)
    if not _looks_like_mp3(head):
        raise InputError("El archivo no parece un MP3 válido")


def load_mp3(path: Path) -> tuple[np.ndarray, int]:
    """Devuelve (audio float32 [canales, muestras], sample_rate). Siempre estéreo."""
    validate_mp3(path)
    try:
        info = sf.info(str(path))
    except Exception as exc:  # libsndfile no pudo abrirlo
        raise InputError(f"No se pudo decodificar el MP3: {exc}") from exc
    if info.duration > MAX_SECONDS:
        raise InputError(f"La canción dura más de {MAX_SECONDS // 60} minutos")
    data, sr = sf.read(str(path), dtype="float32", always_2d=True)
    audio = data.T
    if audio.shape[0] == 1:
        audio = np.repeat(audio, 2, axis=0)
    elif audio.shape[0] > 2:
        audio = audio[:2]
    return np.ascontiguousarray(audio), sr


def _local_audio_only(*_args):
    raise OSError("No se admiten referencias a otros archivos")


def load_audio(path: Path) -> tuple[np.ndarray, int]:
    """Acepta exclusivamente contenedores de audio y códecs conocidos."""
    suffix = path.suffix.lower()
    if suffix == ".mp3":
        return load_mp3(path)
    if suffix not in CONTAINERS:
        raise InputError("Formato no compatible. Usa MP3, M4A, Opus, Ogg, WAV o FLAC.")
    if not path.is_file():
        raise InputError("El archivo no existe")
    limit = MAX_LOSSLESS_BYTES if suffix in {".wav", ".flac"} else MAX_BYTES
    if not 0 < path.stat().st_size <= limit:
        raise InputError(f"El archivo debe pesar entre 1 byte y {limit // 2**20} MB")

    import av

    demuxer, codecs = CONTAINERS[suffix]
    try:
        with path.open("rb") as file, av.open(
            file, format=demuxer, io_open=_local_audio_only,
            options={"protocol_whitelist": "pipe", "enable_drefs": "0", "use_absolute_path": "0"},
        ) as container:
            if len(container.streams.audio) != 1:
                raise InputError("Se requiere una sola pista de audio")
            if any(not (stream.disposition & stream.disposition.attached_pic) for stream in container.streams.video):
                raise InputError("Se requiere un archivo de audio sin video")
            stream = container.streams.audio[0]
            if stream.codec_context.name not in codecs:
                raise InputError("La extensión y el códec de audio no coinciden")
            if stream.codec_context.channels not in (1, 2):
                raise InputError("Se admite audio mono o estéreo")
            if not 8000 <= stream.rate <= 192000:
                raise InputError("Frecuencia de muestreo fuera del intervalo de 8 a 192 kHz")
            sample_rate = min(stream.rate, 48000)
            duration = None if stream.duration is None else float(stream.duration * stream.time_base)
            if duration is not None and duration > MAX_SECONDS:
                raise InputError(f"La canción dura más de {MAX_SECONDS // 60} minutos")
            return _decode_stereo(container, stream, sample_rate, duration, av), sample_rate
    except (av.error.FFmpegError, OSError) as exc:
        raise InputError("No se pudo decodificar el archivo. Puede estar dañado o protegido.") from exc


def _decode_stereo(container, stream, sample_rate, duration, av) -> np.ndarray:
    resampler = av.AudioResampler(format="fltp", layout=stream.layout, rate=sample_rate)
    cap = MAX_SECONDS * sample_rate
    audio = np.empty((2, min(cap, int(sample_rate * ((duration or 10) + 0.1)))), dtype=np.float32)
    length = 0

    def store(frame):
        nonlocal audio, length
        end = length + frame.samples
        if end > cap:
            raise InputError(f"La canción dura más de {MAX_SECONDS // 60} minutos")
        if end > audio.shape[1]:
            expanded = np.empty((2, min(cap, max(end, audio.shape[1] * 2))), dtype=np.float32)
            expanded[:, :length] = audio[:, :length]
            audio = expanded
        data = frame.to_ndarray()
        if not np.isfinite(data).all():
            raise InputError("El archivo contiene muestras de audio no válidas")
        audio[:, length:end] = data
        length = end

    for frame in container.decode(stream):
        for converted in resampler.resample(frame):
            store(converted)
    for converted in resampler.resample(None):
        store(converted)
    if length == 0:
        raise InputError("El archivo no contiene muestras de audio")
    return audio[:, :length]


def write_ogg(path: Path, audio: np.ndarray, sr: int, report=None) -> None:
    """Escribe [canales, muestras] como OGG Vorbis, por bloques (libsndfile falla con bloques enormes)."""
    block = 1 << 15
    channels, length = audio.shape
    # Limitar las copias temporales al bloque actual, incluso con pistas largas.
    with sf.SoundFile(str(path), "w", samplerate=sr, channels=channels, format="OGG", subtype="VORBIS") as f:
        for i in range(0, length, block):
            frames = np.clip(audio[:, i : i + block].T, -1.0, 1.0)
            f.write(np.ascontiguousarray(frames, dtype=np.float32))
            if report and (i // block) % 40 == 0:
                report(min(1.0, (i + block) / length))
    if report:
        report(1.0)
