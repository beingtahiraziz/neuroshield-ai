"""Tests for the streaming (pure-Python fallback) feature extractor."""
from ml.features.streaming import FlowAccumulator, FlowTable, Packet
from ml.preprocessing import feature_keys


def _syn_like_flow() -> FlowAccumulator:
    acc = FlowAccumulator("10.0.0.1", "10.0.0.2", 12345, 80, "TCP")
    for i in range(100):
        acc.feed(Packet(timestamp=i * 0.001, length=60, direction="fwd",
                        flags={"SYN": True}, header_length=40, window_bytes=29200))
    return acc


def test_streaming_emits_exactly_78_schema_keys():
    feats = _syn_like_flow().to_features()
    assert list(feats.keys()) == feature_keys()
    assert len(feats) == 78
    assert all(isinstance(v, float) for v in feats.values())


def test_streaming_syn_flood_shape():
    feats = _syn_like_flow().to_features()
    assert feats["total_fwd_packets"] == 100
    assert feats["total_backward_packets"] == 0
    assert feats["syn_flag_count"] == 100
    assert feats["fwd_packet_length_mean"] == 60.0
    assert feats["flow_duration"] > 0
    assert feats["flow_packets_per_s"] > 0


def test_streaming_benign_like_flow_has_bwd_traffic():
    acc = FlowAccumulator("10.0.0.1", "10.0.0.2", 12345, 443, "TCP")
    t = 0.0
    for i in range(10):
        t += 0.01
        acc.feed(Packet(timestamp=t, length=500, direction="fwd",
                        flags={"PSH": True, "ACK": True}, header_length=32))
        t += 0.01
        acc.feed(Packet(timestamp=t, length=800, direction="bwd",
                        flags={"ACK": True}, header_length=32))
    feats = acc.to_features()
    assert feats["total_fwd_packets"] == 10
    assert feats["total_backward_packets"] == 10
    assert feats["fwd_packet_length_mean"] == 500.0
    assert feats["bwd_packet_length_mean"] == 800.0
    assert feats["down_per_up_ratio"] == 1.0


def test_flow_table_timeout_close():
    table = FlowTable(timeout_s=10.0)
    table.feed("10.0.0.1", "10.0.0.2", 1, 80, "TCP",
               Packet(timestamp=0.0, length=60, direction="fwd", flags={"SYN": True}))
    assert len(table) == 1
    assert table.close_expired(now=5.0) == []  # not expired yet
    closed = table.close_expired(now=11.0)
    assert len(closed) == 1
    assert list(closed[0].keys()) == feature_keys()
    assert len(table) == 0
