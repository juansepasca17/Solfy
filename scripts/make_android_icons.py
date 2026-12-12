"""Íconos de Solfy Android (mipmap-*/ic_launcher.png) con el mismo dibujo que el ícono del PC."""

from pathlib import Path

from make_icon import png_bytes, render

ROOT = Path(__file__).resolve().parents[1]
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

for density, size in SIZES.items():
    out = ROOT / "android" / "app" / "src" / "main" / "res" / f"mipmap-{density}" / "ic_launcher.png"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(png_bytes(render(size)))
    print("ok", out.relative_to(ROOT))
