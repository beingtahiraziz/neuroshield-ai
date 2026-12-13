"""Schema test — runs in Phase 4 CI and must pass."""
import json
from pathlib import Path

SCHEMA = Path(__file__).parent.parent / "features" / "schema_78.json"
def test_schema_has_78_features():
    data = json.loads(SCHEMA.read_text(encoding="utf-8"))
    assert data["feature_count"] == 78
    assert len(data["features"]) == 78
    assert data["classes"] == ["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"]
    assert [f["index"] for f in data["features"]] == list(range(1, 79))
