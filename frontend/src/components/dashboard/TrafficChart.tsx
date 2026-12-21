// Threat trends over time — a line chart (Recharts) over the loaded
// flows bucketed by time. Renders nothing but an empty state when there
// are no buckets. Respects the dashboard time filter, because the
// buckets are computed from the already-filtered flow list.

"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
        <LineChart
          data={buckets}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid stroke="#252B45" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
            stroke="#9299B0"
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <YAxis
            stroke="#9299B0"
            allowDecimals={false}
            tick={{ fontFamily: "JetBrains Mono, monospace", fontSize: 11 }}
          />
          <Tooltip
            cursor={{ stroke: "#252B45" }}
            contentStyle={{
              background: "#111426",
              border: "1px solid #252B45",
              borderRadius: "6px",
              color: "#F1F3FA",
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
          <Line
            type="monotone"
            dataKey="benign"
            stroke="#20C997"
            strokeWidth={2}
            dot={false}
            name="Benign"
          />
          <Line
            type="monotone"
            dataKey="attacks"
            stroke="#EF4444"
            strokeWidth={2}
            dot={false}
            name="Attacks"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
