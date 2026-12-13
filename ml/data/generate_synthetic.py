"""Generate SYNTHETIC flow data for NeuroShield AI development/testing.

WARNING — THIS DATA IS SYNTHETIC, NOT CICIDS2017.
--------------------------------------------------
* Every row is drawn from simple, hand-chosen class-conditional
  distributions (lognormal / normal / uniform). It is NOT real traffic,
  NOT CICIDS2017, and any metric computed on it is a SYNTHETIC metric.
* Purpose: let train / evaluate / inference run end-to-end in this VM
  (CICIDS2017 is ~2.8 GB and is not available here), and give the
  backend/WebSocket layer realistic-shaped rows to score.
* The file this script writes is labelled synthetic in its filename
  (``synthetic_flows.csv``), in a ``# SYNTHETIC`` header comment, in the
  ``data_source`` column, and in every metrics file produced from it.
* Real evaluation MUST be re-run on CICIDS2017 (see ``ml/README.md``).
  The report's 99.23% / 0.992 claim is a claim to reproduce on real data,
  not a number to copy from synthetic runs.

Class-conditional design (deliberately simple, class-distinctive):
* BENIGN: moderate packet counts, varied ports, normal IATs, mixed flags.
* PortScan: many tiny packets, many distinct dst ports, short duration,
  high SYN count, low bytes/packet.
* SYNFlood: very many SYN packets, ~0 backward packets, tiny packets,
  high packets/s, near-zero bwd lengths.
* BruteForce: repeated medium flows to port 22/21/3389, high PSH/ACK,
  regular IATs, long duration.
* PacketInjection: abnormally large packets, high byte counts, unusual
  header lengths, high packet-length variance.
"""
from __future__ import annotations

import argparse
import csv
import logging
from pathlib import Path

import numpy as np

from ..preprocessing import CLASSES, feature_keys

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).parent
DEFAULT_OUT = DATA_DIR / "synthetic_flows.csv"
DEFAULT_N = 1000
DEFAULT_SEED = 42

# Rows are emitted as dicts keyed by schema key; unset keys default to 0.0.
# Only the discriminative subset is sampled per class; the rest stay 0,
# which is honest for a synthetic fixture (real CICFlowMeter rows are dense).


def _lognormal(rng: np.random.Generator, mean: float, sigma: float, size: int) -> np.ndarray:
    return rng.lognormal(mean=np.log(max(mean, 1e-6)), sigma=sigma, size=size)


def _sample_class(rng: np.random.Generator, cls: str, n: int) -> list[dict[str, float]]:
    rows: list[dict[str, float]] = []
    for _ in range(n):
        r: dict[str, float] = {}
        if cls == "BENIGN":
            r["destination_port"] = float(rng.choice([80, 443, 53, 8080, 25, 110]))
            dur = float(_lognormal(rng, 500_000, 1.2, 1)[0])
            fwd_n = int(rng.integers(3, 60))
            bwd_n = int(rng.integers(2, 55))
            pkt_len = float(rng.normal(600, 250))
            r.update({
                "flow_duration": dur, "total_fwd_packets": fwd_n,
                "total_backward_packets": bwd_n,
                "total_length_of_fwd_packets": fwd_n * pkt_len,
                "total_length_of_bwd_packets": bwd_n * pkt_len * 0.9,
                "fwd_packet_length_max": pkt_len * 1.4, "fwd_packet_length_min": max(40, pkt_len * 0.3),
                "fwd_packet_length_mean": pkt_len, "fwd_packet_length_std": 180.0,
                "bwd_packet_length_mean": pkt_len * 0.9, "bwd_packet_length_std": 170.0,
                "flow_bytes_per_s": (fwd_n + bwd_n) * pkt_len / max(dur / 1e6, 1e-3),
                "flow_packets_per_s": (fwd_n + bwd_n) / max(dur / 1e6, 1e-3),
                "flow_iat_mean": float(rng.normal(5000, 2000)), "flow_iat_std": 3000.0,
                "flow_iat_max": 40000.0, "flow_iat_min": 50.0,
                "fwd_iat_mean": 6000.0, "bwd_iat_mean": 6500.0,
                "fwd_psh_flags": float(rng.integers(0, 3)), "bwd_psh_flags": 1.0,
                "fwd_header_length": fwd_n * 32.0, "bwd_header_length": bwd_n * 32.0,
                "min_packet_length": 40.0, "max_packet_length": pkt_len * 1.4,
                "packet_length_mean": pkt_len, "packet_length_std": 180.0,
                "packet_length_variance": 180.0 ** 2,
                "fin_flag_count": 1.0, "syn_flag_count": 1.0, "ack_flag_count": float(fwd_n + bwd_n),
                "psh_flag_count": 1.0, "down_per_up_ratio": bwd_n / max(fwd_n, 1),
                "average_packet_size": pkt_len,
                "avg_fwd_segment_size": pkt_len, "avg_bwd_segment_size": pkt_len * 0.9,
                "fwd_header_length1": fwd_n * 32.0,
                "subflow_fwd_packets": float(fwd_n), "subflow_fwd_bytes": fwd_n * pkt_len,
                "subflow_bwd_packets": float(bwd_n), "subflow_bwd_bytes": bwd_n * pkt_len * 0.9,
                "init_win_bytes_forward": 29200.0, "init_win_bytes_backward": 29200.0,
                "act_data_pkt_fwd": float(fwd_n), "min_seg_size_forward": 40.0,
                "active_mean": dur / 1e6 / 2, "active_max": dur / 1e6,
                "idle_mean": 1000.0, "idle_max": 5000.0,
            })
        elif cls == "PortScan":
            ports = rng.integers(1, 65535, size=1)[0]
            fwd_n = int(rng.integers(40, 400))
            r.update({
                "destination_port": float(ports), "flow_duration": float(_lognormal(rng, 200_000, 0.8, 1)[0]),
                "total_fwd_packets": fwd_n, "total_backward_packets": int(rng.integers(0, 5)),
                "total_length_of_fwd_packets": fwd_n * 60.0, "total_length_of_bwd_packets": 0.0,
                "fwd_packet_length_max": 66.0, "fwd_packet_length_min": 54.0,
                "fwd_packet_length_mean": 60.0, "fwd_packet_length_std": 4.0,
                "bwd_packet_length_mean": 0.0, "bwd_packet_length_std": 0.0,
                "flow_bytes_per_s": fwd_n * 60.0 / 0.2, "flow_packets_per_s": fwd_n / 0.2,
                "flow_iat_mean": 800.0, "flow_iat_std": 300.0, "flow_iat_max": 5000.0, "flow_iat_min": 10.0,
                "fwd_iat_mean": 800.0, "bwd_iat_mean": 0.0,
                "fwd_header_length": fwd_n * 40.0, "bwd_header_length": 0.0,
                "min_packet_length": 54.0, "max_packet_length": 66.0,
                "packet_length_mean": 60.0, "packet_length_std": 4.0, "packet_length_variance": 16.0,
                "syn_flag_count": float(fwd_n), "ack_flag_count": 0.0, "rst_flag_count": float(rng.integers(0, fwd_n // 2)),
                "down_per_up_ratio": 0.0, "average_packet_size": 60.0,
                "avg_fwd_segment_size": 60.0, "avg_bwd_segment_size": 0.0,
                "fwd_header_length1": fwd_n * 40.0,
                "subflow_fwd_packets": float(fwd_n), "subflow_fwd_bytes": fwd_n * 60.0,
                "init_win_bytes_forward": 8192.0, "init_win_bytes_backward": 0.0,
                "act_data_pkt_fwd": 0.0, "min_seg_size_forward": 0.0,
                "active_mean": 0.2, "active_max": 0.5, "idle_mean": 0.0, "idle_max": 0.0,
            })
        elif cls == "SYNFlood":
            fwd_n = int(rng.integers(500, 5000))
            dur_us = float(_lognormal(rng, 1_000_000, 0.5, 1)[0])
            r.update({
                "destination_port": float(rng.choice([80, 443])),
                "flow_duration": dur_us, "total_fwd_packets": fwd_n, "total_backward_packets": 0,
                "total_length_of_fwd_packets": fwd_n * 60.0, "total_length_of_bwd_packets": 0.0,
                "fwd_packet_length_max": 60.0, "fwd_packet_length_min": 60.0,
                "fwd_packet_length_mean": 60.0, "fwd_packet_length_std": 0.5,
                "bwd_packet_length_mean": 0.0, "bwd_packet_length_std": 0.0,
                "flow_bytes_per_s": fwd_n * 60.0 / max(dur_us / 1e6, 1e-3),
                "flow_packets_per_s": fwd_n / max(dur_us / 1e6, 1e-3),
                "flow_iat_mean": 200.0, "flow_iat_std": 80.0, "flow_iat_max": 1500.0, "flow_iat_min": 5.0,
                "fwd_iat_mean": 200.0, "bwd_iat_mean": 0.0,
                "fwd_header_length": fwd_n * 40.0, "bwd_header_length": 0.0,
                "min_packet_length": 60.0, "max_packet_length": 60.0,
                "packet_length_mean": 60.0, "packet_length_std": 0.5, "packet_length_variance": 0.25,
                "syn_flag_count": float(fwd_n), "ack_flag_count": 0.0, "rst_flag_count": 0.0,
                "down_per_up_ratio": 0.0, "average_packet_size": 60.0,
                "avg_fwd_segment_size": 60.0, "avg_bwd_segment_size": 0.0,
                "fwd_header_length1": fwd_n * 40.0,
                "subflow_fwd_packets": float(fwd_n), "subflow_fwd_bytes": fwd_n * 60.0,
                "init_win_bytes_forward": 29200.0, "init_win_bytes_backward": 0.0,
                "act_data_pkt_fwd": 0.0, "min_seg_size_forward": 0.0,
                "active_mean": dur_us / 1e6, "active_max": dur_us / 1e6,
                "idle_mean": 0.0, "idle_max": 0.0,
            })
        elif cls == "BruteForce":
            fwd_n = int(rng.integers(20, 120))
            bwd_n = int(rng.integers(15, 110))
            pkt_len = float(rng.normal(220, 60))
            dur = float(_lognormal(rng, 5_000_000, 0.9, 1)[0])
            r.update({
                "destination_port": float(rng.choice([22, 21, 3389])),
                "flow_duration": dur, "total_fwd_packets": fwd_n, "total_backward_packets": bwd_n,
                "total_length_of_fwd_packets": fwd_n * pkt_len,
                "total_length_of_bwd_packets": bwd_n * pkt_len * 0.8,
                "fwd_packet_length_max": pkt_len * 1.3, "fwd_packet_length_min": 60.0,
                "fwd_packet_length_mean": pkt_len, "fwd_packet_length_std": 55.0,
                "bwd_packet_length_mean": pkt_len * 0.8, "bwd_packet_length_std": 50.0,
                "flow_bytes_per_s": (fwd_n + bwd_n) * pkt_len / max(dur / 1e6, 1e-3),
                "flow_packets_per_s": (fwd_n + bwd_n) / max(dur / 1e6, 1e-3),
                "flow_iat_mean": float(rng.normal(45000, 8000)), "flow_iat_std": 12000.0,
                "flow_iat_max": 120000.0, "flow_iat_min": 2000.0,
                "fwd_iat_mean": 45000.0, "bwd_iat_mean": 47000.0,
                "fwd_psh_flags": float(fwd_n // 2), "bwd_psh_flags": float(bwd_n // 2),
                "fwd_header_length": fwd_n * 32.0, "bwd_header_length": bwd_n * 32.0,
                "min_packet_length": 60.0, "max_packet_length": pkt_len * 1.3,
                "packet_length_mean": pkt_len, "packet_length_std": 55.0,
                "packet_length_variance": 55.0 ** 2,
                "fin_flag_count": 1.0, "syn_flag_count": 1.0, "ack_flag_count": float(fwd_n + bwd_n),
                "psh_flag_count": float((fwd_n + bwd_n) // 2),
                "down_per_up_ratio": bwd_n / max(fwd_n, 1),
                "average_packet_size": pkt_len,
                "avg_fwd_segment_size": pkt_len, "avg_bwd_segment_size": pkt_len * 0.8,
                "fwd_header_length1": fwd_n * 32.0,
                "subflow_fwd_packets": float(fwd_n), "subflow_fwd_bytes": fwd_n * pkt_len,
                "subflow_bwd_packets": float(bwd_n), "subflow_bwd_bytes": bwd_n * pkt_len * 0.8,
                "init_win_bytes_forward": 29200.0, "init_win_bytes_backward": 29200.0,
                "act_data_pkt_fwd": float(fwd_n), "min_seg_size_forward": 60.0,
                "active_mean": dur / 1e6 / 3, "active_max": dur / 1e6,
                "idle_mean": 30000.0, "idle_max": 90000.0,
            })
        elif cls == "PacketInjection":
            fwd_n = int(rng.integers(5, 40))
            bwd_n = int(rng.integers(0, 10))
            pkt_len = float(rng.normal(3200, 900))
            r.update({
                "destination_port": float(rng.choice([80, 443, 53])),
                "flow_duration": float(_lognormal(rng, 300_000, 1.0, 1)[0]),
                "total_fwd_packets": fwd_n, "total_backward_packets": bwd_n,
                "total_length_of_fwd_packets": fwd_n * pkt_len,
                "total_length_of_bwd_packets": bwd_n * 300.0,
                "fwd_packet_length_max": pkt_len * 1.8, "fwd_packet_length_min": 900.0,
                "fwd_packet_length_mean": pkt_len, "fwd_packet_length_std": 850.0,
                "bwd_packet_length_mean": 300.0, "bwd_packet_length_std": 120.0,
                "flow_bytes_per_s": fwd_n * pkt_len / 0.3, "flow_packets_per_s": fwd_n / 0.3,
                "flow_iat_mean": 9000.0, "flow_iat_std": 7000.0, "flow_iat_max": 60000.0, "flow_iat_min": 100.0,
                "fwd_iat_mean": 9000.0, "bwd_iat_mean": 12000.0,
                "fwd_psh_flags": float(rng.integers(1, 4)), "bwd_psh_flags": 0.0,
                "fwd_header_length": fwd_n * 60.0, "bwd_header_length": bwd_n * 32.0,
                "min_packet_length": 300.0, "max_packet_length": pkt_len * 1.8,
                "packet_length_mean": pkt_len, "packet_length_std": 850.0,
                "packet_length_variance": 850.0 ** 2,
                "fin_flag_count": 0.0, "syn_flag_count": 1.0, "ack_flag_count": float(fwd_n),
                "psh_flag_count": 2.0, "urg_flag_count": float(rng.integers(0, 3)),
                "down_per_up_ratio": bwd_n / max(fwd_n, 1),
                "average_packet_size": pkt_len,
                "avg_fwd_segment_size": pkt_len, "avg_bwd_segment_size": 300.0,
                "fwd_header_length1": fwd_n * 60.0,
                "subflow_fwd_packets": float(fwd_n), "subflow_fwd_bytes": fwd_n * pkt_len,
                "subflow_bwd_packets": float(bwd_n), "subflow_bwd_bytes": bwd_n * 300.0,
                "init_win_bytes_forward": 65535.0, "init_win_bytes_backward": 29200.0,
                "act_data_pkt_fwd": float(fwd_n), "min_seg_size_forward": 900.0,
                "active_mean": 0.3, "active_max": 0.8, "idle_mean": 500.0, "idle_max": 2000.0,
            })
        else:  # pragma: no cover - guarded by CLASSES
            raise ValueError(f"unknown class {cls}")
        # Clamp negatives (normal draws can dip below zero on small means).
        rows.append({k: max(0.0, float(v)) for k, v in r.items()})
    return rows


def generate(n: int = DEFAULT_N, seed: int = DEFAULT_SEED,
             out: Path | str = DEFAULT_OUT) -> Path:
    """Generate ``n`` synthetic rows (roughly balanced across classes)."""
    rng = np.random.default_rng(seed)
    keys = feature_keys()
    counts = {cls: n // len(CLASSES) for cls in CLASSES}
    for i, cls in enumerate(CLASSES):
        if i < n % len(CLASSES):
            counts[cls] += 1
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("w", newline="", encoding="utf-8") as fh:
        fh.write("# SYNTHETIC DATA — generated by ml/data/generate_synthetic.py — "
                 "NOT CICIDS2017, NOT real traffic. Metrics on this file are SYNTHETIC.\n")
        writer = csv.DictWriter(fh, fieldnames=[*keys, "label", "data_source"])
        writer.writeheader()
        total = 0
        for cls in CLASSES:
            for row in _sample_class(rng, cls, counts[cls]):
                full = {k: row.get(k, 0.0) for k in keys}
                full["label"] = cls
                full["data_source"] = "synthetic"
                writer.writerow(full)
                total += 1
    logger.info("wrote %d synthetic rows (%s) to %s", total, counts, out)
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--n", type=int, default=DEFAULT_N)
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)
    generate(n=args.n, seed=args.seed, out=args.out)


if __name__ == "__main__":
    main()
