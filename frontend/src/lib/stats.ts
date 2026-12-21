// Pure dashboard helpers — no API, no React. Everything here is computed
// from real flows only; zero flows means zero counts and null rates, never
// invented numbers. Covered by tests/stats.test.ts.

import type {
  Alert,
  AlertSeverity,
  Flow,
  TrafficClass,
  Verdict,
} from "@/types";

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

export interface SeverityCount {
  severity: AlertSeverity;
  count: number;
}

const SEVERITY_ORDER: AlertSeverity[] = ["critical", "high", "medium", "low"];

/** Count alerts per severity, always in critical → low order and always
 *  with all four severities present (zero counts included) so the donut
 *  legend never implies a severity does not exist. [] only means no
 *  alerts at all — callers render an empty state then. */
export function severityDistribution(alerts: Alert[]): SeverityCount[] {
  if (alerts.length === 0) return [];
  const counts = new Map<AlertSeverity, number>();
  for (const alert of alerts) {
    counts.set(alert.severity, (counts.get(alert.severity) ?? 0) + 1);
  }
  return SEVERITY_ORDER.map((severity) => ({
    severity,
    count: counts.get(severity) ?? 0,
  }));
}

export interface ThreatRow {
  predicted_class: TrafficClass;
  /** Attack flows of this class. */
  count: number;
  /** Share of all attack flows, 0..1. */
  share: number;
  /** ISO timestamp of the most recent flow of this class, or null. */
  lastSeen: string | null;
  /** Most common destination port of this class, or null. */
  topPort: number | null;
}

/** Aggregate attack flows by predicted class — the "top active threats"
 *  table. Most common class first. Empty input returns [] (empty state),
 *  never invented rows. */
export function topThreats(flows: Flow[]): ThreatRow[] {
  const attacks = flows.filter((f) => f.verdict === "attack");
  if (attacks.length === 0) return [];
  const byClass = new Map<
    TrafficClass,
    { count: number; lastSeen: number; ports: Map<number, number> }
  >();
  for (const flow of attacks) {
    let entry = byClass.get(flow.predicted_class);
    if (!entry) {
      entry = { count: 0, lastSeen: 0, ports: new Map() };
      byClass.set(flow.predicted_class, entry);
    }
    entry.count += 1;
    const t = new Date(flow.captured_at).getTime();
    if (Number.isFinite(t) && t > entry.lastSeen) entry.lastSeen = t;
    entry.ports.set(flow.dst_port, (entry.ports.get(flow.dst_port) ?? 0) + 1);
  }
  return Array.from(byClass.entries())
    .map(([predicted_class, entry]) => {
      let topPort: number | null = null;
      let topPortCount = 0;
      entry.ports.forEach((count, port) => {
        if (count > topPortCount) {
          topPort = port;
          topPortCount = count;
        }
      });
      return {
        predicted_class,
        count: entry.count,
        share: entry.count / attacks.length,
        lastSeen:
          entry.lastSeen > 0 ? new Date(entry.lastSeen).toISOString() : null,
        topPort,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Newest flows first (by captured_at), capped at `limit`. Flows with an
 *  unparseable timestamp sort last. Used for the recent-activity table. */
export function recentActivity(flows: Flow[], limit = 8): Flow[] {
  return [...flows]
    .sort((a, b) => {
      const ta = new Date(a.captured_at).getTime();
      const tb = new Date(b.captured_at).getTime();
      const na = Number.isFinite(ta) ? ta : -Infinity;
      const nb = Number.isFinite(tb) ? tb : -Infinity;
      return nb - na;
    })
    .slice(0, limit);
}

export interface OverviewKpis {
  /** Every flow loaded. */
  totalFlows: number;
  /** Flows with verdict = attack. */
  detectedThreats: number;
  /** Attack flows classified PortScan. */
  portScanEvents: number;
  /** Attack flows classified as anything other than PortScan — the
   *  "suspicious" remainder once port scans are counted separately. */
  suspiciousTraffic: number;
  /** Flows with verdict = benign. */
  benignTraffic: number;
}

/** The five overview KPIs, computed from real flows only. Zero flows
 *  means all zeros — never an invented number. */
export function computeOverviewKpis(flows: Flow[]): OverviewKpis {
  const totalFlows = flows.length;
  const attacks = flows.filter((f) => f.verdict === "attack");
  const portScanEvents = attacks.filter(
    (f) => f.predicted_class === "PortScan",
  ).length;
  return {
    totalFlows,
    detectedThreats: attacks.length,
    portScanEvents,
    suspiciousTraffic: attacks.length - portScanEvents,
    benignTraffic: totalFlows - attacks.length,
  };
}

const CLASS_ORDER: TrafficClass[] = [
  "BENIGN",
  "PortScan",
  "SYNFlood",
  "BruteForce",
  "PacketInjection",
];

/** Count flows per predicted class in fixed class order, always with
 *  all five classes present (zero counts included) so the bar chart
 *  never implies a class does not exist. */
export function classBreakdown(flows: Flow[]): ClassCount[] {
  const counts = new Map<TrafficClass, number>();
  for (const flow of flows) {
    counts.set(
      flow.predicted_class,
      (counts.get(flow.predicted_class) ?? 0) + 1,
    );
  }
  return CLASS_ORDER.map((predicted_class) => ({
    predicted_class,
    count: counts.get(predicted_class) ?? 0,
  }));
}

export type TimeRangeMode = "all" | "today" | "last24h" | "custom";

export interface TimeRangeBounds {
  /** ISO-8601 lower bound on captured_at, or null for "no lower bound". */
  from: string | null;
  /** ISO-8601 upper bound on captured_at, or null for "no upper bound". */
  to: string | null;
}

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

/**
 * Resolve a dashboard time range to the from/to bounds sent to the
 * flows API. "all" means no bounds (every loaded flow). "today" is
 * midnight → now (local time); "last24h" is now − 24h → now; "custom"
 * spans whole days from `customFrom` to `customTo` (YYYY-MM-DD dates,
 * either end may be omitted). An invalid custom date falls back to no
 * bound on that end rather than inventing one.
 */
export function timeRangeBounds(
  mode: TimeRangeMode,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
): TimeRangeBounds {
  if (mode === "all") return { from: null, to: null };
  if (mode === "today") {
    return { from: startOfDay(now).toISOString(), to: now.toISOString() };
  }
  if (mode === "last24h") {
    return {
      from: new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString(),
      to: now.toISOString(),
    };
  }
  const fromDate = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
  const toDate = customTo ? new Date(`${customTo}T00:00:00`) : null;
  return {
    from:
      fromDate !== null && Number.isFinite(fromDate.getTime())
        ? startOfDay(fromDate).toISOString()
        : null,
    to:
      toDate !== null && Number.isFinite(toDate.getTime())
        ? endOfDay(toDate).toISOString()
        : null,
  };
}

export interface FlowSearch {
  /** Free text matched against id, class, port, and source/destination IP. */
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
        `${flow.id} ${flow.predicted_class} ${flow.dst_port} ${flow.src_ip ?? ""} ${flow.dst_ip ?? ""}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}
