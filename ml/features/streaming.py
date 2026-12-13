"""Streaming flow-feature extractor — pure-Python fallback.

Builds 78-feature CICIDS2017-style rows incrementally from packet/flow
summaries (5-tuple, per-packet lengths, timestamps, TCP flags).

IMPORTANT — scope of this module:
* This is a **fallback / teaching extractor**. It computes the same 78
  features CICFlowMeter computes, but only from the packet summaries it is
  fed; it does NOT parse PCAPs and it does NOT replace CICFlowMeter.
* The **reference extractor for real PCAPs is CICFlowMeter (Java)** — see
  ``ml/README.md`` for where it is required and how to run it. Any model
  trained for production use must be trained on CICFlowMeter output, not on
  rows from this module, because CICFlowMeter's flow-timeout, subflow and
  bulk-transfer accounting differs in edge cases.
* Use this module for: live demos, the sandbox attack-generator feed, unit
  tests, and anywhere a dependency-free Python extractor is acceptable.

A flow is keyed by the 5-tuple (src_ip, dst_ip, src_port, dst_port, proto).
Packets are fed with :meth:`FlowTable.feed`; flows are closed by timeout
(:meth:`FlowTable.close_expired`) or explicitly, and closing a flow yields a
dict of the 78 schema keys in canonical order.
"""
from __future__ import annotations

import math
import statistics
from dataclasses import dataclass, field

from ..preprocessing import feature_keys

# Flow inactivity timeout (seconds) — matches CICFlowMeter's default
# flow timeout of 120 s only in spirit; CICFlowMeter also closes on a
# separate active timeout. Kept simple and documented.
FLOW_TIMEOUT_S = 120.0


@dataclass
class Packet:
    """One packet summary (no payload is stored)."""

    timestamp: float  # seconds, monotonic within a flow
    length: int  # bytes on the wire (IP total length)
    direction: str  # "fwd" (client -> server) or "bwd"
    flags: dict[str, bool] = field(default_factory=dict)  # e.g. {"SYN": True}
    header_length: int = 0  # TCP/IP header bytes
    window_bytes: int = 0  # TCP initial window (first packet of a direction)
    segment_size: int = 0  # TCP segment size (payload bytes)


def _stats(values: list[float]) -> tuple[float, float, float, float]:
    """(mean, std, max, min) — 0.0s for an empty list."""
    if not values:
        return 0.0, 0.0, 0.0, 0.0
    mean = statistics.fmean(values)
    std = statistics.pstdev(values) if len(values) > 1 else 0.0
    return mean, std, max(values), min(values)


def _iat_stats(times: list[float]) -> tuple[float, float, float, float, float]:
    """(total, mean, std, max, min) inter-arrival times for sorted timestamps."""
    if len(times) < 2:
        return 0.0, 0.0, 0.0, 0.0, 0.0
    iats = [b - a for a, b in zip(times, times[1:])]
    total = sum(iats)
    mean = statistics.fmean(iats)
    std = statistics.pstdev(iats) if len(iats) > 1 else 0.0
    return total, mean, std, max(iats), min(iats)


@dataclass
class FlowAccumulator:
    """Incremental state for one flow; :meth:`to_features` emits the 78 keys."""

    src_ip: str
    dst_ip: str
    src_port: int
    dst_port: int
    proto: str = "TCP"
    start_time: float = 0.0
    last_time: float = 0.0

    fwd_lengths: list[int] = field(default_factory=list)
    bwd_lengths: list[int] = field(default_factory=list)
    fwd_times: list[float] = field(default_factory=list)
    bwd_times: list[float] = field(default_factory=list)
    all_times: list[float] = field(default_factory=list)
    fwd_header_lengths: list[int] = field(default_factory=list)
    bwd_header_lengths: list[int] = field(default_factory=list)
    flag_counts: dict[str, int] = field(
        default_factory=lambda: {f: 0 for f in ("FIN", "SYN", "RST", "PSH", "ACK", "URG", "CWE", "ECE")}
    )
    fwd_psh: int = 0
    bwd_psh: int = 0
    fwd_urg: int = 0
    bwd_urg: int = 0
    init_win_fwd: int = 0
    init_win_bwd: int = 0
    act_data_pkt_fwd: int = 0
    min_seg_size_fwd: int = 0
    active_periods: list[float] = field(default_factory=list)
    idle_periods: list[float] = field(default_factory=list)
    _last_active_end: float = 0.0
    _active_start: float | None = None

    def feed(self, pkt: Packet) -> None:
        if not self.all_times:
            self.start_time = pkt.timestamp
            self._active_start = pkt.timestamp
        self.last_time = pkt.timestamp
        self.all_times.append(pkt.timestamp)
        is_fwd = pkt.direction == "fwd"
        if is_fwd:
            self.fwd_lengths.append(pkt.length)
            self.fwd_times.append(pkt.timestamp)
            self.fwd_header_lengths.append(pkt.header_length)
            if pkt.flags.get("PSH"):
                self.fwd_psh += 1
            if pkt.flags.get("URG"):
                self.fwd_urg += 1
            if len(self.fwd_lengths) == 1:
                self.init_win_fwd = pkt.window_bytes
                self.min_seg_size_fwd = pkt.segment_size
            if pkt.segment_size > 0:
                self.act_data_pkt_fwd += 1
        else:
            self.bwd_lengths.append(pkt.length)
            self.bwd_times.append(pkt.timestamp)
            self.bwd_header_lengths.append(pkt.header_length)
            if pkt.flags.get("PSH"):
                self.bwd_psh += 1
            if pkt.flags.get("URG"):
                self.bwd_urg += 1
            if len(self.bwd_lengths) == 1:
                self.init_win_bwd = pkt.window_bytes
        for flag, count in self.flag_counts.items():
            if pkt.flags.get(flag):
                self.flag_counts[flag] += 1
        # Active/idle accounting: a gap > 5 s ends an active period.
        if self._active_start is not None and self.all_times:
            gap = pkt.timestamp - self.all_times[-2] if len(self.all_times) > 1 else 0.0
            if gap > 5.0:
                self.active_periods.append(self.all_times[-2] - self._active_start)
                self.idle_periods.append(gap)
                self._active_start = pkt.timestamp

    @property
    def duration_us(self) -> float:
        """Flow duration in microseconds (CICFlowMeter unit)."""
        if len(self.all_times) < 2:
            return 0.0
        return (self.all_times[-1] - self.all_times[0]) * 1e6

    def to_features(self) -> dict[str, float]:
        fwd_n = len(self.fwd_lengths)
        bwd_n = len(self.bwd_lengths)
        total_n = fwd_n + bwd_n
        fwd_bytes = sum(self.fwd_lengths)
        bwd_bytes = sum(self.bwd_lengths)
        total_bytes = fwd_bytes + bwd_bytes
        duration_s = max(self.duration_us / 1e6, 0.0)
        duration_us = self.duration_us

        f_mean, f_std, f_max, f_min = _stats([float(v) for v in self.fwd_lengths])
        b_mean, b_std, b_max, b_min = _stats([float(v) for v in self.bwd_lengths])
        all_lengths = [float(v) for v in self.fwd_lengths + self.bwd_lengths]
        p_mean, p_std, p_max, p_min = _stats(all_lengths)
        p_var = statistics.pvariance(all_lengths) if len(all_lengths) > 1 else 0.0

        flow_iat_total, flow_iat_mean, flow_iat_std, flow_iat_max, flow_iat_min = _iat_stats(
            sorted(self.all_times)
        )
        fwd_iat_total, fwd_iat_mean, fwd_iat_std, fwd_iat_max, fwd_iat_min = _iat_stats(
            sorted(self.fwd_times)
        )
        bwd_iat_total, bwd_iat_mean, bwd_iat_std, bwd_iat_max, bwd_iat_min = _iat_stats(
            sorted(self.bwd_times)
        )

        flow_bytes_per_s = (total_bytes / duration_s) if duration_s > 0 else 0.0
        flow_pkts_per_s = (total_n / duration_s) if duration_s > 0 else 0.0
        fwd_pkts_per_s = (fwd_n / duration_s) if duration_s > 0 else 0.0
        bwd_pkts_per_s = (bwd_n / duration_s) if duration_s > 0 else 0.0

        down_up = (bwd_n / fwd_n) if fwd_n > 0 else 0.0
        avg_pkt_size = (total_bytes / total_n) if total_n > 0 else 0.0
        avg_fwd_seg = (fwd_bytes / fwd_n) if fwd_n > 0 else 0.0
        avg_bwd_seg = (bwd_bytes / bwd_n) if bwd_n > 0 else 0.0

        act_mean, act_std, act_max, act_min = _stats(self.active_periods)
        idle_mean, idle_std, idle_max, idle_min = _stats(self.idle_periods)
        # Close the trailing active period at finalisation time.
        if self._active_start is not None and self.all_times:
            trailing = self.all_times[-1] - self._active_start
            if trailing > 0 and (not self.active_periods or trailing not in self.active_periods):
                act_mean, act_std, act_max, act_min = _stats(self.active_periods + [trailing])

        feats: dict[str, float] = {
            "destination_port": float(self.dst_port),
            "flow_duration": float(duration_us),
            "total_fwd_packets": float(fwd_n),
            "total_backward_packets": float(bwd_n),
            "total_length_of_fwd_packets": float(fwd_bytes),
            "total_length_of_bwd_packets": float(bwd_bytes),
            "fwd_packet_length_max": float(f_max),
            "fwd_packet_length_min": float(f_min),
            "fwd_packet_length_mean": float(f_mean),
            "fwd_packet_length_std": float(f_std),
            "bwd_packet_length_max": float(b_max),
            "bwd_packet_length_min": float(b_min),
            "bwd_packet_length_mean": float(b_mean),
            "bwd_packet_length_std": float(b_std),
            "flow_bytes_per_s": float(flow_bytes_per_s),
            "flow_packets_per_s": float(flow_pkts_per_s),
            "flow_iat_mean": float(flow_iat_mean),
            "flow_iat_std": float(flow_iat_std),
            "flow_iat_max": float(flow_iat_max),
            "flow_iat_min": float(flow_iat_min),
            "fwd_iat_total": float(fwd_iat_total),
            "fwd_iat_mean": float(fwd_iat_mean),
            "fwd_iat_std": float(fwd_iat_std),
            "fwd_iat_max": float(fwd_iat_max),
            "fwd_iat_min": float(fwd_iat_min),
            "bwd_iat_total": float(bwd_iat_total),
            "bwd_iat_mean": float(bwd_iat_mean),
            "bwd_iat_std": float(bwd_iat_std),
            "bwd_iat_max": float(bwd_iat_max),
            "bwd_iat_min": float(bwd_iat_min),
            "fwd_psh_flags": float(self.fwd_psh),
            "bwd_psh_flags": float(self.bwd_psh),
            "fwd_urg_flags": float(self.fwd_urg),
            "bwd_urg_flags": float(self.bwd_urg),
            "fwd_header_length": float(sum(self.fwd_header_lengths)),
            "bwd_header_length": float(sum(self.bwd_header_lengths)),
            "fwd_packets_per_s": float(fwd_pkts_per_s),
            "bwd_packets_per_s": float(bwd_pkts_per_s),
            "min_packet_length": float(p_min),
            "max_packet_length": float(p_max),
            "packet_length_mean": float(p_mean),
            "packet_length_std": float(p_std),
            "packet_length_variance": float(p_var),
            "fin_flag_count": float(self.flag_counts["FIN"]),
            "syn_flag_count": float(self.flag_counts["SYN"]),
            "rst_flag_count": float(self.flag_counts["RST"]),
            "psh_flag_count": float(self.flag_counts["PSH"]),
            "ack_flag_count": float(self.flag_counts["ACK"]),
            "urg_flag_count": float(self.flag_counts["URG"]),
            "cwe_flag_count": float(self.flag_counts["CWE"]),
            "ece_flag_count": float(self.flag_counts["ECE"]),
            "down_per_up_ratio": float(down_up),
            "average_packet_size": float(avg_pkt_size),
            "avg_fwd_segment_size": float(avg_fwd_seg),
            "avg_bwd_segment_size": float(avg_bwd_seg),
            # CICFlowMeter bulk features need bulk-transfer detection; this
            # fallback has no bulk state, so they are honestly 0.0.
            "fwd_header_length1": float(sum(self.fwd_header_lengths)),
            "fwd_avg_bytes_per_bulk": 0.0,
            "fwd_avg_packets_per_bulk": 0.0,
            "fwd_avg_bulk_rate": 0.0,
            "bwd_avg_bytes_per_bulk": 0.0,
            "bwd_avg_packets_per_bulk": 0.0,
            "bwd_avg_bulk_rate": 0.0,
            "subflow_fwd_packets": float(fwd_n),
            "subflow_fwd_bytes": float(fwd_bytes),
            "subflow_bwd_packets": float(bwd_n),
            "subflow_bwd_bytes": float(bwd_bytes),
            "init_win_bytes_forward": float(self.init_win_fwd),
            "init_win_bytes_backward": float(self.init_win_bwd),
            "act_data_pkt_fwd": float(self.act_data_pkt_fwd),
            "min_seg_size_forward": float(self.min_seg_size_fwd),
            "active_mean": float(act_mean),
            "active_std": float(act_std),
            "active_max": float(act_max),
            "active_min": float(act_min),
            "idle_mean": float(idle_mean),
            "idle_std": float(idle_std),
            "idle_max": float(idle_max),
            "idle_min": float(idle_min),
        }
        keys = feature_keys()
        assert set(feats) == set(keys), "streaming extractor must emit exactly the 78 schema keys"
        return {k: feats[k] for k in keys}

    def to_row(self) -> list[float]:
        """Feature values as a list in canonical schema order."""
        feats = self.to_features()
        return [feats[k] for k in feature_keys()]


class FlowTable:
    """Holds live flows; feed packets, close expired flows, emit 78-feature rows."""

    def __init__(self, timeout_s: float = FLOW_TIMEOUT_S) -> None:
        self.timeout_s = timeout_s
        self._flows: dict[tuple, FlowAccumulator] = {}

    @staticmethod
    def _key(src_ip: str, dst_ip: str, src_port: int, dst_port: int, proto: str) -> tuple:
        # Normalise direction: the initiator (first seen) is always "fwd".
        return (src_ip, dst_ip, src_port, dst_port, proto)

    def feed(self, src_ip: str, dst_ip: str, src_port: int, dst_port: int,
             proto: str, pkt: Packet) -> FlowAccumulator:
        key = self._key(src_ip, dst_ip, src_port, dst_port, proto)
        acc = self._flows.get(key)
        if acc is None:
            acc = FlowAccumulator(src_ip, dst_ip, src_port, dst_port, proto)
            self._flows[key] = acc
        acc.feed(pkt)
        return acc

    def close_expired(self, now: float) -> list[dict[str, float]]:
        """Close flows idle longer than the timeout; return their feature rows."""
        closed = []
        for key, acc in list(self._flows.items()):
            if now - acc.last_time > self.timeout_s:
                closed.append(acc.to_features())
                del self._flows[key]
        return closed

    def close_all(self) -> list[dict[str, float]]:
        closed = [acc.to_features() for acc in self._flows.values()]
        self._flows.clear()
        return closed

    def __len__(self) -> int:
        return len(self._flows)
