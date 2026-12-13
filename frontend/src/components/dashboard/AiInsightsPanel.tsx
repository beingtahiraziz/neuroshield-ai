// AI insights panel — the only place the dashboard shows model evidence.
// The insight is the real per-flow explanation returned by the backend
// (GET /api/v1/flows/{id} → explanation.top_features) for the
// highest-confidence attack flow. Bars are normalised to the largest
// absolute contribution of that one flow. Every other state is honest:
// loading skeleton, no attack flows yet, or no explanation returned.

"use client";

import { formatConfidence } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

export interface FlowInsight {
  flowId: string;
  predictedClass: string;
  confidence: number;
  features: { name: string; contribution: number }[];
}

export function AiInsightsPanel({
  insight,
  loading,
  hasAttackFlows,
}: {
  insight: FlowInsight | null;
  loading: boolean;
  hasAttackFlows: boolean;
}) {
  if (loading) {
    return (
      <div aria-label="Loading AI insights">
        <span className="skeleton" />
        <span
          className="skeleton skeleton-line"
          style={{ marginTop: "0.6rem" }}
        />
        <span
          className="skeleton skeleton-line"
          style={{ marginTop: "0.6rem", width: "55%" }}
        />
      </div>
    );
  }
  if (!hasAttackFlows) {
    return (
      <EmptyState message="No attack flows scored yet — run a scenario and the model's evidence for the top flow appears here." />
    );
  }
  if (insight === null) {
    return (
      <EmptyState message="The backend returned no explanation for the top flow — the verdict stands, but there is no feature evidence to show." />
    );
  }
  const maxAbs = Math.max(
    ...insight.features.map((f) => Math.abs(f.contribution)),
    0,
  );
  return (
    <div>
      <p className="insight-flow mono">
        {insight.predictedClass} · {formatConfidence(insight.confidence)}{" "}
        confidence
        <br />
        <span className="muted">Flow {insight.flowId}</span>
      </p>
      <ul className="insight-list">
        {insight.features.map((feature) => (
          <li key={feature.name}>
            <span className="insight-name mono">{feature.name}</span>
            <span className="insight-track" aria-hidden="true">
              <span
                className={`insight-bar${feature.contribution < 0 ? " negative" : ""}`}
                style={{
                  width:
                    maxAbs > 0
                      ? `${Math.max(Math.round((Math.abs(feature.contribution) / maxAbs) * 100), 4)}%`
                      : "0%",
                }}
              />
            </span>
            <span className="insight-value mono">
              {feature.contribution.toFixed(3)}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted insight-note">
        Top contributing flow features for this verdict, as returned by the
        model explanation — not a score of the whole system.
      </p>
    </div>
  );
}
