// Analytics — every number on this page comes from flows and alerts
// already loaded by the dashboard, filtered by the selected time range.
// The range actually filters the data (it is not a label on an
// unfiltered chart). No data → honest empty states, never invented
// statistics.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "analytics", so
// this page highlights as Overview until the shell is extended.

"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import {
  bucketFlowsByTime,
  classBreakdown,
  computeDashboardMetrics,
  severityDistribution,
} from "@/lib/stats";
import { topSourceIps } from "@/lib/threatIntel";
import { formatDateTime, formatInt, pct } from "@/lib/format";

type RangeKey = "today" | "24h" | "custom";

const GRID = "#252B45";
const TICK = "#9299B0";
const TOOLTIP_STYLE = {
  background: "#111426",
  border: "1px solid #252B45",
  borderRadius: "8px",
  color: "#F1F3FA",
  fontFamily: "JetBrains Mono, monospace",
  fontSize: "12px",
} as const;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function AnalyticsPage() {
  const { flows, alerts, loading, backendOffline } = useDashboard();
  const [range, setRange] = useState<RangeKey>("today");
  const [customFrom, setCustomFrom] = useState(() =>
    toLocalInputValue(new Date(Date.now() - 24 * 60 * 60 * 1000)),
  );
  const [customTo, setCustomTo] = useState(() => toLocalInputValue(new Date()));

  const { from, to } = useMemo(() => {
    const now = new Date();
    if (range === "today") return { from: startOfToday(), to: now };
    if (range === "24h")
      return { from: new Date(now.getTime() - 24 * 60 * 60 * 1000), to: now };
    const parsedFrom = new Date(customFrom);
    const parsedTo = new Date(customTo);
    return {
      from: Number.isFinite(parsedFrom.getTime()) ? parsedFrom : startOfToday(),
      to: Number.isFinite(parsedTo.getTime()) ? parsedTo : now,
    };
  }, [range, customFrom, customTo]);

  const rangeValid = from.getTime() <= to.getTime();

  const filteredFlows = useMemo(() => {
    if (!rangeValid) return [];
    return flows.filter((f) => {
      const t = new Date(f.captured_at).getTime();
      return (
        Number.isFinite(t) &&
        t >= from.getTime() &&
        t <= to.getTime()
      );
    });
  }, [flows, from, to, rangeValid]);

  const filteredAlerts = useMemo(() => {
    if (!rangeValid) return [];
    return alerts.filter((a) => {
      if (!a.created_at) return false;
      const t = new Date(a.created_at).getTime();
      return (
        Number.isFinite(t) && t >= from.getTime() && t <= to.getTime()
      );
    });
  }, [alerts, from, to, rangeValid]);

  const metrics = useMemo(
    () => computeDashboardMetrics(filteredFlows),
    [filteredFlows],
  );
  const buckets = useMemo(
    () => bucketFlowsByTime(filteredFlows, 12),
    [filteredFlows],
  );
  // All five classes, zero counts included (shared helper — never
  // implies a class does not exist).
  const classCounts = useMemo(
    () =>
      classBreakdown(filteredFlows).map((c) => ({
        class: c.predicted_class,
        count: c.count,
      })),
    [filteredFlows],
  );
  const severity = useMemo(
    () => severityDistribution(filteredAlerts),
    [filteredAlerts],
  );
  const topIps = useMemo(() => topSourceIps(filteredFlows), [filteredFlows]);

  const rangeLabel =
    range === "today"
      ? "Today"
      : range === "24h"
        ? "Last 24 hours"
        : `Custom: ${formatDateTime(from.toISOString())} → ${formatDateTime(to.toISOString())}`;

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Analytics</h1>
          <p>
            Trends from the loaded flows, filtered by the time range you
            pick — the range actually filters the data below.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Time range"
            subtitle="The charts, breakdown and table below all use this range"
            action={rangeLabel}
          >
            <div className="time-range" role="group" aria-label="Time range">
              <Button
                variant={range === "today" ? undefined : "secondary"}
                size="small"
                onClick={() => setRange("today")}
              >
                Today
              </Button>
              <Button
                variant={range === "24h" ? undefined : "secondary"}
                size="small"
                onClick={() => setRange("24h")}
              >
                Last 24 Hours
              </Button>
              <Button
                variant={range === "custom" ? undefined : "secondary"}
                size="small"
                onClick={() => setRange("custom")}
              >
                Custom range
              </Button>
            </div>
            {range === "custom" ? (
              <div className="filters" style={{ marginTop: "0.75rem" }}>
                <label>
                  From{" "}
                  <input
                    type="datetime-local"
                    aria-label="Custom range start"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                  />
                </label>
                <label>
                  To{" "}
                  <input
                    type="datetime-local"
                    aria-label="Custom range end"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                  />
                </label>
              </div>
            ) : null}
            {!rangeValid ? (
              <p className="error-text" role="alert">
                The custom range start is after its end — pick a start
                earlier than the end.
              </p>
            ) : null}
          </Card>
        </Reveal>

        {loading ? (
          <p className="muted">Loading analytics…</p>
        ) : filteredFlows.length === 0 ? (
          <EmptyState
            message={
              backendOffline
                ? "Backend offline — analytics appear once the backend answers."
                : `No flows in this range (${rangeLabel}). Generate traffic or pick a wider range.`
            }
          />
        ) : (
          <>
            <Reveal>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <p className="kpi-label">Flows in range</p>
                  <p className="kpi-top">{formatInt(metrics.totalFlows)}</p>
                </div>
                <div className="kpi-card">
                  <p className="kpi-label">Attacks in range</p>
                  <p className="kpi-top">{formatInt(metrics.attacks)}</p>
                </div>
                <div className="kpi-card">
                  <p className="kpi-label">Benign in range</p>
                  <p className="kpi-top">{formatInt(metrics.benign)}</p>
                </div>
                <div className="kpi-card">
                  <p className="kpi-label">Attack share</p>
                  <p className="kpi-top">
                    {metrics.detectionRate === null
                      ? "—"
                      : pct(metrics.detectionRate)}
                  </p>
                  <p className="kpi-sub">attacks ÷ flows in range</p>
                </div>
              </div>
            </Reveal>

            <Reveal delay={60}>
              <Card
                title="Threats over time"
                subtitle={`Attacks vs benign flows, ${rangeLabel.toLowerCase()}`}
              >
                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={buckets}
                      margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="label"
                        stroke={TICK}
                        tick={{
                          fontFamily: "JetBrains Mono, monospace",
                          fontSize: 11,
                        }}
                      />
                      <YAxis
                        stroke={TICK}
                        allowDecimals={false}
                        tick={{
                          fontFamily: "JetBrains Mono, monospace",
                          fontSize: 11,
                        }}
                      />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend
                        wrapperStyle={{
                          fontFamily: "JetBrains Mono, monospace",
                          fontSize: 11,
                          color: TICK,
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="attacks"
                        stroke="#EF4444"
                        strokeWidth={2}
                        dot={false}
                        name="Attacks"
                      />
                      <Line
                        type="monotone"
                        dataKey="benign"
                        stroke="#20C997"
                        strokeWidth={2}
                        dot={false}
                        name="Benign"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </Reveal>

            <div className="dash-duo">
              <Reveal>
                <Card
                  title="Flows by class"
                  subtitle="All five classes — zero counts shown, not hidden"
                >
                  <div style={{ width: "100%", height: 280 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={classCounts}
                        margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid stroke={GRID} strokeDasharray="3 3" />
                        <XAxis
                          dataKey="class"
                          stroke={TICK}
                          tick={{
                            fontFamily: "JetBrains Mono, monospace",
                            fontSize: 11,
                          }}
                        />
                        <YAxis
                          stroke={TICK}
                          allowDecimals={false}
                          tick={{
                            fontFamily: "JetBrains Mono, monospace",
                            fontSize: 11,
                          }}
                        />
                        <Tooltip contentStyle={TOOLTIP_STYLE} />
                        <Bar
                          dataKey="count"
                          fill="#4268D5"
                          name="Flows"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </Reveal>

              <Reveal delay={60}>
                <Card
                  title="Severity breakdown"
                  subtitle="Alerts in range, by severity"
                >
                  {severity.length === 0 ? (
                    <EmptyState message="No alerts in this range." />
                  ) : (
                    <div className="table-wrap">
                      <table className="data">
                        <thead>
                          <tr>
                            <th>Severity</th>
                            <th>Alerts</th>
                            <th>Share</th>
                          </tr>
                        </thead>
                        <tbody>
                          {severity.map((row) => {
                            const total = filteredAlerts.length;
                            return (
                              <tr key={row.severity}>
                                <td>
                                  <span
                                    className={`badge badge-severity-${row.severity}`}
                                  >
                                    {row.severity}
                                  </span>
                                </td>
                                <td className="mono">{row.count}</td>
                                <td className="mono">
                                  {total > 0 ? pct(row.count / total) : "—"}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </Reveal>
            </div>

            <Reveal>
              <Card
                title="Top source IPs by attack count"
                subtitle="Attack flows in range, grouped by source IP"
              >
                {topIps.length === 0 ? (
                  <EmptyState message="No attack flows in this range — no source IPs to rank." />
                ) : (
                  <div className="table-wrap">
                    <table className="data">
                      <thead>
                        <tr>
                          <th>Source IP</th>
                          <th>Attacks</th>
                          <th>Most common class</th>
                          <th>Last seen</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topIps.slice(0, 10).map((row) => (
                          <tr key={row.srcIp}>
                            <td className="mono">{row.srcIp}</td>
                            <td className="mono">{row.attackCount}</td>
                            <td className="mono">{row.topClass}</td>
                            <td className="mono">
                              {row.lastSeen
                                ? formatDateTime(row.lastSeen)
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </Reveal>
          </>
        )}
      </div>
    </>
  );
}
