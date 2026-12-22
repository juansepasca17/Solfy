from types import SimpleNamespace

import pytest

from solfy_engine.backends import onnx_dml


@pytest.mark.parametrize(("level", "gap"), [("medium", 1), ("quiet", 3)])
def test_gpu_pacing_counts_time_between_inferences(monkeypatch, level, gap):
    now = 10.0
    starts = []
    result = object()

    def advance(seconds):
        nonlocal now
        now += seconds

    def infer(output_names, input_feed):
        assert output_names is None and input_feed == {"frames": "input"}
        starts.append(now)
        advance(3)
        return result

    monkeypatch.setattr(onnx_dml, "time", SimpleNamespace(perf_counter=lambda: now, sleep=advance))
    session = onnx_dml.PacedSession(SimpleNamespace(run=infer), onnx_dml.GPU_LOAD[level])
    assert session.run(None, {"frames": "input"}) is result
    assert now == 13  # No initial delay or sleep after the result.
    advance(0.5)  # CPU preparation covers part of the idle time.
    assert session.run(None, {"frames": "input"}) is result
    assert starts == [10, 13 + gap]
