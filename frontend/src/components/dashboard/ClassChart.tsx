// Class-distribution chart (Recharts, already a dependency).
// Renders nothing but an empty state when there are no flows.

"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ClassCount } from "@/lib/stats";
import { EmptyState } from "@/components/ui/EmptyState";

const CLASS_COLORS: Record<string, string> = {
  BENIGN: "#22c55e",
  PortScan: "#ff263f",
  SYNFlood: "#e50924",
  BruteForce: "#f59e0b",
  PacketInjection: "#8a8a92",
};

export function ClassChart({ distribution }: { distribution: ClassCount[] }) {
  if (distribution.length === 0) {
    return <EmptyState message="No classified flows yet." />;
  }
  return (
    <div style={{ width: "100%", height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={distribution}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid stroke="#1e1e20" strokeDasharray="3 3" />
          <XAxis
            dataKey="predicted_class"
            stroke="#8a8a92"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <YAxis
            stroke="#8a8a92"
            allowDecimals={false}
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: "rgba(255, 255, 255, 0.03)" }}
            contentStyle={{
              background: "#0a0a0b",
              border: "1px solid #1e1e20",
              borderRadius: "8px",
              color: "#fff",
              fontFamily: "JetBrains Mono, monospace",
              fontSize: "12px",
            }}
          />
          <Bar
            dataKey="count"
            name="Flows"
            maxBarSize={36}
            radius={[6, 6, 0, 0]}
          >
            {distribution.map((entry) => (
              <Cell
                key={entry.predicted_class}
                fill={CLASS_COLORS[entry.predicted_class] ?? "#9a9a9a"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
