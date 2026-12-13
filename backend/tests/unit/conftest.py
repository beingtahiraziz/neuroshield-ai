"""Fixtures for the detection / websocket unit tests.

The root backend/tests/conftest.py provides ``client`` (TestClient with
get_db overridden to in-memory SQLite), ``db``, and the synthetic-row
helpers (``score_row``, ``model_available``, ``clean_detection_state``).
Nothing extra is needed here; this file stays so the directory keeps
its documented fixture home if more unit-only fixtures are added later.
"""
