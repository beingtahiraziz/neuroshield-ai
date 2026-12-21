// Network threat intelligence — the recent attack flows, newest first.
// Columns use ONLY fields the Flow type actually has: there is no
// protocol field, so none is shown. Severity comes from the alert
// raised for that flow (matched by flow_id); a flow with no alert
// shows "—" instead of an invented severity. Clicking a row opens the
// event detail panel. The topbar search filters these rows (source /
// destination IP, class, port) via the shared tableSearch state.

"use client";

import type { Alert, Flow } from "@/types";
import { filterFlows, recentActivity } from "@/lib/stats";
import { formatDateTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

const SEVERITY_BADGE: Record<string, string> = {
  critical: "badge-severity-critical",
  high: "badge-severity-high",
  medium: "badge-severity-medium",
  low: "badge-severity-low",
};

export function NetworkIntelTable({
  flows,
  alerts,
  search,
  onSelect,
}: {
  flows: Flow[];
  alerts: Alert[];
  /** Free text from the topbar search; empty means no filtering. */
  search: string;
  onSelect: (flow: Flow) => void;
}) {
  const severityByFlow = new Map(
    alerts.map((a) => [a.flow_id, a.severity]),
  );
  const attackFlows = flows.filter((f) => f.verdict === "attack");
  const filtered =
    search.trim().length > 0
      ? filterFlows(attackFlows, { text: search })
      : attackFlows;
  const rows = recentActivity(filtered, 12);

  if (attackFlows.length === 0) {
    return (
      <EmptyState message="No attack flows yet — recent attacks appear here once the model classifies one." />
    );
  }
  if (rows.length === 0) {
    return (
      <EmptyState message={`No attack flows match "${search.trim()}" — clear the search to see all ${attackFlows.length} attack flows.`} />
    );
  }

  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>Source IP</th>
            <th>Destination IP</th>
            <th>Dest. Port</th>
            <th>Attack Category</th>
            <th>Timestamp</th>
            <th>Severity</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((flow) => {
            const severity = severityByFlow.get(flow.id);
            return (
              <tr
                key={flow.id}
                className="row-clickable"
                tabIndex={0}
                onClick={() => onSelect(flow)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(flow);
                  }
                }}
              >
                <td className="mono">{flow.src_ip ?? "—"}</td>
                <td className="mono">{flow.dst_ip ?? "—"}</td>
                <td className="mono">{flow.dst_port}</td>
                <td>
                  <span className="badge badge-attack">
                    {flow.predicted_class}
                  </span>
                </td>
                <td className="mono">{formatDateTime(flow.captured_at)}</td>
                <td>
                  {severity ? (
                    <span className={`badge ${SEVERITY_BADGE[severity]}`}>
                      {severity}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
