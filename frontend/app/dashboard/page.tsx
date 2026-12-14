// Overview — KPIs, traffic chart, severity breakdown, top threats, and
// the right rail: recent critical alerts, AI insights and system health.
// All numbers come from flows actually fetched (see lib/stats); zero
// flows → empty states, never invented numbers.

"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  bucketFlowsByTime,
  classDistribution,
  computeDashboardMetrics,
  topThreats,
} from "@/lib/stats";
import { formatInt, pct } from "@/lib/format";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { TrafficChart } from "@/components/dashboard/TrafficChart";
import { ClassChart } from "@/components/dashboard/ClassChart";
import { SeverityDonut } from "@/components/dashboard/SeverityDonut";
import { TopThreats } from "@/components/dashboard/TopThreats";
import { CriticalAlertsRail } from "@/components/dashboard/CriticalAlertsRail";
import { AiInsightsPanel } from "@/components/dashboard/AiInsightsPanel";
import { SystemHealthCard } from "@/components/dashboard/SystemHealthCard";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";

const KPI_ICONS = {
  flows: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6h16M4 12h10M4 18h7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="19" cy="12" r="2" fill="currentColor" />
    </svg>
  ),
  attacks: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
    </svg>
  ),
  benign: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8.5 12.5 11 15l4.5-5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  rate: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 19a9 9 0 1 1 14 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M12 13l4-4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="12" cy="13" r="1.4" fill="currentColor" />
    </svg>
  ),
} as const;

export default function OverviewPage() {
  const {
    flows,
    alerts,
    score,
    health,
    insight,
    insightLoading,
    loading,
    backendOffline,
    flowsError,
  } = useDashboard();

  const metrics = useMemo(() => computeDashboardMetrics(flows), [flows]);
  const buckets = useMemo(() => bucketFlowsByTime(flows), [flows]);
  const distribution = useMemo(() => classDistribution(flows), [flows]);
  const threatRows = useMemo(() => topThreats(flows), [flows]);
  const criticalCount = useMemo(
    () =>
      alerts.filter((a) => a.severity === "critical" || a.severity === "high")
        .length,
    [alerts],
  );
  const hasAttackFlows = useMemo(
    () => flows.some((f) => f.verdict === "attack"),
    [flows],
  );

  // Bars under the metric values are shares of the largest real count —
  // no bar at all when there is no data yet.
  const metricMax = Math.max(metrics.totalFlows, 1);
  const totalRatio = metrics.totalFlows > 0 ? 1 : null;
  const attacksRatio =
    metrics.totalFlows > 0 ? metrics.attacks / metricMax : null;
  const benignRatio =
    metrics.totalFlows > 0 ? metrics.benign / metricMax : null;

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Overview</h1>
          <p>
            What the network is doing right now — every number below is computed
            from flows actually loaded from the API.
          </p>
        </div>
        <Link href="/dashboard/scenarios#simulation" className="btn">
          Run the simulation →
        </Link>
      </div>

      <Reveal>
        <div className="kpi-grid">
          <MetricCard
            label="Total flows"
            value={loading ? "…" : formatInt(metrics.totalFlows)}
            sub="loaded from the API"
            icon={KPI_ICONS.flows}
            loading={loading}
            ratio={totalRatio}
          />
          <MetricCard
            label="Attacks detected"
            value={loading ? "…" : formatInt(metrics.attacks)}
            tone="danger"
            sub="verdict = attack"
            icon={KPI_ICONS.attacks}
            loading={loading}
            ratio={attacksRatio}
          />
          <MetricCard
            label="Benign"
            value={loading ? "…" : formatInt(metrics.benign)}
            tone="ok"
            sub="verdict = benign"
            icon={KPI_ICONS.benign}
            loading={loading}
            ratio={benignRatio}
          />
          <MetricCard
            label="Detection rate"
            value={
              metrics.detectionRate === null ? "—" : pct(metrics.detectionRate)
            }
            sub={
              metrics.detectionRate === null
                ? "no flows yet"
                : score?.detection_rate !== undefined
                  ? `backend model score: ${pct(score.detection_rate)}`
                  : "attacks ÷ total flows"
            }
            icon={KPI_ICONS.rate}
            loading={loading}
            ratio={metrics.detectionRate}
          />
        </div>
      </Reveal>

      {flows.length === 0 && !loading && !flowsError && !backendOffline ? (
        <EmptyState message="No flows yet — the dashboard is live, but nothing has been captured. Start the sandbox and launch a scenario to generate traffic." />
      ) : null}

      <Reveal>
        <div className="dash-command">
          <div className="dash-main">
            <Card
              title="Traffic over time"
              subtitle="Loaded flows, bucketed by time — benign vs attacks"
            >
              <TrafficChart buckets={buckets} />
            </Card>
            <div className="dash-duo">
              <Card
                title="Alerts by severity"
                subtitle="Real alerts, critical → low"
              >
                <SeverityDonut alerts={alerts} />
              </Card>
              <Card
                title="Class distribution"
                subtitle="Share of loaded flows by predicted class"
              >
                <ClassChart distribution={distribution} />
              </Card>
            </div>
            <Card
              title="Top active threats"
              subtitle="Attack flows grouped by predicted class"
              action={`${threatRows.length} classes`}
            >
              <TopThreats rows={threatRows} />
            </Card>
          </div>
          <aside className="dash-rail" aria-label="Threat summary">
            <Reveal>
              <Card
                title="Recent critical alerts"
                subtitle="Critical and high severity, newest first"
                action={`${criticalCount} critical / high`}
              >
                <CriticalAlertsRail alerts={alerts} />
              </Card>
            </Reveal>
            <Reveal delay={80}>
              <Card
                title="AI insights"
                subtitle="Model evidence for the top attack flow"
                action={insight ? insight.predictedClass : undefined}
              >
                <AiInsightsPanel
                  insight={insight}
                  loading={insightLoading}
                  hasAttackFlows={hasAttackFlows}
                />
              </Card>
            </Reveal>
            <Reveal delay={160}>
              <Card title="System health" subtitle="Live values from /health">
                <SystemHealthCard health={health} offline={backendOffline} />
              </Card>
            </Reveal>
          </aside>
        </div>
      </Reveal>
    </>
  );
}
