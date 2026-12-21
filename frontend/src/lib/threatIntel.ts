// Threat-intelligence helpers — pure functions over flows and alerts
// already loaded by the dashboard. Nothing here invents data: every row
// and every feed entry traces back to a real loaded flow or alert, and
// empty input returns empty output (callers render honest empty states).
//
// Severity on a threat row comes only from alerts linked to that row's
// flows (via alert.flow_id). A row with no linked alert has no severity
// (null) — it is never assigned an invented one.

import type { Alert, AlertSeverity, Flow, TrafficClass } from "@/types";

export const SEVERITY_RANK: Record<AlertSeverity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export function higherSeverity(
  a: AlertSeverity | null,
  b: AlertSeverity | null,
): AlertSeverity | null {
  if (a === null) return b;
  if (b === null) return a;
  return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

export interface ThreatIntelRow {
  /** Stable key: class + source + destination + port. */
  key: string;
  attackClass: TrafficClass;
  srcIp: string | null;
  dstIp: string | null;
  dstPort: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  count: number;
  /** Highest severity among alerts linked to this row's flows, or null
   *  when no alert is linked — never invented. */
  severity: AlertSeverity | null;
  /** How many alerts link to this row's flows. */
  alertCount: number;
}

/** Aggregate attack flows by (class, source IP, destination IP, port).
 *  Most frequent first. Benign flows are excluded — this is a threat
 *  table, not a flow table. */
export function buildThreatRows(
  flows: Flow[],
  alerts: Alert[],
): ThreatIntelRow[] {
  const attacks = flows.filter((f) => f.verdict === "attack");
  if (attacks.length === 0) return [];

  const alertByFlowId = new Map<string, Alert[]>();
  for (const alert of alerts) {
    const list = alertByFlowId.get(alert.flow_id) ?? [];
    list.push(alert);
    alertByFlowId.set(alert.flow_id, list);
  }

  const byKey = new Map<
    string,
    {
      attackClass: TrafficClass;
      srcIp: string | null;
      dstIp: string | null;
      dstPort: number | null;
      firstSeen: number;
      lastSeen: number;
      count: number;
      severity: AlertSeverity | null;
      alertCount: number;
      flowIds: Set<string>;
    }
  >();

  for (const flow of attacks) {
    const key = `${flow.predicted_class}|${flow.src_ip ?? ""}|${flow.dst_ip ?? ""}|${flow.dst_port}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        attackClass: flow.predicted_class,
        srcIp: flow.src_ip ?? null,
        dstIp: flow.dst_ip ?? null,
        dstPort: flow.dst_port,
        firstSeen: Number.POSITIVE_INFINITY,
        lastSeen: 0,
        count: 0,
        severity: null,
        alertCount: 0,
        flowIds: new Set(),
      };
      byKey.set(key, entry);
    }
    entry.count += 1;
    entry.flowIds.add(flow.id);
    const t = new Date(flow.captured_at).getTime();
    if (Number.isFinite(t)) {
      if (t < entry.firstSeen) entry.firstSeen = t;
      if (t > entry.lastSeen) entry.lastSeen = t;
    }
    for (const alert of alertByFlowId.get(flow.id) ?? []) {
      entry.severity = higherSeverity(entry.severity, alert.severity);
      entry.alertCount += 1;
    }
  }

  return Array.from(byKey.entries())
    .map(([key, entry]) => ({
      key,
      attackClass: entry.attackClass,
      srcIp: entry.srcIp,
      dstIp: entry.dstIp,
      dstPort: entry.dstPort,
      firstSeen:
        entry.firstSeen !== Number.POSITIVE_INFINITY
          ? new Date(entry.firstSeen).toISOString()
          : null,
      lastSeen: entry.lastSeen > 0 ? new Date(entry.lastSeen).toISOString() : null,
      count: entry.count,
      severity: entry.severity,
      alertCount: entry.alertCount,
    }))
    .sort((a, b) => b.count - a.count);
}

export interface IntelFeedItem {
  id: string;
  /** ISO timestamp the entry describes, or null when unknown. */
  time: string | null;
  title: string;
  detail: string;
  kind: "threat" | "alert";
  severity: AlertSeverity | null;
}

/** Intelligence feed built ONLY from loaded flows and alerts: one entry
 *  per observed attack source/class, plus one per alert. Newest first,
 *  capped at `limit`. No IOCs, CVEs or campaigns are ever added — the
 *  feed describes what this deployment actually saw. */
export function buildIntelFeed(
  flows: Flow[],
  alerts: Alert[],
  limit = 20,
): IntelFeedItem[] {
  const items: IntelFeedItem[] = [];

  for (const row of buildThreatRows(flows, alerts)) {
    items.push({
      id: `threat-${row.key}`,
      time: row.lastSeen,
      title: `${row.attackClass} activity from ${row.srcIp ?? "unknown source"}`,
      detail: `${row.count} flow${row.count === 1 ? "" : "s"} → ${row.dstIp ?? "unknown destination"}:${row.dstPort ?? "—"}`,
      kind: "threat",
      severity: row.severity,
    });
  }

  for (const alert of alerts) {
    items.push({
      id: `alert-${alert.id}`,
      time: alert.created_at ?? null,
      title: `${alert.severity} alert on flow ${alert.flow_id}`,
      detail: `Status: ${alert.status}`,
      kind: "alert",
      severity: alert.severity,
    });
  }

  return items
    .sort((a, b) => {
      const ta = a.time ? new Date(a.time).getTime() : -Infinity;
      const tb = b.time ? new Date(b.time).getTime() : -Infinity;
      return tb - ta;
    })
    .slice(0, limit);
}

export interface TopSourceIp {
  srcIp: string;
  attackCount: number;
  topClass: TrafficClass;
  lastSeen: string | null;
}

/** Attack flows grouped by source IP — the analytics "top source IPs"
 *  table. Most attacks first. Flows without a source IP are skipped
 *  (they cannot be attributed to a source). */
export function topSourceIps(flows: Flow[]): TopSourceIp[] {
  const attacks = flows.filter(
    (f) => f.verdict === "attack" && f.src_ip !== null && f.src_ip !== undefined,
  );
  if (attacks.length === 0) return [];

  const byIp = new Map<
    string,
    { count: number; lastSeen: number; classes: Map<TrafficClass, number> }
  >();
  for (const flow of attacks) {
    const ip = flow.src_ip as string;
    let entry = byIp.get(ip);
    if (!entry) {
      entry = { count: 0, lastSeen: 0, classes: new Map() };
      byIp.set(ip, entry);
    }
    entry.count += 1;
    entry.classes.set(
      flow.predicted_class,
      (entry.classes.get(flow.predicted_class) ?? 0) + 1,
    );
    const t = new Date(flow.captured_at).getTime();
    if (Number.isFinite(t) && t > entry.lastSeen) entry.lastSeen = t;
  }

  return Array.from(byIp.entries())
    .map(([srcIp, entry]) => {
      let topClass: TrafficClass = "BENIGN";
      let topCount = 0;
      entry.classes.forEach((count, cls) => {
        if (count > topCount) {
          topClass = cls;
          topCount = count;
        }
      });
      return {
        srcIp,
        attackCount: entry.count,
        topClass,
        lastSeen: entry.lastSeen > 0 ? new Date(entry.lastSeen).toISOString() : null,
      };
    })
    .sort((a, b) => b.attackCount - a.attackCount);
}

/** Client-side pagination over an already-filtered list. Page numbers
 *  are 1-based; out-of-range pages clamp to the nearest valid page. */
export function paginate<T>(
  items: T[],
  page: number,
  pageSize: number,
): { pageItems: T[]; pageCount: number; page: number } {
  const safeSize = Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), pageCount);
  const start = (safePage - 1) * safeSize;
  return {
    pageItems: items.slice(start, start + safeSize),
    pageCount,
    page: safePage,
  };
}
