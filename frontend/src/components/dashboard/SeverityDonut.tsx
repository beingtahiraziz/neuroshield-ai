// Alerts-by-severity donut (Recharts). Data comes only from real alerts:
// severityDistribution() always returns all four severities (zero counts
// included), so the legend never implies a severity does not exist.
// Renders an empty state when there are no alerts at all.

"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Alert } from "@/types";
import { severityDistribution } from "@/lib/stats";
import { formatInt, pct } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

const SEVERITY_COLORS: Record<string, string> = {
  critical: "#ff263f",
  high: "#e50924",
  medium: "#f59e0b",
  low: "#71717a",
};

const SEVERITY_LABELS: Record<string, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function SeverityDonut({ alerts }: { alerts: Alert[] }) {
  const distribution = severityDistribution(alerts);
  if (distribution.length === 0) {
    return (
      <EmptyState message="No alerts yet — severity breakdown appears once an alert is raised." />
    );
  }
  const total = alerts.length;
  const chartData = distribution.map((entry) => ({
    name: SEVERITY_LABELS[entry.severity],
    value: entry.count,
    severity: entry.severity,
  }));
  return (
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
                background: "#15171d",
                border: "1px solid #292b34",
                borderRadius: "8px",
                color: "#f5f5f7",
                fontFamily: "JetBrains Mono, monospace",
                fontSize: "12px",
              }}
            />
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={82}
              paddingAngle={2}
              strokeWidth={0}
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.severity}
                  fill={SEVERITY_COLORS[entry.severity]}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center" aria-hidden="true">
          <strong>{formatInt(total)}</strong>
          <span>Total</span>
        </div>
      </div>
      <ul className="donut-legend">
        {distribution.map((entry) => (
          <li key={entry.severity}>
            <span
              className="swatch"
              style={{ background: SEVERITY_COLORS[entry.severity] }}
              aria-hidden="true"
            />
            <span className="donut-label">
              {SEVERITY_LABELS[entry.severity]}
            </span>
            <span className="donut-count">{formatInt(entry.count)}</span>
            <span className="donut-pct">
              {total > 0 ? pct(entry.count / total) : "—"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
