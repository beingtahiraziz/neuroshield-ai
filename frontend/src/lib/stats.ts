// Pure dashboard helpers — no API, no React. Everything here is computed
// from real flows only; zero flows means zero counts and null rates, never
// invented numbers. Covered by tests/stats.test.ts.

import type { Flow, TrafficClass, Verdict } from "@/types";

export interface DashboardMetrics {
  totalFlows: number;
  attacks: number;
  benign: number;
  /** attacks / totalFlows, or null when there are no flows yet. */
  detectionRate: number | null;
}

export function computeDashboardMetrics(flows: Flow[]): DashboardMetrics {
  const totalFlows = flows.length;
  const attacks = flows.filter((f) => f.verdict === "attack").length;
  const benign = totalFlows - attacks;
  return {
    totalFlows,
    attacks,
    benign,
    detectionRate: totalFlows > 0 ? attacks / totalFlows : null,
  };
}

export interface TimeBucket {
  /** Bucket label, e.g. "23:41". */
  label: string;
  /** Bucket start as an ISO string (stable key for React). */
  key: string;
  total: number;
  attacks: number;
  benign: number;
}

/**
 * Group flows into `bucketCount` equal time buckets spanning from the
 * earliest flow to the latest. Returns [] when there are no flows.
 * Buckets are labelled with the local HH:MM of the bucket start.
 */
export function bucketFlowsByTime(
  flows: Flow[],
  bucketCount = 12,
): TimeBucket[] {
  if (flows.length === 0) return [];
  const times = flows
    .map((f) => new Date(f.captured_at).getTime())
    .filter(Number.isFinite);
  if (times.length === 0) return [];
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = Math.max(max - min, 60_000); // At least one minute wide.
  const width = span / bucketCount;

  const buckets: TimeBucket[] = Array.from({ length: bucketCount }, (_, i) => {
    const start = min + i * width;
    const d = new Date(start);
    const label = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return {
      label,
      key: new Date(start).toISOString(),
      total: 0,
      attacks: 0,
      benign: 0,
    };
  });

  for (const flow of flows) {
    const t = new Date(flow.captured_at).getTime();
    if (!Number.isFinite(t)) continue;
    const idx = Math.min(Math.floor((t - min) / width), bucketCount - 1);
    const bucket = buckets[idx];
    bucket.total += 1;
    if (flow.verdict === "attack") bucket.attacks += 1;
    else bucket.benign += 1;
  }
  return buckets;
}

export interface ClassCount {
  predicted_class: TrafficClass;
  count: number;
}

/** Count flows per predicted class, most common first. */
export function classDistribution(flows: Flow[]): ClassCount[] {
  const counts = new Map<TrafficClass, number>();
  for (const flow of flows) {
    counts.set(
      flow.predicted_class,
      (counts.get(flow.predicted_class) ?? 0) + 1,
    );
  }
  return Array.from(counts.entries())
    .map(([predicted_class, count]) => ({ predicted_class, count }))
    .sort((a, b) => b.count - a.count);
}

export interface FlowSearch {
  /** Free text matched against id, class, and port. */
  text?: string;
  predicted_class?: TrafficClass | "all";
  verdict?: Verdict | "all";
  /** Destination port, exact match; empty string means "any". */
  dst_port?: string;
}

/** Client-side search/filter over already-loaded flows. */
export function filterFlows(flows: Flow[], search: FlowSearch): Flow[] {
  const needle = (search.text ?? "").trim().toLowerCase();
  const port = (search.dst_port ?? "").trim();
  return flows.filter((flow) => {
    if (search.predicted_class && search.predicted_class !== "all") {
      if (flow.predicted_class !== search.predicted_class) return false;
    }
    if (search.verdict && search.verdict !== "all") {
      if (flow.verdict !== search.verdict) return false;
    }
    if (port.length > 0 && String(flow.dst_port) !== port) return false;
    if (needle.length > 0) {
      const haystack =
        `${flow.id} ${flow.predicted_class} ${flow.dst_port}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}
