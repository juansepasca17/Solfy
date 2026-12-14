"""Descarga los modelos que se empaquetan dentro del instalador (se corre en la build, nunca en la app).

  python scripts/fetch_models.py [--out models] [--no-lyrics]   -> Demucs (+ Whisper small con --small)
  python scripts/fetch_models.py --out models --turbo            -> Whisper large-v3-turbo en int8

- Demucs htdemucs (separación de voz), verificado por el prefijo SHA256 del nombre de archivo.
- Letra: Whisper large-v3-turbo (OpenAI, MIT) convertido a CTranslate2 int8 (~800 MB). Ganó en
  eval/RESULTADOS.md (Gitana: 11.6 % de error por palabra contra 16.7 % de small). La conversión
  necesita torch + transformers + ctranslate2; en la build se hace en un entorno aparte.
- faster-whisper small (el modelo anterior; solo con --small, para comparar).
Los pesos de CREPE vienen dentro del paquete `torchcrepe`.
"""

import argparse
import hashlib
import shutil
import sys
import urllib.request
from pathlib import Path

DEMUCS_URL = "https://dl.fbaipublicfiles.com/demucs/hybrid_transformer/955717e8-8726e21a.th"
WHISPER_REPO = "Systran/faster-whisper-small"
TURBO_REPO = "openai/whisper-large-v3-turbo"
TURBO_REVISION = "41f01f3fe87f28c78e2fbf8b568835947dd65ed9"  # fijada: la build siempre convierte los mismos pesos


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_demucs(out: Path) -> None:
    dest_dir = out / "demucs"
    dest_dir.mkdir(parents=True, exist_ok=True)
    name = DEMUCS_URL.rsplit("/", 1)[1]
    dest = dest_dir / name
    if not dest.exists():
        print(f"Descargando {name} ...")
        tmp = dest.with_suffix(".part")
        with urllib.request.urlopen(DEMUCS_URL) as r, tmp.open("wb") as f:
            shutil.copyfileobj(r, f)
        tmp.replace(dest)
    expected = name.split("-")[1].split(".")[0]
    if not sha256(dest).startswith(expected):
        dest.unlink()
        sys.exit(f"Checksum inválido para {name}")

    import demucs

    yaml_src = Path(demucs.__file__).parent / "remote" / "htdemucs.yaml"
    shutil.copy(yaml_src, dest_dir / "htdemucs.yaml")
    print("Demucs OK")


def fetch_whisper(out: Path) -> None:
    from huggingface_hub import snapshot_download

    dest = out / "whisper-small"
    snapshot_download(WHISPER_REPO, local_dir=str(dest), allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*", "preprocessor_config.json"])
    print("Whisper small OK")


def fetch_whisper_turbo(out: Path) -> None:
    from ctranslate2.converters import TransformersConverter

    dest = out / "whisper-turbo"
    if (dest / "model.bin").exists():
        print("Whisper turbo ya está")
        return
    conv = TransformersConverter(TURBO_REPO, revision=TURBO_REVISION, copy_files=["tokenizer.json", "preprocessor_config.json"])
    conv.convert(str(dest), quantization="int8", force=True)
    print("Whisper large-v3-turbo (int8) OK")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "models"))
    ap.add_argument("--no-lyrics", action="store_true", help="(sin efecto en Demucs) no bajar Whisper small")
    ap.add_argument("--small", action="store_true", help="bajar también Whisper small")
    ap.add_argument("--turbo", action="store_true", help="solo convertir Whisper turbo a int8")
    args = ap.parse_args()
    out = Path(args.out)
    if args.turbo:
        fetch_whisper_turbo(out)
        return
    fetch_demucs(out)
    if args.small and not args.no_lyrics:
        fetch_whisper(out)


if __name__ == "__main__":
    main()
