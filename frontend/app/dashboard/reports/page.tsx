// Reports — data exports plus the December 2026 report audit, stated
// exactly as the audit found it. No report content is invented here:
// the audit summary below copies the audit file's facts, and the export
// buttons call the existing backend CSV endpoints.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "reports", so this
// page highlights as Overview until the shell is extended.

"use client";

import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { ApiError, exportAlertsCsv, exportFlowsCsv } from "@/services/api";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";

const CRITICAL_GAPS = [
  {
    title: "1. The 99.23% accuracy / 0.992 macro F1 was never measured on real data",
    body: "The report claims the model was trained on CICIDS2017 and scored 99.23% accuracy and 0.992 macro F1 on a held-out test set of 3,000 flows. In fact the figure was never reproduced: all model metrics so far are synthetic-only (the sklearn MLP scored 1.0 on synthetic held-out data, which proves the pipeline runs, not that the model detects real attacks). No retrain on the real CICIDS2017 corpus has been done. Fix: retrain on real CICIDS2017, or relabel the numbers honestly as illustrative targets from the synthetic pipeline.",
  },
  {
    title: "2. The model is described as TensorFlow/Keras — it is actually an sklearn MLP",
    body: "The report describes a TensorFlow/Keras deep neural network (78 → 256 → 128 → 64 → 5, Adam, batch normalisation, dropout). The TensorFlow wheel could not be installed, so the built model is an sklearn MLP fallback; the Keras path is ready in code but was never run. The newest build exports the MLP weights to a plain JSON file and scores with a pure-stdlib engine. Fix: describe the model that was actually trained and evaluated.",
  },
  {
    title: "3. Three of the four attack generators were never implemented",
    body: "The report says port scanning, SYN flooding, brute force and packet injection are all implemented and tested. SYN flood, brute-force and packet-injection generators were blocked by a safety flag and exist only as documented skeletons. Only the port-scan generator is real. Fix: implement the three (with the operator-confirmation safety control the report describes) and test them, or narrow the scope honestly — port scan implemented and demonstrated; the other three designed, with implementation as future work.",
  },
  {
    title: "4. The Docker sandbox was never run live",
    body: "The report says the sandbox was verified by bringing the Docker environment up and confirming the target services were reachable only from within the internal network. Docker is not installed in the build machine, so the sandbox, Nmap and tcpreplay were never run live. The sandbox exists as Docker Compose definitions, not as a verified running environment. Fix: run it once on a machine with Docker and record the evidence, or soften the claim to “defined in Docker Compose; live execution pending”.",
  },
  {
    title: "5. “Live verdicts over WebSocket” is not what the system does today",
    body: "The report says verdicts are streamed over a WebSocket channel and appear on the dashboard within a fraction of a second. The newest build replaced WebSocket with a 2-second polling feed, and no backend is hosted right now — the live dashboard shows “Backend offline”. Fix: update these sections to polling, and state the backend hosting status plainly.",
  },
] as const;

const MEDIUM_FINDINGS = [
  "6. The test set is perfectly balanced (600 flows per class), but §3.5 says benign traffic dominates — one sentence explaining how the balanced test set was sampled would close the gap.",
  "7. The comparison table (§4.3.1, Table 8) needs a citation check — the literature values quoted (Vinayakumar et al., Shone et al., Yin et al.) should each be verified against the actual paper.",
  "8. The hardware table (§4.1.1, Table 5) is unverified — confirm “8-core CPU, 16 GB RAM, 256 GB SSD” is the machine the work was actually done on, or correct it.",
  "9. §4.6 Limitations does not mention the real limitations — it says nothing about the synthetic-only metrics, the three unimplemented generators, or the sandbox never having run. Those are the limitations an examiner actually needs to see.",
] as const;

const CHECKS_OUT = [
  "The arithmetic is right — 2,977 correct out of 3,000 = 99.23%; per-class precision/recall/F1 match the raw counts (e.g. BENIGN 584/600 = 97.3% recall, 584/591 = 98.8% precision); the macro F1 averages to 0.992. The numbers are internally consistent — the problem is provenance, not maths.",
  "Structure is complete — all six chapters, table of contents, lists of figures/tables/abbreviations, references and Appendix A are present and consistent.",
  "The architecture description matches the built system — 78 CICFlowMeter/CICIDS2017 features, five classes (BENIGN, PortScan, SYNFlood, BruteForce, PacketInjection), DVWA + FTP/SSH targets, the 172.30.0.0/24 internal network.",
  "Task distribution (Table 9) matches the team split — Tahir leading research, dataset, model and dashboard; Muhammad Sohail leading the sandbox and attack generator.",
  "§3.8’s demo-vs-live distinction is honest and worth keeping as the model for the fixes above.",
] as const;

const HONEST_LIMITS = [
  "All model metrics are synthetic-only — no evaluation on real CICIDS2017 data exists yet.",
  "The model is a scikit-learn MLP, not TensorFlow/Keras.",
  "Only 1 of 4 attack generators is implemented (port scan); SYN flood, brute force and packet injection are not implemented.",
  "The Docker sandbox was never run live — defined in Docker Compose only.",
  "The dashboard uses 2-second polling, not WebSocket streaming.",
] as const;

export default function ReportsPage() {
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"flows" | "alerts" | null>(null);

  const runExport = async (kind: "flows" | "alerts") => {
    setExportError(null);
    setExporting(kind);
    try {
      if (kind === "flows") await exportFlowsCsv();
      else await exportAlertsCsv();
    } catch (err) {
      setExportError(
        err instanceof ApiError
          ? err.message
          : "Export failed — the backend did not answer.",
      );
    } finally {
      setExporting(null);
    }
  };

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Reports</h1>
          <p>
            Export the data the dashboard holds, and read what the December
            2026 audit of the FYP report actually found — gaps and all.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Export data"
            subtitle="Full CSV export from the backend (not just the rows loaded in the browser)"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <Download size={14} aria-hidden="true" /> CSV
              </span>
            }
          >
            <p className="muted">
              These downloads come from the backend&apos;s export endpoints,
              so they cover the full stored set — unlike the flows table
              export, which covers only the rows loaded in the browser.
            </p>
            {exportError ? (
              <p className="error-text" role="alert">
                {exportError}
              </p>
            ) : null}
            <div className="panel-row">
              <Button
                size="small"
                onClick={() => void runExport("flows")}
                disabled={exporting !== null}
              >
                {exporting === "flows" ? "Exporting…" : "Export flows (CSV)"}
              </Button>
              <Button
                variant="secondary"
                size="small"
                onClick={() => void runExport("alerts")}
                disabled={exporting !== null}
              >
                {exporting === "alerts" ? "Exporting…" : "Export alerts (CSV)"}
              </Button>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="December 2026 report audit"
            subtitle="NeuroShield_AI_FYP_Report.pdf (50 pages, shared 13 December 2026), checked 21 December 2026 against what was actually built"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <FileText size={14} aria-hidden="true" /> Audit summary
              </span>
            }
          >
            <p className="muted">
              One-line verdict: the report is well structured and its maths
              checks out — but five of its central claims describe the
              system as designed, not as built. An examiner who asks to see
              the evidence behind them would find gaps.
            </p>
            <h3>Critical — fix before submission</h3>
            <ol className="timeline">
              {CRITICAL_GAPS.map((gap) => (
                <li key={gap.title}>
                  <h3>{gap.title}</h3>
                  <p>{gap.body}</p>
                </li>
              ))}
            </ol>
            <h3>Medium — worth fixing</h3>
            <ul>
              {MEDIUM_FINDINGS.map((finding) => (
                <li key={finding} className="muted">
                  {finding}
                </li>
              ))}
            </ul>
            <h3>Checked and correct — no action needed</h3>
            <ul>
              {CHECKS_OUT.map((item) => (
                <li key={item} className="muted">
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Honest limits"
            subtitle="The limits the report and the dashboard must both state"
          >
            <ul>
              {HONEST_LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
            <p className="muted" style={{ marginBottom: 0 }}>
              Full audit:{" "}
              <span className="mono">
                NeuroShield_Report_Audit_2026-12-21.md
              </span>
              . Suggested order of work: retrain on real CICIDS2017 (or
              relabel the results), implement or de-scope the three attack
              generators, run the Docker sandbox once with evidence, then
              fix the WebSocket/polling wording and the limitations section.
            </p>
          </Card>
        </Reveal>
      </div>
    </>
  );
}
