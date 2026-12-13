// Traffic-over-time chart (Recharts, already a dependency).
// Renders nothing but an empty state when there are no buckets.

"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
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
    <div style={{ width: "100%", height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={buckets}
          margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
        >
          <CartesianGrid stroke="#2a2a2a" strokeDasharray="3 3" />
          <XAxis
            dataKey="label"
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
          <Area
            type="monotone"
            dataKey="benign"
            stackId="1"
            stroke="#2fbf71"
            fill="#2fbf71"
            fillOpacity={0.25}
            name="Benign"
          />
          <Area
            type="monotone"
            dataKey="attacks"
            stackId="1"
            stroke="#E50914"
            fill="#E50914"
            fillOpacity={0.45}
            name="Attacks"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
