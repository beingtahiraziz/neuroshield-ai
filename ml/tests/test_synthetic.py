"""Tests for synthetic data generation — labelled SYNTHETIC, never real."""
import csv
import io

import pandas as pd

from ml.data.generate_synthetic import generate
from ml.preprocessing import CLASSES, feature_keys


def test_generated_csv_shape_and_labels(tmp_path):
    out = generate(n=100, seed=7, out=tmp_path / "synthetic_flows.csv")
    text = out.read_text(encoding="utf-8")
    assert text.startswith("# SYNTHETIC"), "synthetic file must carry a header warning"
    df = pd.read_csv(out, comment="#")
    assert list(df.columns) == [*feature_keys(), "label", "data_source"]
    assert len(df) == 100
    assert sorted(df["label"].unique()) == sorted(CLASSES)
    assert set(df["data_source"].unique()) == {"synthetic"}
    assert df["label"].value_counts().to_dict() == {c: 20 for c in CLASSES}


def test_generated_rows_are_finite_and_class_distinctive(tmp_path):
    out = generate(n=250, seed=7, out=tmp_path / "synthetic_flows.csv")
    df = pd.read_csv(out, comment="#")
    assert df[feature_keys()].notna().all().all()
    # Class-distinctive by design: SYNFlood has ~0 backward packets,
    # PortScan has many tiny fwd packets, PacketInjection has huge packets.
    syn = df[df["label"] == "SYNFlood"]
    assert syn["total_backward_packets"].max() == 0
    assert syn["syn_flag_count"].min() >= 500
    scan = df[df["label"] == "PortScan"]
    assert scan["fwd_packet_length_mean"].max() <= 61
    inj = df[df["label"] == "PacketInjection"]
    assert inj["packet_length_mean"].min() > 1000
    benign = df[df["label"] == "BENIGN"]
    assert benign["total_backward_packets"].min() >= 2
