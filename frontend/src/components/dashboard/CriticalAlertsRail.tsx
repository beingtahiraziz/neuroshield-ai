// Recent critical alerts — the right-rail list. Shows only real alerts
// with severity critical or high, newest first, capped at 6. An alert has
// no title in the backend schema, so each row identifies it by its flow
// id, severity and status — nothing is invented to make rows look richer.

"use client";

import type { Alert } from "@/types";
import { shortTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

const SEVERITY_DOT: Record<string, string> = {
  critical: "#EF4444",
  high: "#F97316",
};

function timeOf(alert: Alert): number {
  if (!alert.created_at) return 0;
  const t = new Date(alert.created_at).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function CriticalAlertsRail({ alerts }: { alerts: Alert[] }) {
  const critical = alerts
    .filter((a) => a.severity === "critical" || a.severity === "high")
    .sort((a, b) => timeOf(b) - timeOf(a))
    .slice(0, 6);
  if (critical.length === 0) {
    return (
      <EmptyState message="No critical or high alerts — the rail fills in when one is raised." />
    );
  }
  return (
    <ul className="rail-list">
      {critical.map((alert) => (
        <li key={alert.id} className="rail-item">
          <span
            className="sev-dot"
            style={{ background: SEVERITY_DOT[alert.severity] }}
            aria-hidden="true"
          />
          <span className="rail-main">
            <span className="rail-title mono">
              {alert.flow_id ? `Flow ${alert.flow_id}` : `Alert ${alert.id}`}
            </span>
            <span className="rail-sub">
              {alert.severity} · {alert.status}
              {alert.triaged_by ? ` · by ${alert.triaged_by}` : ""}
            </span>
          </span>
          <span className="rail-time mono">
            {alert.created_at ? shortTime(alert.created_at) : "—"}
          </span>
        </li>
      ))}
    </ul>
  );
}
