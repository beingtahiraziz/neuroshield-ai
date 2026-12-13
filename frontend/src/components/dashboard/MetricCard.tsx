import type { ReactNode } from "react";

interface MetricCardProps {
  label: string;
  /** Already-formatted value (e.g. "1,234" or "—"). */
  value: string;
  sub?: string;
  tone?: "default" | "danger" | "ok";
  /** Small inline SVG shown in the tinted icon square. */
  icon?: ReactNode;
  /** While true, renders a shimmer skeleton instead of a value — the card
   *  never shows a placeholder number while data is still loading. */
  loading?: boolean;
  /** 0..1 share of the dashboard max, for the bar under the value.
   *  Computed from REAL flows only; omitted (null) when there is no data. */
  ratio?: number | null;
}

/** One dashboard KPI. Renders "—" (via the caller) when there is no
 *  data yet — a metric card never invents a number. */
export function MetricCard({
  label,
  value,
  sub,
  tone = "default",
  icon,
  loading = false,
  ratio = null,
}: MetricCardProps) {
  return (
    <div className={`card metric kpi-card tone-${tone}`}>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {icon ? (
          <span className="kpi-icon" aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </div>
      {loading ? (
        <span className="skeleton" aria-label="Loading" />
      ) : (
        <strong>{value}</strong>
      )}
      {sub ? <span className="kpi-sub">{sub}</span> : null}
      {!loading && ratio !== null ? (
        <span className="metric-bar" aria-hidden="true">
          <span style={{ width: `${Math.round(ratio * 100)}%` }} />
        </span>
      ) : null}
    </div>
  );
}
