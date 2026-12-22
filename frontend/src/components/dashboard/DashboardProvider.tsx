// Dashboard data provider — loads flows, alerts, scenarios, sandbox and
// health ONCE for every /dashboard route, so the split pages share one
// load instead of each re-fetching (and re-probing) the backend.
//
// Honesty rules (moved here unchanged from the old single dashboard page):
//  - Every metric is computed from flows actually fetched (see lib/stats).
//    Zero flows → empty states, never invented numbers.
//  - When the backend is unreachable or not hosted, the shell shows ONE
//    consolidated "Backend offline" banner naming the API target, and NO
//    per-section error banners: four "Not found" banners for flows,
//    alerts, scenarios and sandbox would be misleading — the resources
//    are not missing, the backend itself is absent (see lib/backendStatus).
//    Per-section errors appear only when the backend IS reachable and a
//    specific call really fails.
//  - Live verdicts from WS /ws/live — or, when the socket is unavailable
//    (Vercel serverless has no WebSockets), from the 2-second REST polling
//    fallback — are merged into the flow list as they arrive; nothing is
//    simulated.
//  - The dashboard itself does not require sign-in to view. Attack launches
//    and alert triage do require it (enforced by the backend and by the
//    panels), and unauthenticated calls fail with an honest 401 message.

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  getApiBaseUrl,
  getFlow,
  getHealth,
  getSandboxStatus,
  getScore,
  getToken,
  listAlerts,
  listFlows,
  listScenarios,
  resetSandbox,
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
import { isBackendOfflineError } from "@/lib/backendStatus";
import { mergeAlerts } from "@/lib/livePoll";
import { timeRangeBounds, type TimeRangeMode } from "@/lib/stats";
import { useLiveFeed } from "@/store/live";
import type { FlowInsight } from "@/components/dashboard/AiInsightsPanel";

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

export interface DashboardContextValue {
  flows: Flow[];
  alerts: Alert[];
  scenarios: Scenario[];
  sandbox: SandboxStatus | null;
  score: ModelScore | null;
  health: HealthDoc | null;
  insight: FlowInsight | null;
  insightLoading: boolean;
  loading: boolean;
  backendOffline: boolean;
  flowsError: string | null;
  alertsError: string | null;
  scenariosError: string | null;
  sandboxError: string | null;
  sandboxBusy: boolean;
  updatedAt: string | null;
  /** Overview time filter. "all" (the default) loads every flow, so
   *  pages that share this provider keep their previous behaviour;
   *  "today" / "last24h" / "custom" pass from/to to the flows API. */
  timeRange: TimeRangeMode;
  /** Custom-range dates (YYYY-MM-DD), used only when mode is "custom". */
  customFrom: string;
  customTo: string;
  setTimeRange: (
    mode: TimeRangeMode,
    customFrom?: string,
    customTo?: string,
  ) => void;
  /** Topbar search text — the overview's network-intel table filters
   *  its rows on this (IPs, class, port); other pages ignore it. */
  tableSearch: string;
  setTableSearch: (value: string) => void;
  loadAll: () => Promise<void>;
  onAlertUpdated: (updated: Alert) => void;
  onRunStarted: (run: ScenarioRun) => void;
  /** Re-fetch the sandbox status (used after an attack launch, when
   *  the panel reports the sandbox state it observed). */
  refreshSandbox: () => Promise<void>;
  startSandboxNow: () => Promise<void>;
  stopSandboxNow: () => Promise<void>;
  resetSandboxNow: () => Promise<void>;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { verdicts: liveVerdicts, polledAlerts } = useLiveFeed();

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
  const [timeRange, setTimeRangeMode] = useState<TimeRangeMode>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const seenLiveIds = useRef(new Set<string>());

  const setTimeRange = useCallback(
    (mode: TimeRangeMode, from?: string, to?: string) => {
      setTimeRangeMode(mode);
      if (from !== undefined) setCustomFrom(from);
      if (to !== undefined) setCustomTo(to);
    },
    [],
  );

  // Bounds the flows API is currently filtered to (null = no bound).
  // Recomputed from the time range on every load; live verdicts merged
  // below are checked against the same bounds.
  const rangeBounds = useMemo(
    () => timeRangeBounds(timeRange, customFrom, customTo),
    [timeRange, customFrom, customTo],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setFlowsError(null);
    setAlertsError(null);
    setScenariosError(null);
    setSandboxError(null);

    // Reachability probe first (GET /api/v1/health). When the backend is absent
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
    // The probe answered: keep the full /api/v1/health document for the System
    // health card (db / model / sandbox / uptime — all real values).
    if (healthResult.ok) setHealth(healthResult.value);
    else setHealth(null);

    let offline = false;

    // Auth-gated reads: /api/v1/scenarios and /api/v1/sandbox/status
    // require a token, but the dashboard is intentionally viewable
    // without sign-in. When no token is stored those two calls are
    // skipped entirely — firing them would 401 and log a console
    // error on every signed-out page load, and their sections already
    // render honest signed-out empty states from empty data.
    // Flows, alerts and score are public, so they still load.
    const signedIn = getToken() !== null;

    const flowsResult = await settled(
      listFlows({
        limit: FLOW_LIMIT,
        ...(rangeBounds.from ? { from: rangeBounds.from } : {}),
        ...(rangeBounds.to ? { to: rangeBounds.to } : {}),
      }),
    );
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

    const scenariosResult = signedIn
      ? await settled(listScenarios())
      : null;
    if (scenariosResult === null) {
      // No token stored: skipped, not failed (see signedIn above).
      setScenarios([]);
    } else if (!scenariosResult.ok) {
      setScenarios([]);
      if (!offline) {
        setScenariosError(
          errorMessage(scenariosResult.error, "Failed to load scenarios."),
        );
      }
    } else {
      setScenarios(scenariosResult.value);
    }

    const sandboxResult = signedIn
      ? await settled(getSandboxStatus())
      : null;
    if (sandboxResult === null) {
      // No token stored: skipped, not failed (see signedIn above).
      setSandbox(null);
    } else if (!sandboxResult.ok) {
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
  }, [rangeBounds]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Merge live verdicts into the flow list as they arrive (dedup by id).
  // Verdicts outside the active time range are skipped, so a live
  // verdict cannot reappear after the user filtered it out.
  useEffect(() => {
    const inRange = (flow: Flow): boolean => {
      const t = new Date(flow.captured_at).getTime();
      if (!Number.isFinite(t)) return true;
      if (rangeBounds.from && t < new Date(rangeBounds.from).getTime())
        return false;
      if (rangeBounds.to && t > new Date(rangeBounds.to).getTime())
        return false;
      return true;
    };
    const fresh = liveVerdicts.filter(
      (v) => !seenLiveIds.current.has(v.id) && inRange(v),
    );
    if (fresh.length === 0) return;
    for (const v of fresh) seenLiveIds.current.add(v.id);
    setFlows((prev) => [...fresh, ...prev].slice(0, FLOW_LIMIT));
  }, [liveVerdicts, rangeBounds]);

  // Merge alerts from the polling fallback (empty while on WebSocket, so
  // this is a no-op until the feed falls back to polling).
  useEffect(() => {
    if (polledAlerts.length === 0) return;
    setAlerts((prev) => mergeAlerts(prev, polledAlerts));
  }, [polledAlerts]);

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

  const refreshSandbox = useCallback(async () => {
    const result = await settled(getSandboxStatus());
    if (result.ok) setSandbox(result.value);
  }, []);

  const runSandboxAction = useCallback(
    async (action: () => Promise<SandboxStatus>, fallback: string) => {
      setSandboxError(null);
      setSandboxBusy(true);
      try {
        setSandbox(await action());
      } catch (err) {
        setSandboxError(err instanceof ApiError ? err.message : fallback);
      } finally {
        setSandboxBusy(false);
      }
    },
    [],
  );

  const startSandboxNow = useCallback(
    () => runSandboxAction(startSandbox, "Failed to start the sandbox."),
    [runSandboxAction],
  );
  const stopSandboxNow = useCallback(
    () => runSandboxAction(stopSandbox, "Failed to stop the sandbox."),
    [runSandboxAction],
  );
  const resetSandboxNow = useCallback(
    () => runSandboxAction(resetSandbox, "Failed to reset the sandbox."),
    [runSandboxAction],
  );

  const value = useMemo<DashboardContextValue>(
    () => ({
      flows,
      alerts,
      scenarios,
      sandbox,
      score,
      health,
      insight,
      insightLoading,
      loading,
      backendOffline,
      flowsError,
      alertsError,
      scenariosError,
      sandboxError,
      sandboxBusy,
      updatedAt,
      timeRange,
      customFrom,
      customTo,
      setTimeRange,
      tableSearch,
      setTableSearch,
      loadAll,
      onAlertUpdated,
      onRunStarted,
      refreshSandbox,
      startSandboxNow,
      stopSandboxNow,
      resetSandboxNow,
    }),
    [
      flows,
      alerts,
      scenarios,
      sandbox,
      score,
      health,
      insight,
      insightLoading,
      loading,
      backendOffline,
      flowsError,
      alertsError,
      scenariosError,
      sandboxError,
      sandboxBusy,
      updatedAt,
      timeRange,
      customFrom,
      customTo,
      setTimeRange,
      tableSearch,
      loadAll,
      onAlertUpdated,
      onRunStarted,
      refreshSandbox,
      startSandboxNow,
      stopSandboxNow,
      resetSandboxNow,
    ],
  );

  return (
    <DashboardContext.Provider value={value}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext);
  if (!ctx)
    throw new Error("useDashboard must be used inside <DashboardProvider>");
  return ctx;
}
