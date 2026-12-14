// Traffic-over-time chart (Recharts, already a dependency).
// Renders nothing but an empty state when there are no buckets.

"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TimeBucket } from "@/lib/stats";
import { EmptyState } from "@/components/ui/EmptyState";

export function TrafficChart({ buckets }: { buckets: TimeBucket[] }) {
  if (buckets.length === 0) {
    return (
      <EmptyState message="No traffic yet — flows will appear here once the sandbox is running." />
    );
  }
  return (
    <div style={{ width: "100%", height: 280 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={buckets}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid stroke="#E5E5E5" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            stroke="#78716C"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <YAxis
            stroke="#78716C"
            allowDecimals={false}
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: "rgba(0, 0, 0, 0.03)" }}
            contentStyle={{
              background: "#ffffff",
              border: "1px solid #E5E5E5",
              borderRadius: "8px",
              color: "#111111",
              fontFamily: "JetBrains Mono, monospace",
              fontSize: "12px",
            }}
          />
          <Legend
            iconType="plainline"
            wrapperStyle={{
              fontFamily: "JetBrains Mono, monospace",
              fontSize: 11,
            }}
          />
          <Area
            type="monotone"
            dataKey="benign"
            stackId="1"
            stroke="#22c55e"
            fill="#22c55e"
            fillOpacity={0.25}
            name="Benign"
          />
          <Area
            type="monotone"
            dataKey="attacks"
            stackId="1"
            stroke="#ff263f"
            fill="#ff263f"
            fillOpacity={0.45}
            name="Attacks"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
