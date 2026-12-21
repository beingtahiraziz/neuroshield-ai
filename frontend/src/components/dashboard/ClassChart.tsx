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
  BENIGN: "#20C997",
  PortScan: "#EF4444",
  SYNFlood: "#F97316",
  BruteForce: "#F5B942",
  PacketInjection: "#38BDF8",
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
          <CartesianGrid stroke="#252B45" strokeDasharray="3 3" />
          <XAxis
            dataKey="predicted_class"
            stroke="#9299B0"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <YAxis
            stroke="#9299B0"
            allowDecimals={false}
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: "rgba(66, 104, 213, 0.08)" }}
            contentStyle={{
              background: "#111426",
              border: "1px solid #252B45",
              borderRadius: "6px",
              color: "#F1F3FA",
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
