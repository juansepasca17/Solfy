"""Banco de evaluación de Solfy (Fase D0): compara lo que sacó el motor contra una referencia.

Cada caso es una carpeta en eval/casos/<nombre>/ con:
  ref/notes.json        la "verdad": notas corregidas en el editor, o el MIDI de una canción sintética
  ref/lyrics.json       (opcional) palabras correctas con sus tiempos
  <sistema>/notes.json  salida del motor con una configuración ("base", "silabas", "turbo"...)
  <sistema>/lyrics.json (opcional)
  <sistema>/tiempo.txt  (opcional) segundos que tardó, p. ej. "212.4 gpu"

El audio NO va al repo (eval/casos/ está en .gitignore); solo este script y RESULTADOS.md.

  python scripts/eval.py eval/casos               -> tabla en pantalla
  python scripts/eval.py eval/casos --md out.md   -> tabla en Markdown para RESULTADOS.md

Métricas de notas con mir_eval.transcription (tolerancia de inicio 50 ms, altura 50 cents):
  F1-inicio (inicio + altura), F1-completo (además el fin, 20 % de la duración),
  y coincidencia por frame (cada 10 ms: ¿suena la misma nota, o silencio en ambos?).
Letra: % de palabras correctas (alineadas por orden) y error medio del inicio de palabra.
"""

from __future__ import annotations

import argparse
import difflib
import json
import re
import sys
import unicodedata
from pathlib import Path

import numpy as np

NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def note_midi(n: dict) -> float:
    if "pitch" in n:
        return float(n["pitch"])
    if "freq" in n and n["freq"]:
        return 69 + 12 * np.log2(float(n["freq"]) / 440.0)
    m = re.fullmatch(r"([A-G])([#b]?)(-?\d+)", n["note"])
    if not m:
        raise ValueError(f"nota inválida: {n}")
    acc = {"#": 1, "b": -1, "": 0}[m.group(2)]
    return 12 * (int(m.group(3)) + 1) + NAMES[m.group(1)] + acc


def load_notes(path: Path) -> tuple[np.ndarray, np.ndarray]:
    data = json.loads(path.read_text(encoding="utf-8"))
    data = [n for n in data if float(n["end"]) > float(n["start"])]
    iv = np.array([[float(n["start"]), float(n["end"])] for n in data]).reshape(-1, 2)
    hz = np.array([440.0 * 2 ** ((note_midi(n) - 69) / 12) for n in data])
    return iv, hz


def frame_match(ref_iv, ref_hz, est_iv, est_hz, hop: float = 0.01) -> float:
    end = max(ref_iv[:, 1].max() if len(ref_iv) else 0, est_iv[:, 1].max() if len(est_iv) else 0)
    n = int(np.ceil(end / hop)) + 1

    def roll(iv, hz):
        r = np.full(n, -1)
        for (s, e), f in zip(iv, hz):
            r[int(s / hop):int(e / hop)] = int(round(69 + 12 * np.log2(f / 440.0)))
        return r

    a, b = roll(ref_iv, ref_hz), roll(est_iv, est_hz)
    active = (a >= 0) | (b >= 0)
    return float((a[active] == b[active]).mean()) if active.any() else 1.0


def norm_word(w: str) -> str:
    w = unicodedata.normalize("NFD", w.lower())
    return "".join(c for c in w if c.isalnum() and unicodedata.category(c) != "Mn")


def word_error_rate(reference, hypothesis):
    """WER porcentual incluyendo inserciones, omisiones y sustituciones."""
    if not reference:
        return None
    prev = list(range(len(hypothesis) + 1))
    for i, expected in enumerate(reference, 1):
        row = [i]
        for j, heard in enumerate(hypothesis, 1):
            row.append(min(row[-1]+1, prev[j]+1, prev[j-1]+(expected != heard)))
        prev = row
    return 100 * prev[-1] / len(reference)


def lyrics_scores(ref_path: Path, est_path: Path) -> tuple[float, float | None]:
    ref = [w for w in json.loads(ref_path.read_text(encoding="utf-8")) if norm_word(w["word"])]
    est = [w for w in json.loads(est_path.read_text(encoding="utf-8")) if norm_word(w["word"])]
    sm = difflib.SequenceMatcher(a=[norm_word(w["word"]) for w in ref], b=[norm_word(w["word"]) for w in est], autojunk=False)
    errs, ok = [], 0
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            ok += 1
            errs.append(abs(float(ref[blk.a + k]["start"]) - float(est[blk.b + k]["start"])))
    return (100.0 * ok / len(ref) if ref else 0.0), (float(np.mean(errs)) if errs else None)


def lyric_tokens(path: Path):
    text = path.read_text(encoding="utf-8-sig")
    raw = text.split() if path.suffix == ".txt" else (w["word"] for w in json.loads(text))
    return [s for word in raw if (s := norm_word(word))]


def eval_case(case: Path) -> list[dict]:
    import mir_eval

    ref_notes = case / "ref" / "notes.json"
    if ref_notes.exists():
        ref_iv, ref_hz = load_notes(ref_notes)
    reference = case / "ref" / "lyrics.json"
    if not reference.exists():
        reference = case / "ref_letra.txt"
    ref_tokens = lyric_tokens(reference) if reference.exists() else []
    rows = []
    for sysdir in sorted(p for p in case.iterdir() if p.is_dir() and p.name != "ref"):
        row = {"caso": case.name, "sistema": sysdir.name}
        if ref_notes.exists() and (sysdir / "notes.json").exists():
            est_iv, est_hz = load_notes(sysdir / "notes.json")
            row.update(notas_ref=len(ref_hz), notas_est=len(est_hz))
            f_on = f_full = 0.0
            if len(ref_hz) and len(est_hz):
                _, _, f_on, _ = mir_eval.transcription.precision_recall_f1_overlap(ref_iv, ref_hz, est_iv, est_hz, offset_ratio=None)
                _, _, f_full, _ = mir_eval.transcription.precision_recall_f1_overlap(ref_iv, ref_hz, est_iv, est_hz)
            row.update(f1_inicio=100 * f_on, f1_completo=100 * f_full, frames=100 * frame_match(ref_iv, ref_hz, est_iv, est_hz))
        if (case / "ref" / "lyrics.json").exists() and (sysdir / "lyrics.json").exists():
            row["palabras_ok"], row["error_tiempo_s"] = lyrics_scores(case / "ref" / "lyrics.json", sysdir / "lyrics.json")
        if ref_tokens and (sysdir / "lyrics.json").exists():
            row["wer"] = word_error_rate(ref_tokens, lyric_tokens(sysdir / "lyrics.json"))
        if 'wer' not in row and 'f1_inicio' not in row:
            continue
        t = sysdir / "tiempo.txt"
        if t.exists():
            row["tiempo"] = t.read_text(encoding="utf-8").strip()
        rows.append(row)
    return rows


COLS = [("caso", "Caso"), ("sistema", "Sistema"), ("notas_ref", "Notas ref"), ("notas_est", "Notas est"),
        ("f1_inicio", "F1 inicio"), ("f1_completo", "F1 completo"), ("frames", "Frames %"),
        ("palabras_ok", "Palabras %"), ("wer", "WER %"), ("error_tiempo_s", "Error inicio palabra (s)"), ("tiempo", "Tiempo")]


def fmt(v) -> str:
    if v is None:
        return "—"
    if isinstance(v, float):
        return f"{v:.1f}" if abs(v) >= 1 else f"{v:.3f}"
    return str(v)


def to_markdown(rows: list[dict]) -> str:
    lines = ["| " + " | ".join(h for _, h in COLS) + " |", "|" + "---|" * len(COLS)]
    for r in rows:
        lines.append("| " + " | ".join(fmt(r.get(k)) for k, _ in COLS) + " |")
    return "\n".join(lines)


def review_words(notes, words, margin=0.15, max_lead=0.6):
    """Sin nota próxima o entrada muy anticipada. Revisar de oído antes de editar."""
    ordered = sorted(notes, key=lambda n: n["start"])
    i = 0
    result = []
    for w in sorted(words, key=lambda w: w["start"]):
        while i < len(ordered) and ordered[i]["end"] < w["start"] - margin:
            i += 1
        limit = min(w["end"] + margin, w["start"] + max_lead)
        if i == len(ordered) or ordered[i]["start"] > limit:
            result.append([w["start"], w["end"]])
    return result


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("casos", type=Path)
    ap.add_argument("--review-words", action="store_true", help="revisar una salida del motor sin revelar la letra")
    ap.add_argument("--md", type=Path, help="guardar la tabla en Markdown")
    a = ap.parse_args(argv)
    if a.review_words:
        notes, words = [json.loads((a.casos / f).read_text(encoding="utf-8")) for f in ("notes.json", "lyrics.json")]
        intervals = review_words(notes, words)
        print(json.dumps(dict(total=len(words), flagged=len(intervals), seconds=intervals)))
        return 0
    cases = sorted(p for p in a.casos.iterdir() if any((p / f).exists() for f in ('ref/notes.json', 'ref/lyrics.json', 'ref_letra.txt')))
    if not cases:
        print(f"No hay referencias de notas o letra en {a.casos}", file=sys.stderr)
        return 1
    rows = [r for c in cases for r in eval_case(c)]
    md = to_markdown(rows)
    print(md)
    if a.md:
        a.md.write_text(md + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
