// SOC dashboard — live metrics, charts, verdict feed, flows, alerts,
// and attack controls, all from the real FastAPI backend.
//
// Honesty rules enforced here:
//  - Every metric is computed from flows actually fetched (see lib/stats).
//    Zero flows → empty states, never invented numbers.
//  - A failed fetch shows a banner naming the cause (backend unreachable
//    vs. endpoint not implemented yet, HTTP 501) and the section stays empty.
//  - Live verdicts from WS /ws/live are merged into the flow list as they
//    arrive; nothing is simulated.
//  - The dashboard itself does not require sign-in to view. Attack launches
//    and alert triage do require it (enforced by the backend and by the
//    panels), and unauthenticated calls fail with an honest 401 message.

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  getApiBaseUrl,
  getSandboxStatus,
  getScore,
  listAlerts,
  listFlows,
  listScenarios,
  startSandbox,
} from "@/services/api";
import type {
  Alert,
  Flow,
  ModelScore,
  SandboxStatus,
  Scenario,
  ScenarioRun,
} from "@/types";
import {
  bucketFlowsByTime,
  classDistribution,
  computeDashboardMetrics,
} from "@/lib/stats";
import { formatInt, pct } from "@/lib/format";
import { useLiveFeed } from "@/store/live";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { TrafficChart } from "@/components/dashboard/TrafficChart";
import { ClassChart } from "@/components/dashboard/ClassChart";
import { VerdictFeed } from "@/components/dashboard/VerdictFeed";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { FlowTable } from "@/features/flows/FlowTable";
import { AlertList } from "@/features/alerts/AlertList";
import { AttackPanel } from "@/features/attacks/AttackPanel";

const FLOW_LIMIT = 500;

type Settled<T> = { ok: true; value: T } | { ok: false; error: unknown };

async function settled<T>(promise: Promise<T>): Promise<Settled<T>> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    return { ok: false, error };
  }
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export default function DashboardPage() {
  const { status: liveStatus, verdicts: liveVerdicts } = useLiveFeed();

  const [flows, setFlows] = useState<Flow[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [sandbox, setSandbox] = useState<SandboxStatus | null>(null);
  const [score, setScore] = useState<ModelScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);
  const [flowsError, setFlowsError] = useState<string | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [scenariosError, setScenariosError] = useState<string | null>(null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const seenLiveIds = useRef(new Set<string>());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setFlowsError(null);
    setAlertsError(null);
    setScenariosError(null);
    setSandboxError(null);

    const flowsResult = await settled(listFlows({ limit: FLOW_LIMIT }));
    if (!flowsResult.ok) {
      setFlowsError(errorMessage(flowsResult.error, "Failed to load flows."));
      setFlows([]);
      // The flows call is the canary: when the API itself is unreachable
      // (network error, not an HTTP error) the whole backend is offline
      // and every section below will fail the same way.
      setBackendOffline(
        flowsResult.error instanceof ApiError &&
          flowsResult.error.isUnreachable,
      );
    } else {
      setFlows(flowsResult.value.items);
      setBackendOffline(false);
    }

    const alertsResult = await settled(listAlerts());
    if (!alertsResult.ok) {
      setAlertsError(
        errorMessage(alertsResult.error, "Failed to load alerts."),
      );
      setAlerts([]);
    } else {
      setAlerts(alertsResult.value);
    }

    const scenariosResult = await settled(listScenarios());
    if (!scenariosResult.ok) {
      setScenariosError(
        errorMessage(scenariosResult.error, "Failed to load scenarios."),
      );
      setScenarios([]);
    } else {
      setScenarios(scenariosResult.value);
    }

    const sandboxResult = await settled(getSandboxStatus());
    if (!sandboxResult.ok) {
      setSandboxError(
        errorMessage(sandboxResult.error, "Failed to load sandbox status."),
      );
      setSandbox(null);
    } else {
      setSandbox(sandboxResult.value);
    }

    // Best-effort only: the dashboard never depends on the score endpoint
    // (it is not in docs/api.md). Metrics below come from real flows.
    const scoreResult = await getScore().catch(() => null);
    setScore(scoreResult);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Merge live verdicts into the flow list as they arrive (dedup by id).
  useEffect(() => {
    const fresh = liveVerdicts.filter((v) => !seenLiveIds.current.has(v.id));
    if (fresh.length === 0) return;
    for (const v of fresh) seenLiveIds.current.add(v.id);
    setFlows((prev) => [...fresh, ...prev].slice(0, FLOW_LIMIT));
  }, [liveVerdicts]);

  const metrics = useMemo(() => computeDashboardMetrics(flows), [flows]);
  const buckets = useMemo(() => bucketFlowsByTime(flows), [flows]);
  const distribution = useMemo(() => classDistribution(flows), [flows]);

  const onAlertUpdated = useCallback((updated: Alert) => {
    setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  }, []);

  const onRunStarted = useCallback(
    (_run: ScenarioRun) => {
      // A new attack means new traffic is coming; refresh flows shortly after.
      window.setTimeout(() => void loadAll(), 5000);
    },
    [loadAll],
  );

  const startSandboxNow = async () => {
    setSandboxError(null);
    setSandboxBusy(true);
    try {
      setSandbox(await startSandbox());
    } catch (err) {
      setSandboxError(
        err instanceof ApiError ? err.message : "Failed to start the sandbox.",
      );
    } finally {
      setSandboxBusy(false);
    }
  };

  const liveLabel =
    liveStatus === "connected"
      ? "Live feed: connected"
      : liveStatus === "reconnecting"
        ? "Live feed: reconnecting…"
        : liveStatus === "unavailable"
          ? "Live feed: unavailable (backend down or /ws/live not implemented)"
          : liveStatus === "idle"
            ? "Live feed: sign in to connect"
            : `Live feed: ${liveStatus}`;

  return (
    <main className="page page-wide">
      <h1>SOC Dashboard</h1>
      <p className="muted">
        <span
          className={`status-dot ${liveStatus === "connected" ? "live" : "down"}`}
        />
        {liveLabel}
        {` · ${flows.length} flows loaded`}
      </p>

      {backendOffline ? (
        <div className="banner" role="alert">
          <strong>Backend offline</strong> — the API
          {getApiBaseUrl()
            ? ` at ${getApiBaseUrl()}`
            : " (NEXT_PUBLIC_API_URL is not set, so same-origin requests are used)"}{" "}
          is unreachable. Nothing below is live data: flows, alerts, scenarios
          and the sandbox all show empty until the backend responds. Start the
          FastAPI server (see docs/vercel-deployment.md) and press Refresh.
        </div>
      ) : null}

      {flowsError ? <ErrorBanner message={`Flows: ${flowsError}`} /> : null}
      {alertsError ? <ErrorBanner message={`Alerts: ${alertsError}`} /> : null}
      {scenariosError ? (
        <ErrorBanner message={`Scenarios: ${scenariosError}`} />
      ) : null}
      {sandboxError ? (
        <ErrorBanner message={`Sandbox: ${sandboxError}`} />
      ) : null}

      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
        <Button
          variant="secondary"
          size="small"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </Button>
        {sandbox?.status === "stopped" ? (
          <Button
            size="small"
            onClick={() => void startSandboxNow()}
            disabled={sandboxBusy}
          >
            {sandboxBusy ? "Starting…" : "Start sandbox"}
          </Button>
        ) : null}
      </div>

      <div className="metric-grid">
        <MetricCard
          label="Total flows"
          value={loading ? "…" : formatInt(metrics.totalFlows)}
          sub="loaded from the API"
        />
        <MetricCard
          label="Attacks detected"
          value={loading ? "…" : formatInt(metrics.attacks)}
          tone="danger"
          sub="verdict = attack"
        />
        <MetricCard
          label="Benign"
          value={loading ? "…" : formatInt(metrics.benign)}
          tone="ok"
          sub="verdict = benign"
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
        />
      </div>

      {flows.length === 0 && !loading && !flowsError ? (
        <EmptyState message="No flows yet — the dashboard is live, but nothing has been captured. Start the sandbox and launch a scenario to generate traffic." />
      ) : null}

      <div className="dashboard-grid">
        <Card title="Traffic over time">
          <TrafficChart buckets={buckets} />
        </Card>
        <Card title="Class distribution">
          <ClassChart distribution={distribution} />
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card title="Live verdict feed">
          <VerdictFeed verdicts={liveVerdicts} />
        </Card>
        <Card title="Attack control">
          <AttackPanel
            scenarios={scenarios}
            loading={loading}
            sandbox={sandbox}
            onSandboxChange={setSandbox}
            onRunStarted={onRunStarted}
          />
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card title="Flows">
          <FlowTable flows={flows} loading={loading} />
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card title="Alerts">
          <AlertList
            alerts={alerts}
            loading={loading}
            onAlertUpdated={onAlertUpdated}
          />
        </Card>
      </div>
    </main>
  );
}
