import numpy as np
import pytest
import soundfile as sf

from solfy_engine.audio_io import InputError, load_audio, write_ogg


@pytest.mark.parametrize("extension", ["wav", "flac"])
def test_lossless_mono_decodes_to_same_audio_in_both_channels(tmp_path, extension):
    path = tmp_path / f"valid.{extension}"
    signal = np.arange(-1024, 1024, dtype=np.int16)
    sf.write(path, signal, 44100, subtype="PCM_16")
    actual, sample_rate = load_audio(path)
    assert sample_rate == 44100
    np.testing.assert_array_equal(actual, np.tile(signal / 32768, (2, 1)))


def test_codec_and_duration_are_checked_inside_decoder(tmp_path, monkeypatch):
    path = tmp_path / "renamed.opus"
    sf.write(path, np.zeros(88200), 44100, format="OGG", subtype="VORBIS")
    with pytest.raises(InputError, match="códec"):
        load_audio(path)
    monkeypatch.setattr("solfy_engine.audio_io.MAX_SECONDS", 1)
    with pytest.raises(InputError, match="dura más"):
        load_audio(path.rename(tmp_path / "valid.ogg"))


@pytest.mark.parametrize("channels,dtype", [(1, np.float64), (2, np.float32)])
def test_streamed_ogg_matches_previous_encoder(tmp_path, channels, dtype):
    # Límites de bloque, saturación, muestras intercaladas y último bloque corto.
    x = np.random.default_rng(8).normal(size=(65537, channels)).astype(dtype).T
    original = x.copy()
    frames = np.clip(x.T, -1, 1).astype(np.float32)
    with sf.SoundFile(tmp_path / "ref.ogg", "w", samplerate=44100, channels=channels,
                      format="OGG", subtype="VORBIS") as f:
        for i in range(0, len(frames), 32768):
            f.write(frames[i:i + 32768])
    events = []
    write_ogg(tmp_path / "new.ogg", x, 44100, events.append)
    new, sr = sf.read(tmp_path / "new.ogg", always_2d=True)
    ref, _ = sf.read(tmp_path / "ref.ogg", always_2d=True)
    assert sr == 44100 and new.shape == (65537, channels)
    np.testing.assert_array_equal(new, ref)
    np.testing.assert_array_equal(x, original)
    assert events == sorted(events) and events[-1] == 1
