// "Score a flow" demo — pure helpers for the AI Model Laboratory page.
//
// The demo calls the real scoring endpoint (POST /api/v1/flows/score)
// with a full 78-feature row built from the small set of fields the user
// edits; every other feature is 0. That makes it a pipeline probe, not a
// verdict on real traffic, and the page labels it as such. No score is
// ever fabricated client-side — the result shown is the backend's
// response, or an honest error when the backend does not answer.
//
// Feature keys are the canonical order from ml/features/schema_78.json
// (CICIDS2017 / CICFlowMeter). Keep this list in sync with that file.

export const SCHEMA_KEYS = [
  "destination_port",
  "flow_duration",
  "total_fwd_packets",
  "total_backward_packets",
  "total_length_of_fwd_packets",
  "total_length_of_bwd_packets",
  "fwd_packet_length_max",
  "fwd_packet_length_min",
  "fwd_packet_length_mean",
  "fwd_packet_length_std",
  "bwd_packet_length_max",
  "bwd_packet_length_min",
  "bwd_packet_length_mean",
  "bwd_packet_length_std",
  "flow_bytes_per_s",
  "flow_packets_per_s",
  "flow_iat_mean",
  "flow_iat_std",
  "flow_iat_max",
  "flow_iat_min",
  "fwd_iat_total",
  "fwd_iat_mean",
  "fwd_iat_std",
  "fwd_iat_max",
  "fwd_iat_min",
  "bwd_iat_total",
  "bwd_iat_mean",
  "bwd_iat_std",
  "bwd_iat_max",
  "bwd_iat_min",
  "fwd_psh_flags",
  "bwd_psh_flags",
  "fwd_urg_flags",
  "bwd_urg_flags",
  "fwd_header_length",
  "bwd_header_length",
  "fwd_packets_per_s",
  "bwd_packets_per_s",
  "min_packet_length",
  "max_packet_length",
  "packet_length_mean",
  "packet_length_std",
  "packet_length_variance",
  "fin_flag_count",
  "syn_flag_count",
  "rst_flag_count",
  "psh_flag_count",
  "ack_flag_count",
  "urg_flag_count",
  "cwe_flag_count",
  "ece_flag_count",
  "down_per_up_ratio",
  "average_packet_size",
  "avg_fwd_segment_size",
  "avg_bwd_segment_size",
  "fwd_header_length1",
  "fwd_avg_bytes_per_bulk",
  "fwd_avg_packets_per_bulk",
  "fwd_avg_bulk_rate",
  "bwd_avg_bytes_per_bulk",
  "bwd_avg_packets_per_bulk",
  "bwd_avg_bulk_rate",
  "subflow_fwd_packets",
  "subflow_fwd_bytes",
  "subflow_bwd_packets",
  "subflow_bwd_bytes",
  "init_win_bytes_forward",
  "init_win_bytes_backward",
  "act_data_pkt_fwd",
  "min_seg_size_forward",
  "active_mean",
  "active_std",
  "active_max",
  "active_min",
  "idle_mean",
  "idle_std",
  "idle_max",
  "idle_min",
] as const;

export interface DemoField {
  key: (typeof SCHEMA_KEYS)[number];
  label: string;
  hint: string;
}

/** The only fields the demo form exposes. Everything else is 0. */
export const DEMO_FIELDS: DemoField[] = [
  {
    key: "destination_port",
    label: "Destination port",
    hint: "e.g. 80 for web, 22 for SSH",
  },
  {
    key: "flow_duration",
    label: "Flow duration (µs)",
    hint: "How long the flow lasted, in microseconds",
  },
  {
    key: "total_fwd_packets",
    label: "Total forward packets",
    hint: "Packets sent by the flow initiator",
  },
  {
    key: "total_backward_packets",
    label: "Total backward packets",
    hint: "Packets sent back by the responder",
  },
  {
    key: "flow_bytes_per_s",
    label: "Flow bytes / second",
    hint: "Throughput of the flow",
  },
  {
    key: "syn_flag_count",
    label: "SYN flag count",
    hint: "Number of packets with the SYN flag set",
  },
];

/** Build the full 78-feature row for the demo probe: the supplied values
 *  win, everything else defaults to 0. Unknown keys are ignored, so a
 *  typo in the form can never smuggle a 79th feature in. */
export function buildDemoFeatureDict(
  values: Partial<Record<string, number>>,
): Record<string, number> {
  const row: Record<string, number> = {};
  for (const key of SCHEMA_KEYS) {
    const value = values[key];
    row[key] =
      typeof value === "number" && Number.isFinite(value) ? value : 0;
  }
  return row;
}
