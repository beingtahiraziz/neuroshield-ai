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
  BENIGN: "#2fbf71",
  PortScan: "#E50914",
  SYNFlood: "#8B0000",
  BruteForce: "#e0a100",
  PacketInjection: "#9a9a9a",
};

export function ClassChart({ distribution }: { distribution: ClassCount[] }) {
  if (distribution.length === 0) {
    return <EmptyState message="No classified flows yet." />;
  }
  return (
    <div style={{ width: "100%", height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={distribution}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid stroke="#232323" strokeDasharray="3 3" />
          <XAxis
            dataKey="predicted_class"
            stroke="#9a9a9a"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <YAxis
            stroke="#9a9a9a"
            allowDecimals={false}
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              background: "#141414",
              border: "1px solid #2a2a2a",
              color: "#fff",
              fontFamily: "JetBrains Mono, monospace",
            }}
          />
          <Bar dataKey="count" name="Flows">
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
