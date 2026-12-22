import importlib.util
import json
from pathlib import Path

import pytest

mir_eval = pytest.importorskip("mir_eval")
spec = importlib.util.spec_from_file_location("solfy_eval", Path(__file__).resolve().parents[2] / "scripts" / "eval.py")
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)


def _w(p: Path, data):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data), encoding="utf-8")


def test_eval_perfect_and_merged(tmp_path):
    ref = [{"note": "C4", "start": 0.0, "end": 0.5}, {"note": "C4", "start": 0.5, "end": 1.0}, {"note": "E4", "start": 1.0, "end": 2.0}]
    case = tmp_path / "sintetica"
    _w(case / "ref" / "notes.json", ref)
    _w(case / "igual" / "notes.json", ref)
    _w(case / "fundida" / "notes.json", [{"note": "C4", "start": 0.0, "end": 1.0}, {"note": "E4", "start": 1.0, "end": 2.0}])
    _w(case / "ref" / "lyrics.json", [{"word": "Gitana", "start": 0.0}, {"word": "mía", "start": 1.0}])
    _w(case / "igual" / "lyrics.json", [{"word": "gitana", "start": 0.1}, {"word": "mia", "start": 1.0}])
    rows = {r["sistema"]: r for r in ev.eval_case(case)}
    assert rows["igual"]["f1_inicio"] == pytest.approx(100)
    assert rows["igual"]["frames"] == pytest.approx(100)
    assert rows["igual"]["palabras_ok"] == pytest.approx(100)
    assert rows["igual"]["wer"] == 0
    assert rows["igual"]["error_tiempo_s"] == pytest.approx(0.05)
    # fundir dos sílabas en una nota baja el F1 de inicios, aunque los frames sigan iguales
    assert rows["fundida"]["f1_inicio"] < 90
    assert rows["fundida"]["frames"] == pytest.approx(100)
    assert "| Caso |" in ev.to_markdown(list(rows.values()))


def test_note_midi_parsing():
    assert ev.note_midi({"note": "A4"}) == 69
    assert ev.note_midi({"note": "C#4"}) == 61
    assert ev.note_midi({"note": "Bb3"}) == 58


def test_wer():
    assert ev.word_error_rate([], ["x"]) is None
    assert ev.word_error_rate(["a", "b"], ["a"]) == 50
    assert ev.word_error_rate(["a", "b"], ["a", "c"]) == 50
    assert ev.word_error_rate(["a"], ["a", "b", "c"]) == 200


def test_lyrics_only(tmp_path):
    (tmp_path / "ref_letra.txt").write_text("¡Sí! sol", encoding="utf8")
    _w(tmp_path / "turbo" / "lyrics.json", [{"word": "si"}, {"word": "luna"}])
    assert ev.eval_case(tmp_path) == [{"caso": tmp_path.name, "sistema": "turbo", "wer": 50}]


def test_review_words_preserves_text_and_only_reports_times():
    words = [{"word": "c", "start": 3, "end": 4}, {"word": "a", "start": 0, "end": 1},
             {"word": "b", "start": 1.9, "end": 2}]
    assert ev.review_words([{"start": 2.1, "end": 2.5}], words) == [[0, 1], [3, 4]]
    assert words[0]["word"] == "c"
    assert ev.review_words([], []) == []
    assert ev.review_words([{"start": 3.9, "end": 5}], words[:1]) == [[3, 4]]
