// Top active threats — attack flows aggregated by predicted class.
// Computed from real flows only (lib/stats topThreats); no rows exist
// until an attack flow is loaded, so the empty state is the honest
// default. Share is the class's share of all attack flows.

"use client";

import type { ThreatRow } from "@/lib/stats";
import { formatInt, pct, shortTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

export function TopThreats({ rows }: { rows: ThreatRow[] }) {
  if (rows.length === 0) {
    return (
      <EmptyState message="No attack flows yet — the top-threats table fills in once an attack is classified." />
    );
  }
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            <th>Threat</th>
            <th>Flows</th>
            <th>Share</th>
            <th>Top port</th>
            <th>Last seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.predicted_class}>
              <td>
                <span
                  className={`badge ${
                    row.predicted_class === "BENIGN"
                      ? "badge-benign"
                      : "badge-attack"
                  }`}
                >
                  {row.predicted_class}
                </span>
              </td>
              <td className="mono">{formatInt(row.count)}</td>
              <td>
                <span className="share-cell">
                  <span
                    className="share-bar"
                    aria-hidden="true"
                    style={{ width: `${Math.round(row.share * 100)}%` }}
                  />
                  <span className="mono">{pct(row.share)}</span>
                </span>
              </td>
              <td className="mono">
                {row.topPort === null ? "—" : row.topPort}
              </td>
              <td className="mono">
                {row.lastSeen === null ? "—" : shortTime(row.lastSeen)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
