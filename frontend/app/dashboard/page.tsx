// SOC dashboard — live metrics, charts, verdict feed, flows, alerts,
// and attack controls, all from the real FastAPI backend.
//
// Honesty rules enforced here:
//  - Every metric is computed from flows actually fetched (see lib/stats).
//    Zero flows → empty states, never invented numbers.
//  - When the backend is unreachable or not hosted, the dashboard shows
//    ONE consolidated "Backend offline" banner naming the API target, and
//    NO per-section error banners: four "Not found" banners for flows,
//    alerts, scenarios and sandbox would be misleading — the resources
//    are not missing, the backend itself is absent (see lib/backendStatus).
//    Per-section errors appear only when the backend IS reachable and a
//    specific call really fails.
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
  getHealth,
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
import {
  backendTargetDescription,
  isBackendOfflineError,
} from "@/lib/backendStatus";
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
import { Reveal } from "@/components/ui/Reveal";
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
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const seenLiveIds = useRef(new Set<string>());

  const loadAll = useCallback(async () => {
    setLoading(true);
    setFlowsError(null);
    setAlertsError(null);
    setScenariosError(null);
    setSandboxError(null);

    // Reachability probe first (GET /health). When the backend is absent
    // — unreachable host, or no API URL configured so requests hit this
    // frontend itself — every section call would fail the same way, so
    // stop here: one banner, no per-section errors, no misleading 404s.
    const apiBase = getApiBaseUrl();
    const healthResult = await settled(getHealth());
    if (
      !healthResult.ok &&
      isBackendOfflineError(healthResult.error, apiBase)
    ) {
      setFlows([]);
      setAlerts([]);
      setScenarios([]);
      setSandbox(null);
      setScore(null);
      setBackendOffline(true);
      setUpdatedAt(new Date().toLocaleTimeString());
      setLoading(false);
      return;
    }

    let offline = false;

    const flowsResult = await settled(listFlows({ limit: FLOW_LIMIT }));
    if (!flowsResult.ok) {
      setFlows([]);
      // The flows call is the canary: when the API itself is unreachable
      // (network error, not an HTTP error) the whole backend is offline
      // and every section below will fail the same way.
      offline =
        flowsResult.error instanceof ApiError &&
        flowsResult.error.isUnreachable;
      if (!offline) {
        setFlowsError(errorMessage(flowsResult.error, "Failed to load flows."));
      }
    } else {
      setFlows(flowsResult.value.items);
    }

    const alertsResult = await settled(listAlerts());
    if (!alertsResult.ok) {
      setAlerts([]);
      if (!offline) {
        setAlertsError(
          errorMessage(alertsResult.error, "Failed to load alerts."),
        );
      }
    } else {
      setAlerts(alertsResult.value);
    }

    const scenariosResult = await settled(listScenarios());
    if (!scenariosResult.ok) {
      setScenarios([]);
      if (!offline) {
        setScenariosError(
          errorMessage(scenariosResult.error, "Failed to load scenarios."),
        );
      }
    } else {
      setScenarios(scenariosResult.value);
    }

    const sandboxResult = await settled(getSandboxStatus());
    if (!sandboxResult.ok) {
      setSandbox(null);
      if (!offline) {
        setSandboxError(
          errorMessage(sandboxResult.error, "Failed to load sandbox status."),
        );
      }
    } else {
      setSandbox(sandboxResult.value);
    }

    // When the backend went offline mid-load, the single banner below is
    // the only error shown — clear any per-section error set above.
    if (offline) {
      setFlowsError(null);
      setAlertsError(null);
      setScenariosError(null);
      setSandboxError(null);
    }
    setBackendOffline(offline);

    // Best-effort only: the dashboard never depends on the score endpoint
    // (it is not in docs/api.md). Metrics below come from real flows.
    const scoreResult = await getScore().catch(() => null);
    setScore(scoreResult);
    setUpdatedAt(new Date().toLocaleTimeString());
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

  // Bars under the metric values are shares of the largest real count —
  // no bar at all when there is no data yet.
  const metricMax = Math.max(metrics.totalFlows, 1);
  const totalRatio = metrics.totalFlows > 0 ? 1 : null;
  const attacksRatio =
    metrics.totalFlows > 0 ? metrics.attacks / metricMax : null;
  const benignRatio =
    metrics.totalFlows > 0 ? metrics.benign / metricMax : null;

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
      <div className="dash-head">
        <div>
          <h1>SOC Dashboard</h1>
          <p className="live-line">
            <span
              className={`status-dot ${liveStatus === "connected" ? "live" : "down"}`}
            />
            {liveLabel}
            {` · ${flows.length} flows loaded`}
            {updatedAt ? ` · updated ${updatedAt}` : ""}
          </p>
        </div>
      </div>

      {backendOffline ? (
        <div className="banner offline-banner" role="alert">
          <strong>Backend offline</strong> —{" "}
          {backendTargetDescription(getApiBaseUrl())} is not reachable, so the
          backend is not hosted right now. Flows, alerts, scenarios and the
          sandbox are all unavailable until it is — none of them is individually
          missing, which is why there is only this one banner instead of an
          error per section. Deploy the FastAPI backend, set{" "}
          <code>NEXT_PUBLIC_API_URL</code> in the Vercel project settings (see
          docs/vercel-deployment.md), then press Refresh.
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

      <div className="dash-toolbar">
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

      <Reveal>
        <div className="metric-grid">
          <MetricCard
            label="Total flows"
            value={loading ? "…" : formatInt(metrics.totalFlows)}
            sub="loaded from the API"
            loading={loading}
            ratio={totalRatio}
          />
          <MetricCard
            label="Attacks detected"
            value={loading ? "…" : formatInt(metrics.attacks)}
            tone="danger"
            sub="verdict = attack"
            loading={loading}
            ratio={attacksRatio}
          />
          <MetricCard
            label="Benign"
            value={loading ? "…" : formatInt(metrics.benign)}
            tone="ok"
            sub="verdict = benign"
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
            loading={loading}
            ratio={metrics.detectionRate}
          />
        </div>
      </Reveal>

      {flows.length === 0 && !loading && !flowsError && !backendOffline ? (
        <EmptyState message="No flows yet — the dashboard is live, but nothing has been captured. Start the sandbox and launch a scenario to generate traffic." />
      ) : null}

      <Reveal>
        <div className="dashboard-grid">
          <Card title="Traffic over time">
            <TrafficChart buckets={buckets} />
          </Card>
          <Card title="Class distribution">
            <ClassChart distribution={distribution} />
          </Card>
        </div>
      </Reveal>

      <Reveal delay={80}>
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
      </Reveal>

      <Reveal>
        <div className="dashboard-grid">
          <Card title="Flows">
            <FlowTable flows={flows} loading={loading} />
          </Card>
        </div>
      </Reveal>

      <Reveal>
        <div className="dashboard-grid">
          <Card title="Alerts">
            <AlertList
              alerts={alerts}
              loading={loading}
              onAlertUpdated={onAlertUpdated}
            />
          </Card>
        </div>
      </Reveal>
    </main>
  );
}
