// SOC dashboard — modern app shell: left sidebar navigation, top bar with
// live status and user chip, KPI cards, charts, flows + verdict feed,
// alerts with triage, attack controls and sandbox status.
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
import Link from "next/link";
import {
  ApiError,
  getApiBaseUrl,
  getFlow,
  getHealth,
  getSandboxStatus,
  getScore,
  listAlerts,
  listFlows,
  listScenarios,
  startSandbox,
  stopSandbox,
  type HealthDoc,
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
  recentActivity,
  topThreats,
} from "@/lib/stats";
import {
  backendTargetDescription,
  isBackendOfflineError,
} from "@/lib/backendStatus";
import { formatInt, pct } from "@/lib/format";
import { useLiveFeed } from "@/store/live";
import { useAuth } from "@/store/auth";
import { MetricCard } from "@/components/dashboard/MetricCard";
import { TrafficChart } from "@/components/dashboard/TrafficChart";
import { ClassChart } from "@/components/dashboard/ClassChart";
import { SeverityDonut } from "@/components/dashboard/SeverityDonut";
import { TopThreats } from "@/components/dashboard/TopThreats";
import { CriticalAlertsRail } from "@/components/dashboard/CriticalAlertsRail";
import {
  AiInsightsPanel,
  type FlowInsight,
} from "@/components/dashboard/AiInsightsPanel";
import { SystemHealthCard } from "@/components/dashboard/SystemHealthCard";
import { VerdictFeed } from "@/components/dashboard/VerdictFeed";
import { Sidebar, type DashboardSection } from "@/components/dashboard/Sidebar";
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

export default function DashboardPage() {
  const { status: liveStatus, verdicts: liveVerdicts } = useLiveFeed();
  const { user, logout } = useAuth();

  const [flows, setFlows] = useState<Flow[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [sandbox, setSandbox] = useState<SandboxStatus | null>(null);
  const [score, setScore] = useState<ModelScore | null>(null);
  const [health, setHealth] = useState<HealthDoc | null>(null);
  const [insight, setInsight] = useState<FlowInsight | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);
  const insightFlowId = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendOffline, setBackendOffline] = useState(false);
  const [flowsError, setFlowsError] = useState<string | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [scenariosError, setScenariosError] = useState<string | null>(null);
  const [sandboxError, setSandboxError] = useState<string | null>(null);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] =
    useState<DashboardSection>("overview");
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
      setHealth(null);
      setInsight(null);
      insightFlowId.current = null;
      setBackendOffline(true);
      setUpdatedAt(new Date().toLocaleTimeString());
      setLoading(false);
      return;
    }
    // The probe answered: keep the full /health document for the System
    // health card (db / model / sandbox / uptime — all real values).
    if (healthResult.ok) setHealth(healthResult.value);
    else setHealth(null);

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

  // AI insights: fetch the real model explanation (GET /api/v1/flows/{id}
  // → explanation.top_features) for the highest-confidence attack flow.
  // Best effort only — a missing explanation leaves the panel in its
  // honest empty state, and the fetch runs once per flow id.
  useEffect(() => {
    if (backendOffline || loading) return;
    const attacks = flows.filter((f) => f.verdict === "attack");
    if (attacks.length === 0) {
      setInsight(null);
      insightFlowId.current = null;
      return;
    }
    const top = attacks.reduce((best, f) =>
      f.confidence > best.confidence ? f : best,
    );
    if (insightFlowId.current === top.id) return;
    insightFlowId.current = top.id;
    let cancelled = false;
    setInsightLoading(true);
    getFlow(top.id)
      .then((detail) => {
        if (cancelled) return;
        const contributions = detail.contributions ?? {};
        const features = Object.entries(contributions)
          .map(([name, contribution]) => ({ name, contribution }))
          .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
          .slice(0, 5);
        setInsight(
          features.length > 0
            ? {
                flowId: top.id,
                predictedClass: top.predicted_class,
                confidence: top.confidence,
                features,
              }
            : null,
        );
      })
      .catch(() => {
        if (!cancelled) setInsight(null);
      })
      .finally(() => {
        if (!cancelled) setInsightLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [flows, backendOffline, loading]);

  const metrics = useMemo(() => computeDashboardMetrics(flows), [flows]);
  const buckets = useMemo(() => bucketFlowsByTime(flows), [flows]);
  const distribution = useMemo(() => classDistribution(flows), [flows]);
  const threatRows = useMemo(() => topThreats(flows), [flows]);
  // The flows table is the recent-activity surface: newest first, capped
  // at the same FLOW_LIMIT the API load uses, so search/export still
  // cover exactly the loaded set.
  const activity = useMemo(() => recentActivity(flows, FLOW_LIMIT), [flows]);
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

  const navigate = useCallback((section: DashboardSection) => {
    setActiveSection(section);
    setSidebarOpen(false);
  }, []);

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

  const stopSandboxNow = async () => {
    setSandboxError(null);
    setSandboxBusy(true);
    try {
      setSandbox(await stopSandbox());
    } catch (err) {
      setSandboxError(
        err instanceof ApiError ? err.message : "Failed to stop the sandbox.",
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
    <div className={`app-shell${sidebarOpen ? " sidebar-open" : ""}`}>
      <Sidebar
        active={activeSection}
        onNavigate={navigate}
        backendOffline={backendOffline}
      />
      <div
        className="app-backdrop"
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />
      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="sidebar-toggle"
            aria-expanded={sidebarOpen}
            aria-controls="dashboard-sidebar"
            aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <span className="bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
          <span
            className="topbar-dot"
            role="status"
            aria-label={
              liveStatus === "connected"
                ? "Live feed connected"
                : "Live feed offline — sign in to connect"
            }
            title={liveLabel}
          >
            <span
              className={`status-dot ${liveStatus === "connected" ? "live" : "down"}`}
              aria-hidden="true"
            />
          </span>
          <h1>SOC Dashboard</h1>
          <span className="topbar-tag">Phase 5</span>
          <span className="topbar-live">
            <span
              className={`status-dot ${liveStatus === "connected" ? "live" : "down"}`}
            />
            {liveLabel}
            {` · ${flows.length} flows loaded`}
            {updatedAt ? ` · updated ${updatedAt}` : ""}
          </span>
          <div className="topbar-actions">
            <Button
              variant="secondary"
              size="small"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </Button>
            {user ? (
              <>
                <span className="user-chip" title={user.email}>
                  {user.email} <span className="role">{user.role}</span>
                </span>
                <Button variant="secondary" size="small" onClick={logout}>
                  Sign out
                </Button>
              </>
            ) : (
              <Link href="/login" className="btn btn-secondary btn-small">
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="app-content">
          {backendOffline ? (
            <div className="banner offline-banner" role="alert">
              <strong>Backend offline</strong> —{" "}
              {backendTargetDescription(getApiBaseUrl())} is not reachable, so
              the backend is not hosted right now. Flows, alerts, scenarios and
              the sandbox are all unavailable until it is — none of them is
              individually missing, which is why there is only this one banner
              instead of an error per section. Deploy the FastAPI backend, set{" "}
              <code>NEXT_PUBLIC_API_URL</code> in the Vercel project settings
              (see docs/vercel-deployment.md), then press Refresh.
            </div>
          ) : null}

          {flowsError ? <ErrorBanner message={`Flows: ${flowsError}`} /> : null}
          {alertsError ? (
            <ErrorBanner message={`Alerts: ${alertsError}`} />
          ) : null}
          {scenariosError ? (
            <ErrorBanner message={`Scenarios: ${scenariosError}`} />
          ) : null}
          {sandboxError ? (
            <ErrorBanner message={`Sandbox: ${sandboxError}`} />
          ) : null}

          <section id="overview" aria-label="Overview">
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
                    metrics.detectionRate === null
                      ? "—"
                      : pct(metrics.detectionRate)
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

            {flows.length === 0 &&
            !loading &&
            !flowsError &&
            !backendOffline ? (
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
                  <div className="dash-split" id="flows">
                    <Reveal>
                      <Card
                        title="Flows"
                        subtitle="Recent activity — newest first; search and export apply to these rows"
                        action={`${flows.length} loaded`}
                      >
                        <FlowTable flows={activity} loading={loading} />
                      </Card>
                    </Reveal>
                    <Reveal delay={80}>
                      <Card
                        title="Live verdict feed"
                        subtitle="Newest first, from the live WebSocket feed"
                        action={
                          liveStatus === "connected" ? (
                            <span className="live-pill">● Live</span>
                          ) : (
                            "Offline"
                          )
                        }
                      >
                        <VerdictFeed verdicts={liveVerdicts} />
                      </Card>
                    </Reveal>
                  </div>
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
                    <Card
                      title="System health"
                      subtitle="Live values from /health"
                    >
                      <SystemHealthCard
                        health={health}
                        offline={backendOffline}
                      />
                    </Card>
                  </Reveal>
                </aside>
              </div>
            </Reveal>
          </section>

          <section id="alerts" aria-label="Alerts">
            <Reveal>
              <Card
                title="Alerts"
                subtitle="Triage only changes an alert after the API confirms it"
                action={`${alerts.length} total`}
              >
                <AlertList
                  alerts={alerts}
                  loading={loading}
                  onAlertUpdated={onAlertUpdated}
                />
              </Card>
            </Reveal>
          </section>

          <div className="dash-stack">
            <section id="scenarios" aria-label="Scenarios">
              <Reveal>
                <Card
                  title="Attack control"
                  subtitle="Scenarios run only inside the isolated sandbox"
                  action={`${scenarios.length} scenarios`}
                >
                  <AttackPanel
                    scenarios={scenarios}
                    loading={loading}
                    sandbox={sandbox}
                    onSandboxChange={setSandbox}
                    onRunStarted={onRunStarted}
                  />
                </Card>
              </Reveal>
            </section>

            <section id="sandbox" aria-label="Sandbox">
              <Reveal>
                <Card
                  title="Sandbox"
                  subtitle="Docker-isolated attack range on its own internal network"
                >
                  <div className="sandbox-status">
                    <span
                      className={`status-dot ${sandbox?.status === "running" ? "live" : "down"}`}
                    />
                    <strong>
                      {sandbox
                        ? `Sandbox: ${sandbox.status}`
                        : "Sandbox: unknown — backend not reached"}
                    </strong>
                    {sandbox?.detail ? (
                      <span className="detail">{sandbox.detail}</span>
                    ) : null}
                  </div>
                  <p className="muted">
                    The sandbox hosts the vulnerable web server that attacks run
                    against. It starts stopped; launching a scenario starts it,
                    and stopping it halts any running attack.
                  </p>
                  <div className="panel-row">
                    {sandbox?.status === "stopped" ? (
                      <Button
                        size="small"
                        onClick={() => void startSandboxNow()}
                        disabled={sandboxBusy}
                      >
                        {sandboxBusy ? "Starting…" : "Start sandbox"}
                      </Button>
                    ) : null}
                    {sandbox?.status === "running" ? (
                      <Button
                        variant="danger"
                        size="small"
                        onClick={() => void stopSandboxNow()}
                        disabled={sandboxBusy}
                      >
                        {sandboxBusy ? "Stopping…" : "Stop sandbox"}
                      </Button>
                    ) : null}
                    {sandbox === null && !backendOffline ? (
                      <span className="muted">
                        Status appears once the backend answers.
                      </span>
                    ) : null}
                  </div>
                </Card>
              </Reveal>
            </section>
          </div>

          <p className="app-foot">
            <span>NEUROSHIELD AI · PHASE 5</span>
            <span>FREE &amp; OPEN-SOURCE · NO DEMO DATA</span>
          </p>
        </main>
      </div>
    </div>
  );
}
