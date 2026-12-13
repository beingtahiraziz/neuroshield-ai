interface MetricCardProps {
  label: string;
  /** Already-formatted value (e.g. "1,234" or "—"). */
  value: string;
  sub?: string;
  tone?: "default" | "danger" | "ok";
}

/** One dashboard metric. Renders "—" (via the caller) when there is no
 *  data yet — a metric card never invents a number. */
export function MetricCard({
  label,
  value,
  sub,
  tone = "default",
}: MetricCardProps) {
  return (
    <div className={`card metric tone-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {sub ? <span className="metric-sub">{sub}</span> : null}
    </div>
  );
}
