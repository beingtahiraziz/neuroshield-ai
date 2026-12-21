// Detection overview — a doughnut of the operational detection stats
// (attack vs benign share of the flows actually loaded), plus a clearly
// separated block for model evaluation metrics.
//
// The model block is labelled SYNTHETIC and is only shown when the
// backend actually reports score values: every model metric so far is
// synthetic-only, never measured on real CICIDS2017 data, and the
// report's 99.23% figure is never shown as a measured result. When the
// backend reports nothing, the block says so instead of showing a
// number.

"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Flow, ModelScore } from "@/types";
import { computeDashboardMetrics } from "@/lib/stats";
import { formatInt, pct } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

function scoreValue(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  return pct(value);
}

export function DetectionOverview({
  flows,
  score,
}: {
  flows: Flow[];
  score: ModelScore | null;
}) {
  const metrics = computeDashboardMetrics(flows);
  const data = [
    { name: "Attacks", value: metrics.attacks },
    { name: "Benign", value: metrics.benign },
  ];

  return (
    <div>
      {metrics.totalFlows === 0 ? (
        <EmptyState message="No flows loaded — the attack/benign split appears once flows are loaded." />
      ) : (
        <div className="donut-wrap">
          <div
            className="donut-chart"
            style={{ width: "100%", maxWidth: 220, height: 200 }}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip
                  formatter={(value: number | string, name: string | number) => [
                    formatInt(Number(value)),
                    name,
                  ]}
                  contentStyle={{
                    background: "#111426",
                    border: "1px solid #252B45",
                    borderRadius: "6px",
                    color: "#F1F3FA",
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: "12px",
                  }}
                />
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={58}
                  outerRadius={82}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  <Cell fill="#EF4444" />
                  <Cell fill="#20C997" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center" aria-hidden="true">
              <strong>{formatInt(metrics.totalFlows)}</strong>
              <span>Flows</span>
            </div>
          </div>
          <ul className="donut-legend">
            <li>
              <span className="swatch" style={{ background: "#EF4444" }} aria-hidden="true" />
              <span className="donut-label">Attacks</span>
              <span className="donut-count">{formatInt(metrics.attacks)}</span>
              <span className="donut-pct">
                {metrics.detectionRate === null
                  ? "—"
                  : pct(metrics.detectionRate)}
              </span>
            </li>
            <li>
              <span className="swatch" style={{ background: "#20C997" }} aria-hidden="true" />
              <span className="donut-label">Benign</span>
              <span className="donut-count">{formatInt(metrics.benign)}</span>
              <span className="donut-pct">
                {metrics.totalFlows > 0
                  ? pct(metrics.benign / metrics.totalFlows)
                  : "—"}
              </span>
            </li>
          </ul>
        </div>
      )}

      <p className="synthetic-note">
        <strong>Model evaluation — synthetic.</strong> All model metrics
        are synthetic-only, not measured on real CICIDS2017 data.
      </p>
      {score === null ||
      (score.detection_rate === undefined &&
        score.false_positive_rate === undefined &&
        score.latency_ms === undefined) ? (
        <p className="muted" style={{ fontSize: "0.88rem", margin: "0.75rem 0 0" }}>
          No model evaluation metrics reported by this backend.
        </p>
      ) : (
        <ul className="health-rows" style={{ marginTop: "0.5rem" }}>
          <li className="health-row">
            <span className="health-label">Detection rate</span>
            <span className="health-value mono">
              {scoreValue(score.detection_rate)}
            </span>
          </li>
          <li className="health-row">
            <span className="health-label">False positive rate</span>
            <span className="health-value mono">
              {scoreValue(score.false_positive_rate)}
            </span>
          </li>
          <li className="health-row">
            <span className="health-label">Scoring latency</span>
            <span className="health-value mono">
              {score.latency_ms === undefined
                ? "—"
                : `${Math.round(score.latency_ms)} ms`}
            </span>
          </li>
        </ul>
      )}
    </div>
  );
}
