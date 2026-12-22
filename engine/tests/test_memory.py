
def test_process_memory_windows():
    import sys
    if sys.platform != "win32":
        pytest.skip("Medición específica de Windows")
    from solfy_engine.cli import _rss_mb
    assert _rss_mb() > 0
