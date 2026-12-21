// Dataset Management — CICIDS2017 facts as they stand in the repo.
//
// Honesty rules for this page:
//  - No retrain on real CICIDS2017 has been run yet; all metrics so far
//    are synthetic-only. That status is stated plainly, not buried.
//  - The file list below was verified against the repo on disk
//    (2026-12-21). CICIDS2017 itself is NOT present — it was never
//    downloaded (~2.8 GB) and is gitignored.
//  - Feature groups are summarised from the canonical 78-feature schema
//    (ml/features/schema_78.json); group counts add up to 78.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "dataset", so this
// page highlights as Overview until the shell is extended.

"use client";

import { Database, FileWarning } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";

const CLASSES = [
  { name: "BENIGN", note: "Normal traffic" },
  { name: "PortScan", note: "Port scanning (Nmap) — the only generator implemented" },
  { name: "SYNFlood", note: "SYN flooding — generator not implemented" },
  { name: "BruteForce", note: "FTP/SSH brute force — generator not implemented" },
  { name: "PacketInjection", note: "Packet injection (Scapy) — generator not implemented" },
] as const;

// Feature groups from ml/features/schema_78.json (canonical CICIDS2017 /
// CICFlowMeter order). Counts sum to 78.
const FEATURE_GROUPS = [
  {
    name: "Identity & timing",
    count: 2,
    examples: "Destination Port, Flow Duration",
  },
  {
    name: "Packet counts & lengths",
    count: 18,
    examples:
      "Total Fwd/Backward Packets, Total Length of Fwd/Bwd Packets, Fwd/Bwd Packet Length Max/Min/Mean/Std, Min/Max/Mean/Std/Variance Packet Length, Average Packet Size",
  },
  {
    name: "Rates",
    count: 4,
    examples: "Flow Bytes/s, Flow Packets/s, Fwd/Bwd Packets/s",
  },
  {
    name: "Inter-arrival times",
    count: 14,
    examples:
      "Flow IAT Mean/Std/Max/Min, Fwd IAT Total/Mean/Std/Max/Min, Bwd IAT Total/Mean/Std/Max/Min",
  },
  {
    name: "TCP flags",
    count: 12,
    examples:
      "Fwd/Bwd PSH/URG Flags, FIN/SYN/RST/PSH/ACK/URG/CWE/ECE Flag Count",
  },
  {
    name: "Headers & segment sizes",
    count: 6,
    examples:
      "Fwd/Bwd Header Length, Avg Fwd/Bwd Segment Size, Fwd Header Length.1, min_seg_size_forward",
  },
  {
    name: "Bulk transfer",
    count: 6,
    examples:
      "Fwd/Bwd Avg Bytes/Packets/Bulk, Fwd/Bwd Avg Bulk Rate",
  },
  {
    name: "Subflows",
    count: 4,
    examples: "Subflow Fwd/Bwd Packets, Subflow Fwd/Bwd Bytes",
  },
  {
    name: "Window sizes & data packets",
    count: 3,
    examples:
      "Init_Win_bytes_forward, Init_Win_bytes_backward, act_data_pkt_fwd",
  },
  {
    name: "Active / idle times",
    count: 8,
    examples: "Active Mean/Std/Max/Min, Idle Mean/Std/Max/Min",
  },
  {
    name: "Direction ratio",
    count: 1,
    examples: "Down/Up Ratio",
  },
] as const;

export default function DatasetPage() {
  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Dataset Management</h1>
          <p>
            CICIDS2017 — the dataset the model is meant to be trained and
            evaluated on, and the honest status of where that stands.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Dataset status"
            subtitle="The one fact that matters most"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <FileWarning size={14} aria-hidden="true" /> Retrain pending
              </span>
            }
          >
            <div className="banner banner-muted" role="note">
              <strong>
                No retrain on real CICIDS2017 has been run yet — all metrics
                so far are synthetic-only.
              </strong>{" "}
              The model in production (v0.1.0-synthetic) was trained on{" "}
              <span className="mono">ml/data/synthetic_flows.csv</span>{" "}
              (1,000 synthetic rows). Retrain on the real CICIDS2017 corpus
              is pending, and the report&apos;s 99.23% / 0.992 figures must
              not be presented as measured results until that retrain runs.
            </div>
            <div className="table-wrap">
              <table className="data">
                <tbody>
                  <tr>
                    <td>Dataset</td>
                    <td>
                      CICIDS2017 — flow-based intrusion detection dataset
                      from the Canadian Institute for Cybersecurity
                    </td>
                  </tr>
                  <tr>
                    <td>Source</td>
                    <td className="mono">
                      https://www.unb.ca/cic/datasets/ids-2017.html
                    </td>
                  </tr>
                  <tr>
                    <td>Size</td>
                    <td>~2.8 GB download — too large for the build VM, so it was never downloaded here</td>
                  </tr>
                  <tr>
                    <td>Features</td>
                    <td>78 flow features, extracted by CICFlowMeter</td>
                  </tr>
                  <tr>
                    <td>Classes</td>
                    <td>5 — BENIGN, PortScan, SYNFlood, BruteForce, PacketInjection</td>
                  </tr>
                  <tr>
                    <td>Real data in repo</td>
                    <td>
                      None. CICIDS2017 files are gitignored (
                      <span className="mono">ml/data/</span>) and are never
                      committed; when available, the exact files and SHA-256
                      checksums used must be recorded in{" "}
                      <span className="mono">ml/models/registry.json</span>{" "}
                      via <span className="mono">python -m ml.train --csv &lt;path&gt;</span>.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Classes"
            subtitle="The five classes the model predicts"
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {CLASSES.map((cls) => (
                    <tr key={cls.name}>
                      <td className="mono">{cls.name}</td>
                      <td>{cls.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Feature groups"
            subtitle="The 78 CICFlowMeter features at a high level — groups sum to 78"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <Database size={14} aria-hidden="true" /> 78 features
              </span>
            }
          >
            <p className="muted">
              Full canonical order lives in{" "}
              <span className="mono">ml/features/schema_78.json</span> —
              training and live inference must use that exact order. For
              real traffic, features must come from CICFlowMeter (Java), the
              extractor used for CICIDS2017; the Python streaming extractor
              in <span className="mono">ml/features/streaming.py</span> is a
              fallback for demos and tests only.
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Group</th>
                    <th>Features</th>
                    <th>Examples</th>
                  </tr>
                </thead>
                <tbody>
                  {FEATURE_GROUPS.map((group) => (
                    <tr key={group.name}>
                      <td>{group.name}</td>
                      <td className="mono">{group.count}</td>
                      <td>{group.examples}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>Total</strong>
                    </td>
                    <td className="mono">
                      <strong>78</strong>
                    </td>
                    <td>—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Dataset files in the repo"
            subtitle="Verified against the repo on disk — only files that actually exist are listed"
          >
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>File</th>
                    <th>What it is</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="mono">ml/data/synthetic_flows.csv</td>
                    <td>
                      1,000 synthetic rows (200 per class), generated by{" "}
                      <span className="mono">ml/data/generate_synthetic.py</span>.
                      Labelled SYNTHETIC in the file header and the
                      data_source column — NOT CICIDS2017, NOT real traffic.
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">ml/data/generate_synthetic.py</td>
                    <td>
                      The synthetic generator (simple class-conditional
                      distributions, deliberately class-distinctive so the
                      pipeline can be exercised end to end).
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">ml/features/schema_78.json</td>
                    <td>
                      Canonical 78-feature CICIDS2017 schema — single source
                      of truth for feature order.
                    </td>
                  </tr>
                  <tr>
                    <td className="mono">ml/models/registry.json</td>
                    <td>
                      Model versions + measured metrics only. Notes that the
                      report&apos;s 99.23% / 0.992 claim is a claim to
                      reproduce on CICIDS2017, not a result recorded here.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              No CICIDS2017 CSV is present in the repo. Download it from the
              Canadian Institute for Cybersecurity link above when a retrain
              is planned — it is ~2.8 GB and stays local only.
            </p>
          </Card>
        </Reveal>
      </div>
    </>
  );
}
