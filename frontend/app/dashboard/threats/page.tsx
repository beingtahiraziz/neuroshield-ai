// Threat Intelligence — derived ONLY from flows and alerts already
// loaded by the dashboard. Every row and every feed entry traces back to
// a real observed flow or alert; nothing here is an external feed, an
// IOC, a CVE or a campaign. No data → honest empty states, never
// invented threat items.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "threats", so this
// page highlights as Overview until the shell is extended.

"use client";

import { useMemo, useState } from "react";
import { Radar, Search } from "lucide-react";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import {
  buildIntelFeed,
  buildThreatRows,
  paginate,
} from "@/lib/threatIntel";
import { formatDateTime } from "@/lib/format";
import type { AlertSeverity } from "@/types";

const PAGE_SIZE = 10;

type SeverityFilter = AlertSeverity | "all" | "none";

export default function ThreatsPage() {
  const { flows, alerts, loading, backendOffline } = useDashboard();
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] =
    useState<SeverityFilter>("all");
  const [page, setPage] = useState(1);

  const rows = useMemo(
    () => buildThreatRows(flows, alerts),
    [flows, alerts],
  );
  const feed = useMemo(
    () => buildIntelFeed(flows, alerts),
    [flows, alerts],
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (severityFilter === "none" && row.severity !== null) return false;
      if (
        severityFilter !== "all" &&
        severityFilter !== "none" &&
        row.severity !== severityFilter
      )
        return false;
      if (needle.length > 0) {
        const haystack =
          `${row.attackClass} ${row.srcIp ?? ""} ${row.dstIp ?? ""} ${row.dstPort ?? ""}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, search, severityFilter]);

  const { pageItems, pageCount, page: safePage } = useMemo(
    () => paginate(filtered, page, PAGE_SIZE),
    [filtered, page],
  );

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Threat Intelligence</h1>
          <p>
            What this deployment has actually observed — attack classes,
            sources and targets from the loaded flows, with alerts linked
            where they exist. No external feeds, no invented IOCs.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Observed threats"
            subtitle="One row per attack class + source + destination + port, from loaded flows only"
            action={`${rows.length} threat${rows.length === 1 ? "" : "s"}`}
          >
            {loading ? (
              <p className="muted">Loading flows…</p>
            ) : rows.length === 0 ? (
              <EmptyState
                message={
                  backendOffline
                    ? "Backend offline — threat data appears once the backend answers."
                    : "No attacks observed yet — threat rows appear here once the model flags attack traffic."
                }
              />
            ) : (
              <div>
                <div className="filters">
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <Search size={15} aria-hidden="true" />
                    <input
                      type="search"
                      placeholder="Search class, source IP, destination…"
                      aria-label="Search threats"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                  </span>
                  <select
                    aria-label="Filter by highest linked alert severity"
                    value={severityFilter}
                    onChange={(e) => {
                      setSeverityFilter(e.target.value as SeverityFilter);
                      setPage(1);
                    }}
                  >
                    <option value="all">All severities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                    <option value="none">No linked alert</option>
                  </select>
                  <span className="muted">
                    Showing {filtered.length} of {rows.length} threats
                  </span>
                </div>

                {filtered.length === 0 ? (
                  <EmptyState message="No threats match these filters." />
                ) : (
                  <>
                    <div className="table-wrap">
                      <table className="data">
                        <thead>
                          <tr>
                            <th>Attack class</th>
                            <th>Source IP</th>
                            <th>Destination</th>
                            <th>Port</th>
                            <th>First seen</th>
                            <th>Last seen</th>
                            <th>Flows</th>
                            <th>Severity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pageItems.map((row) => (
                            <tr key={row.key}>
                              <td className="mono">{row.attackClass}</td>
                              <td className="mono">{row.srcIp ?? "—"}</td>
                              <td className="mono">{row.dstIp ?? "—"}</td>
                              <td className="mono">{row.dstPort ?? "—"}</td>
                              <td className="mono">
                                {row.firstSeen
                                  ? formatDateTime(row.firstSeen)
                                  : "—"}
                              </td>
                              <td className="mono">
                                {row.lastSeen
                                  ? formatDateTime(row.lastSeen)
                                  : "—"}
                              </td>
                              <td className="mono">{row.count}</td>
                              <td>
                                {row.severity ? (
                                  <span
                                    className={`badge badge-severity-${row.severity}`}
                                  >
                                    {row.severity}
                                  </span>
                                ) : (
                                  <span className="muted">
                                    no alert ({row.alertCount})
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="panel-row" style={{ marginTop: "0.75rem" }}>
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => setPage(safePage - 1)}
                        disabled={safePage <= 1}
                      >
                        ← Previous
                      </Button>
                      <span className="muted">
                        Page {safePage} of {pageCount} · {filtered.length}{" "}
                        matching threats
                      </span>
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => setPage(safePage + 1)}
                        disabled={safePage >= pageCount}
                      >
                        Next →
                      </Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </Card>
        </Reveal>

        <Reveal delay={80}>
          <Card
            title="Intelligence feed"
            subtitle="Observed activity only — newest first, built from the same loaded flows and alerts"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <Radar size={14} aria-hidden="true" /> Observed only
              </span>
            }
          >
            {loading ? (
              <p className="muted">Loading feed…</p>
            ) : feed.length === 0 ? (
              <EmptyState message="No intelligence yet — entries appear here when attacks are observed or alerts are raised." />
            ) : (
              <div className="feed" aria-live="polite">
                {feed.map((item) => (
                  <div className="feed-row" key={item.id}>
                    <span className="time">
                      {item.time ? formatDateTime(item.time) : "—"}
                    </span>
                    {item.severity ? (
                      <span
                        className={`badge badge-severity-${item.severity}`}
                      >
                        {item.severity}
                      </span>
                    ) : (
                      <span className="badge">{item.kind}</span>
                    )}
                    <span>{item.title}</span>
                    <span className="muted">{item.detail}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="muted" style={{ marginBottom: 0 }}>
              This feed is not an external threat-intelligence source: it
              lists only what this deployment has observed. There are no
              imported IOCs, CVEs or campaigns here.
            </p>
          </Card>
        </Reveal>
      </div>
    </>
  );
}
