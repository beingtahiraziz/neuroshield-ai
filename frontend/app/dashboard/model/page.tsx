// AI Model Laboratory — the model as actually built, not as the report
// describes it.
//
// Honesty rules for this page:
//  - The model is a scikit-learn MLP fallback. It is NEVER described as
//    TensorFlow/Keras: the Keras path exists in code but was never run
//    (the TensorFlow wheel could not be installed).
//  - Every evaluation metric shown is labelled "Synthetic — not measured
//    on real CICIDS2017 data". The report's 99.23% / 0.992 macro F1 is
//    NOT shown as a measured result anywhere here.
//  - The "score a flow" demo calls the real POST /api/v1/flows/score
//    endpoint with a full 78-feature row (see lib/modelDemo). When the
//    backend does not answer, the demo shows as unavailable — no score
//    is ever fabricated client-side.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "model", so this
// page highlights as Overview until the shell is extended.

"use client";

import { useState, type FormEvent } from "react";
import { BrainCircuit, FlaskConical } from "lucide-react";
import { ApiError, apiPost } from "@/services/api";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { DEMO_FIELDS, buildDemoFeatureDict } from "@/lib/modelDemo";
import { formatConfidence } from "@/lib/format";

const SYNTHETIC_LABEL =
  "Synthetic — not measured on real CICIDS2017 data";

interface ScoreResponse {
  predicted_class?: string;
  confidence?: number;
  verdict?: string;
  model_version?: string;
  data_source?: string;
  backend?: string;
  model?: string;
}

export default function ModelPage() {
  const { health, score, backendOffline, loading } = useDashboard();

  const [demoValues, setDemoValues] = useState<Record<string, string>>({
    destination_port: "80",
    flow_duration: "100000",
    total_fwd_packets: "20",
    total_backward_packets: "18",
    flow_bytes_per_s: "1200",
    syn_flag_count: "1",
  });
  const [demoResult, setDemoResult] = useState<ScoreResponse | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoBusy, setDemoBusy] = useState(false);

  const runDemo = async (e: FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    setDemoResult(null);
    const numeric: Record<string, number> = {};
    for (const [key, raw] of Object.entries(demoValues)) {
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        setDemoError(`"${key}" must be a number.`);
        return;
      }
      numeric[key] = n;
    }
    setDemoBusy(true);
    try {
      const result = await apiPost<ScoreResponse>("/api/v1/flows/score", {
        feature_dict: buildDemoFeatureDict(numeric),
        flow_id: `demo-probe-${Date.now()}`,
        dst_port: numeric.destination_port,
      });
      setDemoResult(result);
    } catch (err) {
      setDemoError(
        err instanceof ApiError
          ? err.message
          : "Scoring failed — the backend did not answer.",
      );
    } finally {
      setDemoBusy(false);
    }
  };

  const modelHealth = health?.model;

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>AI Model Laboratory</h1>
          <p>
            The detection model as actually built: a scikit-learn MLP
            trained on synthetic data — not TensorFlow, and not yet
            evaluated on real CICIDS2017 data.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Model facts"
            subtitle="What is actually in the repository (ml/)"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <BrainCircuit size={14} aria-hidden="true" /> sklearn MLP
              </span>
            }
          >
            <div className="table-wrap">
              <table className="data">
                <tbody>
                  <tr>
                    <td>Architecture</td>
                    <td className="mono">78 → 256 → 128 → 64 → 5, ReLU, softmax output</td>
                  </tr>
                  <tr>
                    <td>Backend actually used</td>
                    <td>
                      scikit-learn{" "}
                      <span className="mono">MLPClassifier</span>{" "}
                      (hidden layers 256, 128, 64; solver Adam; alpha
                      0.0001; batch size 64)
                    </td>
                  </tr>
                  <tr>
                    <td>TensorFlow / Keras</td>
                    <td>
                      Path exists in code (
                      <span className="mono">ml/train.py</span>) but was
                      never run — the TensorFlow wheel could not be
                      installed in the build VM. Do not describe this model
                      as TensorFlow/Keras.
                    </td>
                  </tr>
                  <tr>
                    <td>Input features</td>
                    <td>
                      78 CICFlowMeter features, canonical order in{" "}
                      <span className="mono">ml/features/schema_78.json</span>
                    </td>
                  </tr>
                  <tr>
                    <td>Classes (5)</td>
                    <td className="mono">
                      BENIGN, PortScan, SYNFlood, BruteForce,
                      PacketInjection
                    </td>
                  </tr>
                  <tr>
                    <td>Model version</td>
                    <td className="mono">v0.1.0-synthetic</td>
                  </tr>
                  <tr>
                    <td>Training data</td>
                    <td>
                      Synthetic only —{" "}
                      <span className="mono">ml/data/synthetic_flows.csv</span>{" "}
                      (1,000 rows, 200 per class). No retrain on real
                      CICIDS2017 has been run yet.
                    </td>
                  </tr>
                  <tr>
                    <td>Weights (serverless)</td>
                    <td className="mono">
                      ml/models/neuroshield_dnn_weights.json
                    </td>
                  </tr>
                  <tr>
                    <td>Serverless engine</td>
                    <td>
                      Pure-stdlib light engine (
                      <span className="mono">ml/inference/light_engine.py</span>
                      ) — no numpy / sklearn in the Vercel function, same
                      weights, same output contract.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Live backend model status"
            subtitle="From GET /health — the backend's own report of what is on disk"
          >
            {loading ? (
              <p className="muted">Checking backend…</p>
            ) : backendOffline || !health ? (
              <EmptyState message="Unavailable — backend offline. The model status appears once the backend answers /health." />
            ) : modelHealth ? (
              <div className="table-wrap">
                <table className="data">
                  <tbody>
                    <tr>
                      <td>Model artefacts present</td>
                      <td className="mono">
                        {modelHealth.artefacts_present === undefined
                          ? "not reported"
                          : modelHealth.artefacts_present
                            ? "yes"
                            : "no"}
                      </td>
                    </tr>
                    <tr>
                      <td>Backend</td>
                      <td className="mono">
                        {modelHealth.backend ?? "not reported"}
                      </td>
                    </tr>
                    <tr>
                      <td>Data source</td>
                      <td className="mono">
                        {modelHealth.data_source ?? "not reported"}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState message="The backend answered /health but reported no model section." />
            )}
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Synthetic evaluation"
            subtitle={SYNTHETIC_LABEL}
          >
            <p className="muted">
              Held-out synthetic evaluation only — the sklearn MLP scored
              1.00 accuracy (200 synthetic flows, 40 per class) on the
              synthetic fixture data. That proves the pipeline runs; it does
              not prove the model detects real attacks. No evaluation on
              real CICIDS2017 data exists yet.
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Precision</th>
                    <th>Recall</th>
                    <th>F1</th>
                    <th>Support</th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    ["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"] as const
                  ).map((cls) => (
                    <tr key={cls}>
                      <td className="mono">{cls}</td>
                      <td className="mono">1.00</td>
                      <td className="mono">1.00</td>
                      <td className="mono">1.00</td>
                      <td className="mono">40</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              Source: <span className="mono">ml/models/dnn_metrics.json</span>{" "}
              (model v0.1.0-synthetic, backend sklearn, data_source
              synthetic). The report&apos;s 99.23% accuracy / 0.992 macro F1
              was never measured on real data and is NOT shown here as a
              result — it is a claim to reproduce on CICIDS2017.
            </p>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Live /score endpoint"
            subtitle="GET /api/v1/score — best effort; the dashboard never depends on it"
          >
            {loading ? (
              <p className="muted">Checking…</p>
            ) : backendOffline ? (
              <EmptyState message="Unavailable — backend offline." />
            ) : score ? (
              <div className="table-wrap">
                <table className="data">
                  <tbody>
                    <tr>
                      <td>Model version</td>
                      <td className="mono">{score.model_version ?? "—"}</td>
                    </tr>
                    <tr>
                      <td>Accuracy (recorded)</td>
                      <td className="mono">
                        {score.accuracy === undefined
                          ? "—"
                          : pct(score.accuracy)}
                      </td>
                    </tr>
                    <tr>
                      <td>Macro F1 (recorded)</td>
                      <td className="mono">
                        {score.macro_f1 === undefined
                          ? "—"
                          : score.macro_f1.toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td>Samples evaluated</td>
                      <td className="mono">
                        {score.n_samples === undefined ? "—" : score.n_samples}
                      </td>
                    </tr>
                    <tr>
                      <td>Data source</td>
                      <td className="mono">
                        {score.data_source ?? "—"}
                      </td>
                    </tr>
                    <tr>
                      <td>Detection rate</td>
                      <td className="mono">
                        {score.detection_rate === undefined
                          ? "—"
                          : pct(score.detection_rate)}
                      </td>
                    </tr>
                    <tr>
                      <td>False positive rate</td>
                      <td className="mono">
                        {score.false_positive_rate === undefined
                          ? "—"
                          : pct(score.false_positive_rate)}
                      </td>
                    </tr>
                    <tr>
                      <td>Latency</td>
                      <td className="mono">
                        {score.latency_ms === undefined
                          ? "—"
                          : `${score.latency_ms} ms`}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState message="The /score endpoint returned no data — the backend has no recorded evaluation metrics to report." />
            )}
            {score?.note ? (
              <p className="muted" style={{ marginBottom: 0 }}>
                {score.note} Source:{" "}
                <span className="mono">ml/models/dnn_metrics.json</span>.
              </p>
            ) : score ? (
              <p className="muted" style={{ marginBottom: 0 }}>
                {SYNTHETIC_LABEL}. Source:{" "}
                <span className="mono">ml/models/dnn_metrics.json</span>.
              </p>
            ) : null}
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Score a flow (demo probe)"
            subtitle="Calls the real POST /api/v1/flows/score endpoint — nothing is faked client-side"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <FlaskConical size={14} aria-hidden="true" /> Demo probe
              </span>
            }
          >
            <p className="muted">
              Enter a few feature values; the other 72 of the 78 features
              are sent as 0. This checks the scoring pipeline end to end —
              it is not a verdict on real traffic, and the result below is
              the backend&apos;s actual response.
            </p>
            {backendOffline ? (
              <EmptyState message="Demo unavailable — backend offline. Scoring needs the backend to answer." />
            ) : (
              <form className="form" onSubmit={(e) => void runDemo(e)}>
                <div className="form-row">
                  {DEMO_FIELDS.slice(0, 2).map((field) => (
                    <label key={field.key}>
                      {field.label}
                      <input
                        type="number"
                        value={demoValues[field.key] ?? ""}
                        onChange={(e) =>
                          setDemoValues((v) => ({
                            ...v,
                            [field.key]: e.target.value,
                          }))
                        }
                      />
                      <span className="muted">{field.hint}</span>
                    </label>
                  ))}
                </div>
                <div className="form-row">
                  {DEMO_FIELDS.slice(2, 4).map((field) => (
                    <label key={field.key}>
                      {field.label}
                      <input
                        type="number"
                        value={demoValues[field.key] ?? ""}
                        onChange={(e) =>
                          setDemoValues((v) => ({
                            ...v,
                            [field.key]: e.target.value,
                          }))
                        }
                      />
                      <span className="muted">{field.hint}</span>
                    </label>
                  ))}
                </div>
                <div className="form-row">
                  {DEMO_FIELDS.slice(4).map((field) => (
                    <label key={field.key}>
                      {field.label}
                      <input
                        type="number"
                        value={demoValues[field.key] ?? ""}
                        onChange={(e) =>
                          setDemoValues((v) => ({
                            ...v,
                            [field.key]: e.target.value,
                          }))
                        }
                      />
                      <span className="muted">{field.hint}</span>
                    </label>
                  ))}
                </div>
                {demoError ? (
                  <p className="error-text" role="alert">
                    {demoError}
                  </p>
                ) : null}
                <div>
                  <Button type="submit" disabled={demoBusy}>
                    {demoBusy ? "Scoring…" : "Score demo flow"}
                  </Button>
                </div>
              </form>
            )}
            {demoResult ? (
              <div className="table-wrap" style={{ marginTop: "0.75rem" }}>
                <table className="data">
                  <tbody>
                    <tr>
                      <td>Predicted class</td>
                      <td className="mono">
                        {demoResult.predicted_class ?? "—"}
                      </td>
                    </tr>
                    <tr>
                      <td>Confidence</td>
                      <td className="mono">
                        {demoResult.confidence === undefined
                          ? "—"
                          : formatConfidence(demoResult.confidence)}
                      </td>
                    </tr>
                    <tr>
                      <td>Verdict</td>
                      <td>
                        <span
                          className={`badge ${demoResult.verdict === "attack" ? "badge-attack" : "badge-benign"}`}
                        >
                          {demoResult.verdict ?? "—"}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <td>Model version</td>
                      <td className="mono">
                        {demoResult.model_version ?? "—"}
                      </td>
                    </tr>
                    <tr>
                      <td>Backend</td>
                      <td className="mono">{demoResult.backend ?? "—"}</td>
                    </tr>
                    <tr>
                      <td>Data source</td>
                      <td className="mono">
                        {demoResult.data_source ?? "—"}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p className="muted" style={{ marginBottom: 0 }}>
                  Demo probe result — the flow above was scored by the live
                  backend from the feature values entered, with the other
                  72 features at 0.
                </p>
              </div>
            ) : null}
          </Card>
        </Reveal>
      </div>
    </>
  );
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}
