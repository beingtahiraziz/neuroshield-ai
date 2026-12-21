// Threat distribution by severity — a radar chart (Recharts) over the
// real alert severity counts. Renders an empty state when there are no
// alerts at all; a severity with zero alerts still plots at zero, so
// the shape never implies a severity does not exist.

"use client";

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import type { Alert } from "@/types";
import { severityDistribution } from "@/lib/stats";
import { formatInt } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

const SEVERITY_LABELS: Record<string, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function SeverityRadar({ alerts }: { alerts: Alert[] }) {
  const distribution = severityDistribution(alerts);
  if (distribution.length === 0) {
    return (
      <EmptyState message="No alerts yet — the severity radar appears once an alert is raised." />
    );
  }
  const data = distribution.map((entry) => ({
    severity: SEVERITY_LABELS[entry.severity],
    count: entry.count,
  }));
  return (
    <div style={{ width: "100%", height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} margin={{ top: 8, right: 24, bottom: 8, left: 24 }}>
          <PolarGrid stroke="#252B45" />
          <PolarAngleAxis
            dataKey="severity"
            stroke="#9299B0"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <PolarRadiusAxis
            stroke="#252B45"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 10, fill: "#9299B0" }}
            allowDecimals={false}
          />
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
          <Radar
            name="Alerts"
            dataKey="count"
            stroke="#668BFF"
            fill="#4268D5"
            fillOpacity={0.3}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
