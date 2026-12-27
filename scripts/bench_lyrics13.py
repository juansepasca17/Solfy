"""Compare text-conditioned note attacks offline on cached pitch curves."""

import argparse
import csv
from difflib import SequenceMatcher
import json
from pathlib import Path
import re
import time
import unicodedata

import numpy as np

from bench_notes13 import ROOT, measure, estimate_offset_cents, segment, rearticulate, refine_attacks


def normalize(word):
    return "".join(c for c in unicodedata.normalize("NFKC", word).casefold() if c.isalnum())


def tokens(text):
    return [word for word in re.findall(r"[^\W_]+(?:['’\-][^\W_]+)*", text) if normalize(word)]


def anchored_phrases(reference, recognized):
    """Bracket uncertain text with exact matches in the same continuous phrase."""
    left = [normalize(word) for word in reference]
    right = [normalize(word["word"]) for word in recognized]
    if not left or not right:
        return
    blocks = SequenceMatcher(None, left, right, autojunk=False).get_matching_blocks()
    pairs = [(i + offset, j + offset) for i, j, size in blocks for offset in range(size)]
    group = []
    for i, j in pairs:
        if group:
            last_i, last_j = group[-1]
            if (i - last_i > 2 or j - last_j > 2 or
                    recognized[j]["start"] - recognized[last_j]["end"] > 0.65 or
                    recognized[j]["end"] - recognized[group[0][1]]["start"] > 6):
                yield group
                group = []
        group.append((i, j))
    if group:
        yield group


def confirmed_phrases(reference, recognized):
    for anchors in anchored_phrases(reference, recognized):
        if len(anchors) < 3:
            continue
        first_i, first_j = anchors[0]
        last_i, last_j = anchors[-1]
        if len(anchors) >= 0.75 * max(last_i - first_i + 1, last_j - first_j + 1):
            yield anchors


def align_reference(model, audio, language, text, recognized):
    from faster_whisper.tokenizer import Tokenizer

    reference = tokens(text)
    tokenizer = Tokenizer(model.hf_tokenizer, model.model.is_multilingual, task="transcribe", language=language)
    guided = []
    for anchors in confirmed_phrases(reference, recognized):
        first_i, first_j = anchors[0]
        last_i, last_j = anchors[-1]
        start = max(0, round((recognized[first_j]["start"] - 0.18) * 16000))
        end = round((recognized[last_j]["end"] + 0.18) * 16000)
        clip = audio[start:end]
        if len(clip) < 16000 or len(clip) > 7 * 16000:
            continue
        features = model.feature_extractor(clip, padding=0)
        frame_count = features.shape[-1]
        features = np.pad(features, ((0, 0), (0, model.feature_extractor.nb_max_frames - frame_count)))
        phrase = reference[first_i:last_i + 1]
        aligned, = model.find_alignment(
            tokenizer, [tokenizer.encode(" " + " ".join(phrase))], model.encode(features), frame_count
        )
        if [normalize(word["word"]) for word in aligned] != list(map(normalize, phrase)):
            continue
        known = dict(anchors)
        # The edges of forced alignment may absorb the left or right padding.
        for index, word in enumerate(aligned[1:-1], 1):
            at = start / 16000 + word["start"]
            finish = start / 16000 + word["end"]
            if word["probability"] < 0.45 or not 0.08 <= finish - at <= 1.6:
                continue
            original = known.get(first_i + index)
            if original is not None and abs(at - recognized[original]["start"]) > 0.15:
                continue
            guided.append({"word": phrase[index], "start": at, "end": finish})
    return guided


def extract_words(file, source, model, output):
    import soundfile as sf
    from solfy_engine.pitch import to_mono_16k

    a, b, name = file.stem.split("-", 2)
    duration = int(b) - int(a)
    with sf.SoundFile(source / (name + ".wav")) as stream:
        stream.seek(int(a) * stream.samplerate)
        samples = stream.read(duration * stream.samplerate, dtype="float32", always_2d=True)
        audio = to_mono_16k(samples.T, stream.samplerate)
    before = time.monotonic()
    segments, info = model.transcribe(audio, word_timestamps=True, vad_filter=True,
                                      condition_on_previous_text=False, beam_size=5)
    recognized = [{"word": word.word.strip(), "start": word.start, "end": word.end}
                  for seg in segments for word in seg.words or []
                  if normalize(word.word) and word.end > word.start]
    decoded = time.monotonic()
    reference = (source / (name + ".txt")).read_text(encoding="utf-8-sig")
    guided = align_reference(model, audio, info.language, reference, recognized)
    data = {"recognized": recognized, "guided": guided, "seconds": [decoded - before, time.monotonic() - decoded]}
    output.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print(file.stem, "pistas Whisper/letra", len(recognized), len(guided), flush=True)


def reference_word_starts(source, name, start, end):
    """Score Korean word starts where the TXT has one Hangul block per note label."""
    with (source / (name + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        syllables = list(csv.DictReader(stream))
    text = (source / (name + ".txt")).read_text(encoding="utf-8-sig")
    words = list(map(normalize, tokens(text)))
    letters = "".join(words)
    # English annotations contain phonemes. A shared grapheme substring would
    # not establish a word boundary there. Neither dataset feeds the detector.
    if len(letters) != len(syllables) or not all("가" <= c <= "힣" for c in letters):
        return
    pos = 0
    for word in words:
        at = float(syllables[pos]["start"])
        if start <= at < end:
            yield word, at - start
        pos += len(word)


def word_errors(reference, automatic, lyrics):
    """Compare on identical words and only where the annotation gives a unique onset."""
    errors = []
    for word, at in reference:
        if sum(1 for w, t in reference if w == word and abs(at - t) <= 0.9) != 1:
            continue
        candidates = [[abs(at - item["start"]) for item in stream
                       if normalize(item["word"]) == word and abs(at - item["start"]) <= 0.45]
                      for stream in (automatic, lyrics)]
        if all(candidates):
            errors.append([min(group) for group in candidates])
    return errors


def report(files, source, cache):
    modes = ("no lyrics", "Whisper", "confirmed ASR", "prior lyrics")
    rows = {}
    for file in files:
        result = json.loads((cache / (file.stem + ".json")).read_text(encoding="utf-8"))
        automatic, lyrics = result["recognized"], result["guided"]
        a, b, name = file.stem.split("-", 2)
        reference = tokens((source / (name + ".txt")).read_text(encoding="utf-8-sig"))
        before = time.monotonic()
        confirmed = [automatic[j] for phrase in confirmed_phrases(reference, automatic) for _, j in phrase]
        confirm_time = time.monotonic() - before
        row = rows.setdefault(a, {key: [] for key in (*modes, "timing", "count", "cost")})
        with np.load(file) as track:
            midi = track["midi"] - estimate_offset_cents(track["midi"]) / 100
            baseline = segment(midi, 0.01)
            if not len(track["ref"]):
                continue
            for mode, hints in zip(modes, ([], automatic, confirmed, lyrics)):
                starts = [word["start"] for word in hints]
                notes = refine_attacks(rearticulate(baseline, track["db"], 0.01, starts))
                row[mode].append(measure(track["ref"], notes))
        ref = list(reference_word_starts(source, name, int(a), int(b)))
        row["timing"].extend(word_errors(ref, automatic, lyrics))
        row["count"].append([len(ref), len(automatic), len(confirmed), len(lyrics)])
        row["cost"].append([*result["seconds"], confirm_time])
    for window, row in sorted(rows.items(), key=lambda item: int(item[0])):
        for mode in modes:
            values = np.asarray(row[mode])
            print(window, mode, "ref/est/hits", values[:, :3].sum(0).astype(int),
                  "macro P/R/F1", values[:, 3:6].mean(0).round(2),
                  "repeat/hits", values[:, 6:].sum(0).astype(int), "F1", values[:, 5].round(1))
        costs = np.sum(row["cost"], axis=0).round(3)
        print(window, "word counts ref/ASR/confirmed/guided", np.sum(row["count"], axis=0),
              "elapsed seconds ASR/guided/confirm", costs)
        if row["timing"]:
            errors = 1000 * np.asarray(row["timing"])
            print(window, "shared word onsets", len(errors), "median ASR/guided",
                  np.median(errors, axis=0).round(1), "p90", np.percentile(errors, 90, axis=0).round(1))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--extract", action="store_true")
    parser.add_argument("--start", type=int, nargs="+", default=[0, 16, 24, 56])
    args = parser.parse_args()
    source = ROOT / "eval/data/csd-local"
    cache = ROOT / "eval/cache/lyrics13"
    files = sorted(file for folder in ("notes13", "notes13-extra")
                   for file in (ROOT / "eval/cache" / folder).glob("*.npz")
                   if int(file.stem.split("-", 1)[0]) in args.start)
    if not files:
        parser.error("Faltan las curvas de evaluación")
    if args.extract:
        from faster_whisper import WhisperModel

        cache.mkdir(parents=True, exist_ok=True)
        model = WhisperModel(str(ROOT / "models/whisper-turbo"), device="cpu", compute_type="int8",
                             local_files_only=True, cpu_threads=3)
        for file in files:
            output = cache / (file.stem + ".json")
            if not output.is_file():
                extract_words(file, source, model, output)
    report(files, source, cache)


if __name__ == "__main__":
    main()
