import numpy as np
import pytest
from solfy_engine.pitch import pitch_windows, frame_rms_db


@pytest.mark.parametrize("length", [160, 319999, 320000, 320001, 320160, 640123, 662123])
def test_no_missing_duplicate_or_padded_pitch_frames(length):
    audio = np.arange(length, dtype=np.float32)
    times = []
    for chunk, keep, progress in pitch_windows(audio):
        if chunk[0] > 0:
            assert keep.start * 160 >= 512
        if chunk[-1] != audio[-1]:
            assert len(chunk) - (keep.stop - 1) * 160 >= 512
        times.extend(chunk[0] + np.arange(keep.start, keep.stop) * 160)
    assert progress == 1.0
    np.testing.assert_array_equal(times, np.arange(length // 160 + 1) * 160)


def test_energy_matches_scalar():
    audio = np.random.default_rng(12).normal(size=330023).astype(np.float32)
    padded = np.pad(audio, 320)
    n = len(audio) // 160 + 1
    ref = np.array([np.sqrt(np.mean(padded[i*160:i*160+640] ** 2)) for i in range(n)])
    db = 20 * np.log10(ref + 1e-9)
    np.testing.assert_allclose(frame_rms_db(audio, n), db - db.max(), atol=1e-5)
