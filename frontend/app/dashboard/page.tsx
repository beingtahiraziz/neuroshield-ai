// Threat Intelligence Dashboard — the overview, rebuilt on the SOC
// reference layout: five KPIs, then a three-column grid (severity /
// intel + map / trends + status). All numbers come from flows actually
// fetched (see lib/stats); zero flows → empty states, never invented
// numbers. When the backend is offline the KPIs show "—" and the page
// says so — the shell's offline banner is the primary notice, and no
// metric below pretends to be live.

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  CheckCircle2,
  Eye,
  ScanSearch,
  ShieldAlert,
} from "lucide-react";
import {
  bucketFlowsByTime,
  classBreakdown,
  computeOverviewKpis,
} from "@/lib/stats";
import { formatInt } from "@/lib/format";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { useLiveFeed } from "@/store/live";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { TrafficChart } from "@/components/dashboard/TrafficChart";
import { ClassChart } from "@/components/dashboard/ClassChart";
import { SeverityRadar } from "@/components/dashboard/SeverityRadar";
import { DetectionOverview } from "@/components/dashboard/DetectionOverview";
import { ThreatMap } from "@/components/dashboard/ThreatMap";
import { StatusRings } from "@/components/dashboard/StatusRings";
import { NetworkIntelTable } from "@/components/dashboard/NetworkIntelTable";
import { FlowDetailPanel } from "@/components/dashboard/FlowDetailPanel";
import { TimeRangeSelector } from "@/components/dashboard/TimeRangeSelector";
import { AiInsightsPanel } from "@/components/dashboard/AiInsightsPanel";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";
import type { Flow } from "@/types";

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
    tableSearch,
  } = useDashboard();
  const { status: liveStatus } = useLiveFeed();
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null);

  const kpis = useMemo(() => computeOverviewKpis(flows), [flows]);
  const buckets = useMemo(() => bucketFlowsByTime(flows), [flows]);
  const breakdown = useMemo(() => classBreakdown(flows), [flows]);
  const hasAttackFlows = useMemo(
    () => flows.some((f) => f.verdict === "attack"),
    [flows],
  );

  // Bars under the KPI values are shares of the largest real count —
  // no bar at all when there is no data yet.
  const metricMax = Math.max(kpis.totalFlows, 1);
  const ratio = (n: number) => (kpis.totalFlows > 0 ? n / metricMax : null);
  // Offline: show "—", not zeros — zeros would read as "no threats
  // seen", when the truth is "nothing could be measured".
  const value = (n: number) =>
    loading ? "…" : backendOffline ? "—" : formatInt(n);

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Threat Intelligence Dashboard</h1>
          <p>
            What the network is doing right now — every number below is
            computed from flows actually loaded from the API. The feed
            polls the API every 2 seconds; there is no WebSocket streaming
            on this hosting.
          </p>
        </div>
        <div
          style={{
            display: "grid",
            gap: "0.75rem",
            justifyItems: "end",
            flex: "none",
          }}
        >
          <TimeRangeSelector />
          <Link href="/dashboard/scenarios#simulation" className="btn">
            Run the simulation →
          </Link>
        </div>
      </div>

      {backendOffline ? (
        <div className="banner offline-banner" role="alert">
          <strong>Backend offline</strong> — no live metrics below. The
          cards show “—” and the panels are empty because no backend is
          reachable, not because no threats were seen.
        </div>
      ) : null}

      <Reveal>
        <div className="kpi-grid-5">
          <MetricCard
            label="Total Analyzed Flows"
            value={value(kpis.totalFlows)}
            sub="flows loaded from the API"
            icon={<Activity size={18} aria-hidden="true" />}
            loading={loading}
            ratio={ratio(kpis.totalFlows)}
          />
          <MetricCard
            label="Detected Threats"
            value={value(kpis.detectedThreats)}
            tone="danger"
            sub="verdict = attack"
            icon={<ShieldAlert size={18} aria-hidden="true" />}
            loading={loading}
            ratio={ratio(kpis.detectedThreats)}
          />
          <MetricCard
            label="PortScan Events"
            value={value(kpis.portScanEvents)}
            tone="danger"
            sub="attack flows, class PortScan"
            icon={<ScanSearch size={18} aria-hidden="true" />}
            loading={loading}
            ratio={ratio(kpis.portScanEvents)}
          />
          <MetricCard
            label="Suspicious Traffic"
            value={value(kpis.suspiciousTraffic)}
            tone="danger"
            sub="attack flows other than PortScan"
            icon={<Eye size={18} aria-hidden="true" />}
            loading={loading}
            ratio={ratio(kpis.suspiciousTraffic)}
          />
          <MetricCard
            label="Benign Traffic"
            value={value(kpis.benignTraffic)}
            tone="ok"
            sub="verdict = benign"
            icon={<CheckCircle2 size={18} aria-hidden="true" />}
            loading={loading}
            ratio={ratio(kpis.benignTraffic)}
          />
        </div>
      </Reveal>

      {flows.length === 0 && !loading && !flowsError && !backendOffline ? (
        <EmptyState message="No flows yet — the dashboard is live, but nothing has been captured. Start the sandbox and launch a scenario to generate traffic." />
      ) : null}

      <div className="soc-grid">
        <div className="soc-col">
          <Reveal>
            <Card
              title="Threat Distribution by Severity"
              subtitle="Real alerts, critical → low"
            >
              <SeverityRadar alerts={alerts} />
            </Card>
          </Reveal>
          <Reveal delay={80}>
            <Card
              title="Detection Overview"
              subtitle="Attack vs benign share of loaded flows"
            >
              <DetectionOverview flows={flows} score={score} />
            </Card>
          </Reveal>
          <Reveal delay={160}>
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
        </div>

        <div className="soc-col soc-col-center">
          <Reveal>
            <Card
              title="Network Threat Intelligence"
              subtitle="Recent attack flows — select a row for the full event detail"
              action={
                tableSearch.trim()
                  ? `filtered by “${tableSearch.trim()}”`
                  : undefined
              }
            >
              <NetworkIntelTable
                flows={flows}
                alerts={alerts}
                search={tableSearch}
                onSelect={setSelectedFlow}
              />
            </Card>
          </Reveal>
          <Reveal delay={80}>
            <Card
              title="Global Network Threat Map"
              subtitle="Stylised dotted world map and the real sandbox topology"
            >
              <ThreatMap />
            </Card>
          </Reveal>
        </div>

        <div className="soc-col">
          <Reveal>
            <Card
              title="Threat Trends Over Time"
              subtitle="Loaded flows, bucketed by time — benign vs attacks"
            >
              <TrafficChart buckets={buckets} />
            </Card>
          </Reveal>
          <Reveal delay={80}>
            <Card
              title="Breakdown of Threats by Type"
              subtitle="Share of loaded flows by predicted class"
            >
              <ClassChart distribution={breakdown} />
            </Card>
          </Reveal>
          <Reveal delay={160}>
            <Card
              title="Detection and System Status"
              subtitle="Live values from /health and the feed state"
            >
              <StatusRings
                health={health}
                offline={backendOffline}
                liveStatus={liveStatus}
              />
              <p className="muted" style={{ fontSize: "0.85rem", margin: "0.75rem 0 0" }}>
                Sandbox status comes from the backend&apos;s /health report.
                Docker was never installed on the build machine, so the
                sandbox has never run live.
              </p>
            </Card>
          </Reveal>
        </div>
      </div>

      {selectedFlow ? (
        <FlowDetailPanel
          flow={selectedFlow}
          onClose={() => setSelectedFlow(null)}
        />
      ) : null}
    </>
  );
}
