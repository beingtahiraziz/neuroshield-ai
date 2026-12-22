// Typed API client for the NeuroShield AI FastAPI backend.
//
// Backend URLs come ONLY from the environment — no host is hardcoded
// here, so the same build runs locally and on Vercel:
//  - NEXT_PUBLIC_API_URL — REST base, e.g. https://api.example.com
//    (unset → same-origin relative requests, e.g. "/api/v1/flows").
//    The backend now runs as serverless functions at same-origin /api
//    on the Vercel deployment, so an unset URL is the normal case.
//  - NEXT_PUBLIC_WS_URL — WebSocket base, e.g. wss://api.example.com
//    (unset → derived from NEXT_PUBLIC_API_URL, else the page origin).
//    WebSockets do not work on Vercel serverless; the live feed falls
//    back to polling the REST API (see src/store/live.tsx).
// Auth: JWT Bearer token stored in localStorage under TOKEN_KEY.
// No secrets or tokens are hardcoded here.
//
// Error model: every failure throws ApiError, which carries the HTTP status
// and a human-readable message. A 501 means an endpoint is genuinely not
// implemented; the Phase 5 backend implements auth, flows, alerts,
// scenarios, sandbox and the /ws/live feed, so a 501 now means a real gap,
// not a phase placeholder.

import type {
  Alert,
  AlertTriageRequest,
  Flow,
  FlowDetail,
  FlowFilters,
  FlowListResponse,
  LoginRequest,
  ModelScore,
  SandboxStatus,
  Scenario,
  ScenarioRun,
  ScenarioRunRequest,
  TokenResponse,
  User,
  UserCreateRequest,
} from "@/types";
import { downloadCsv } from "@/lib/csv";

export const TOKEN_KEY = "neuroshield_token";

/** Resolve the API base URL. Exported for tests; trims a trailing slash.
 *  An unset/blank env var means same-origin relative requests ("") —
 *  there is no hardcoded host. Set NEXT_PUBLIC_API_URL for local dev
 *  and in the Vercel project settings. */
export function resolveApiBaseUrl(envValue?: string): string {
  const raw = (envValue ?? "").trim();
  if (raw.length === 0) return "";
  return raw.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
}

export function getWsBaseUrl(): string {
  const explicit = (process.env.NEXT_PUBLIC_WS_URL ?? "").trim();
  if (explicit.length > 0) return explicit.replace(/\/+$/, "");
  const api = getApiBaseUrl();
  if (api.length > 0) {
    return api.replace(/^http:/, "ws:").replace(/^https:/, "wss:");
  }
  if (typeof window !== "undefined" && window.location) {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${window.location.host}`;
  }
  return "";
}

/** Error thrown by every API call. `status` is the HTTP status, or 0 when
 *  the backend could not be reached at all (network error / server down). */
export class ApiError extends Error {
  readonly status: number;
  readonly isNotImplemented: boolean;
  readonly isUnreachable: boolean;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNotImplemented = status === 501;
    this.isUnreachable = status === 0;
  }
}

// ---------------------------------------------------------------------------
// Backend wire-format normalization.
//
// The FastAPI backend returns snake_case records with its own field names
// (flow_id / scored_at / "ATTACK" / "BENIGN", alert_id, numeric ids),
// while the dashboard components use the frontend types (id /
// captured_at / "attack" / "benign", string ids). Every list/detail call
// below runs its payload through these normalizers so a real backend
// response renders correctly instead of showing `undefined` cells and
// zero attack counts. Unknown/missing fields fall back to safe empties.
// ---------------------------------------------------------------------------

type RawRecord = Record<string, unknown>;

function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Normalize one backend flow (or flat WS verdict) to the Flow type. */
export function normalizeFlow(raw: RawRecord): Flow {
  const verdictRaw = asString(raw.verdict).toLowerCase();
  return {
    id: asString(raw.id ?? raw.flow_id),
    captured_at: asString(raw.captured_at ?? raw.scored_at),
    src_ip: typeof raw.src_ip === "string" ? raw.src_ip : null,
    dst_ip: typeof raw.dst_ip === "string" ? raw.dst_ip : null,
    dst_port: asNumber(raw.dst_port, 0),
    predicted_class: asString(
      raw.predicted_class,
      "BENIGN",
    ) as Flow["predicted_class"],
    confidence: asNumber(raw.confidence, 0),
    verdict: verdictRaw === "attack" ? "attack" : "benign",
    model_version_id:
      raw.model_version_id !== undefined && raw.model_version_id !== null
        ? asString(raw.model_version_id)
        : raw.model_version !== undefined && raw.model_version !== null
          ? asString(raw.model_version)
          : null,
  };
}

/** Normalize one backend alert (alert_id → id). */
export function normalizeAlert(raw: RawRecord): Alert {
  const statusRaw = asString(raw.status, "new");
  return {
    id: asString(raw.id ?? raw.alert_id),
    flow_id: asString(raw.flow_id),
    severity: (["low", "medium", "high", "critical"].includes(
      asString(raw.severity).toLowerCase(),
    )
      ? asString(raw.severity).toLowerCase()
      : "medium") as Alert["severity"],
    status: (["new", "triaged", "resolved", "false_positive"].includes(
      statusRaw,
    )
      ? statusRaw
      : "new") as Alert["status"],
    triaged_by: typeof raw.triaged_by === "string" ? raw.triaged_by : null,
    notes: typeof raw.notes === "string" ? raw.notes : null,
    created_at: asString(raw.created_at),
  };
}

/** Normalize one backend scenario (numeric id → string id). */
export function normalizeScenario(raw: RawRecord): Scenario {
  return {
    id: asString(raw.id),
    name: asString(raw.name),
    attack_type: asString(
      raw.attack_type,
      "PortScan",
    ) as Scenario["attack_type"],
    intensity: asNumber(raw.intensity, 1),
    created_by:
      raw.created_by !== undefined && raw.created_by !== null
        ? asString(raw.created_by)
        : null,
    created_at: asString(raw.created_at),
    available: typeof raw.available === "boolean" ? raw.available : undefined,
    availability_note:
      typeof raw.availability_note === "string"
        ? raw.availability_note
        : undefined,
  };
}

/** Normalize one backend scenario run (numeric ids → string ids). */
export function normalizeScenarioRun(raw: RawRecord): ScenarioRun {
  return {
    id: asString(raw.id),
    scenario_id: asString(raw.scenario_id),
    started_by:
      raw.started_by !== undefined && raw.started_by !== null
        ? asString(raw.started_by)
        : null,
    started_at: asString(raw.started_at),
    ended_at: typeof raw.ended_at === "string" ? raw.ended_at : null,
    status: (["running", "completed", "stopped", "failed"].includes(
      asString(raw.status),
    )
      ? asString(raw.status)
      : "failed") as ScenarioRun["status"],
    dispatch:
      raw.dispatch !== undefined && typeof raw.dispatch === "object"
        ? (raw.dispatch as Record<string, unknown>)
        : undefined,
    available: typeof raw.available === "boolean" ? raw.available : undefined,
  };
}

function friendlyMessage(status: number, detail: unknown): string {
  if (status === 0) {
    return "Backend unavailable — start the API server.";
  }
  if (status === 501) {
    return "Endpoint not implemented — the backend returned 501 for this endpoint.";
  }
  if (status === 401) {
    return "Not signed in — please log in and try again.";
  }
  if (status === 403) {
    return "Forbidden — your role does not allow this action.";
  }
  if (status === 404) {
    return "Not found — the backend has no such resource.";
  }
  if (status === 429) {
    return "Rate limited — please wait a moment and try again.";
  }
  if (typeof detail === "string" && detail.trim().length > 0) {
    return detail;
  }
  return `Request failed (HTTP ${status}).`;
}

function extractDetail(body: unknown): unknown {
  if (body !== null && typeof body === "object" && "detail" in body) {
    return (body as { detail: unknown }).detail;
  }
  return undefined;
}

/** Low-level request helper. Adds the Bearer token when one is stored. */
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${getApiBaseUrl()}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, friendlyMessage(0, undefined));
  }

  if (res.status === 204) return undefined as T;

  let body: unknown = undefined;
  const text = await res.text();
  if (text.length > 0) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    // A 404 with no API base configured is not a missing resource: the
    // request went same-origin to this deployment, which serves the API
    // at /api — so the 404 says "no backend function answered", not
    // "this resource is missing".
    if (res.status === 404 && getApiBaseUrl().length === 0) {
      throw new ApiError(
        404,
        "Backend not hosted — this deployment serves no API at /api for this request, so the backend is not reachable. Check the deployment, then try again.",
      );
    }
    throw new ApiError(
      res.status,
      friendlyMessage(res.status, extractDetail(body)),
    );
  }
  return body as T;
}

export async function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "GET" });
}

export async function apiPost<T>(path: string, payload?: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "POST",
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
}

export async function apiPatch<T>(path: string, payload: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function apiDelete<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: "DELETE" });
}

// ---------------------------------------------------------------------------
// Auth — token handling (localStorage only; nothing is hardcoded)
// ---------------------------------------------------------------------------

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable (private mode, etc.) — session just won't persist.
  }
}

/** POST /api/v1/auth/login — returns a JWT; stores it and returns it. */
export async function login(credentials: LoginRequest): Promise<TokenResponse> {
  const token = await apiPost<TokenResponse>("/api/v1/auth/login", credentials);
  if (token?.access_token) setToken(token.access_token);
  return token;
}

export function logout(): void {
  setToken(null);
}

/** GET /api/v1/auth/me — current user for the stored token. */
export async function getMe(): Promise<User> {
  const raw = await apiGet<RawRecord>("/api/v1/auth/me");
  return normalizeUser(raw);
}

/** Normalize one backend user (numeric id → string id). */
export function normalizeUser(raw: RawRecord): User {
  return {
    id: asString(raw.id),
    email: asString(raw.email),
    username: typeof raw.username === "string" ? raw.username : null,
    role: (["admin", "instructor", "trainee"].includes(
      asString(raw.role).toLowerCase(),
    )
      ? asString(raw.role).toLowerCase()
      : "trainee") as User["role"],
    created_at: asString(raw.created_at),
  };
}

/** GET /api/v1/auth/users — list users (admin only). Accepts a bare
 *  array or an {items} / {users} envelope. */
export async function listUsers(): Promise<User[]> {
  const data = await apiGet<
    User[] | { items: unknown[] } | { users: unknown[] }
  >("/api/v1/auth/users");
  const raw: unknown[] = Array.isArray(data)
    ? data
    : "users" in data
      ? data.users
      : data.items;
  return raw.map((u) => normalizeUser(u as RawRecord));
}

/** POST /api/v1/auth/register — create a user (admin only). */
export async function registerUser(payload: UserCreateRequest): Promise<User> {
  const raw = await apiPost<RawRecord>("/api/v1/auth/register", payload);
  return normalizeUser(raw);
}

/** DELETE /api/v1/auth/users/{id} — delete a user (admin only). */
export async function deleteUser(id: string): Promise<void> {
  await apiDelete<void>(`/api/v1/auth/users/${encodeURIComponent(id)}`);
}

// ---------------------------------------------------------------------------
// Health / flows / alerts
// ---------------------------------------------------------------------------

export async function getHealth(): Promise<HealthDoc> {
  return apiGet<HealthDoc>("/api/v1/health");
}

export type ReputationResult = {
  ip_address: string;
  abuse_confidence_score: number | null;
  total_reports: number | null;
  country_code: string | null;
  last_reported_at: string | null;
  source: string;
};

export async function getIntegrationStatus(): Promise<{ abuseipdb: { configured: boolean } }> {
  return apiGet("/api/v1/integrations/status");
}

export async function checkPublicIp(ipAddress: string): Promise<ReputationResult> {
  return apiPost("/api/v1/integrations/abuseipdb/check", { ip_address: ipAddress });
}

/** Full /api/v1/health document (backend/app/api/v1/health.py). Every field
 *  except `status` is optional: older or partial backends may omit
 *  sections, and the dashboard renders what is present. */
export interface HealthDoc {
  status: string;
  service?: string;
  db?: { status?: string; scheme?: string };
  model?: {
    artefacts_present?: boolean;
    backend?: string;
    data_source?: string;
  };
  sandbox?: {
    docker_available?: boolean;
    running?: boolean;
    error?: string;
  };
  uptime_seconds?: number;
}

function buildFlowQuery(filters: FlowFilters = {}): string {
  const params = new URLSearchParams();
  if (filters.predicted_class)
    params.set("predicted_class", filters.predicted_class);
  if (filters.verdict) params.set("verdict", filters.verdict);
  if (filters.dst_port !== undefined)
    params.set("dst_port", String(filters.dst_port));
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.limit !== undefined) params.set("limit", String(filters.limit));
  if (filters.offset !== undefined)
    params.set("offset", String(filters.offset));
  const query = params.toString();
  return query.length > 0 ? `?${query}` : "";
}

/** GET /api/v1/flows — accepts the paginated envelope ({items,total}),
 *  the backend's {flows,count} envelope, and a bare array. Every flow is
 *  normalized to the frontend Flow type (see normalizeFlow). */
export async function listFlows(
  filters: FlowFilters = {},
): Promise<FlowListResponse> {
  const data = await apiGet<
    FlowListResponse | Flow[] | { flows: unknown[]; count?: number }
  >(`/api/v1/flows${buildFlowQuery(filters)}`);
  if (Array.isArray(data)) {
    const items = (data as unknown[]).map((f) => normalizeFlow(f as RawRecord));
    return { items, total: items.length };
  }
  if ("flows" in data && Array.isArray((data as { flows?: unknown }).flows)) {
    const flows = (data as unknown as { flows: RawRecord[]; count?: number })
      .flows;
    const items = flows.map((f) => normalizeFlow(f));
    return { items, total: (data as { count?: number }).count ?? items.length };
  }
  const items = ((data as FlowListResponse).items ?? []).map((f) =>
    normalizeFlow(f as unknown as RawRecord),
  );
  return { items, total: (data as FlowListResponse).total ?? items.length };
}

/** GET /api/v1/flows/export — download the full filtered flow set as CSV
 *  from the backend (unlike the dashboard's client-side export, which
 *  covers only the flows already loaded in the browser). */
export async function exportFlowsCsv(filters: FlowFilters = {}): Promise<void> {
  const csv = await apiGet<string>(
    `/api/v1/flows/export${buildFlowQuery(filters)}`,
  );
  downloadCsv("neuroshield-flows.csv", csv);
}

/** GET /api/v1/alerts/export — download the full filtered alert set as CSV. */
export async function exportAlertsCsv(status?: string): Promise<void> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const csv = await apiGet<string>(`/api/v1/alerts/export${query}`);
  downloadCsv("neuroshield-alerts.csv", csv);
}

/** GET /api/v1/flows/{id} — one flow plus model evidence. */
export async function getFlow(id: string): Promise<FlowDetail> {
  const raw = await apiGet<RawRecord>(
    `/api/v1/flows/${encodeURIComponent(id)}`,
  );
  const flow = normalizeFlow(raw);
  const detail: FlowDetail = { ...flow };
  if (raw.explanation !== undefined && typeof raw.explanation === "object") {
    const top = (raw.explanation as RawRecord).top_features;
    if (Array.isArray(top)) {
      const contributions: Record<string, number> = {};
      for (const feat of top as RawRecord[]) {
        const key = asString(feat.key);
        if (key) contributions[key] = asNumber(feat.contribution, 0);
      }
      detail.contributions = contributions;
    }
  }
  return detail;
}

/** GET /api/v1/alerts — list alerts (optionally filtered by status).
 *  Accepts a bare array, {items}, or the backend's {alerts,count}
 *  envelope. Every alert is normalized (alert_id → id). */
export async function listAlerts(status?: string): Promise<Alert[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const data = await apiGet<
    Alert[] | { items: unknown[] } | { alerts: unknown[] }
  >(`/api/v1/alerts${query}`);
  const raw: unknown[] = Array.isArray(data)
    ? data
    : "alerts" in data
      ? data.alerts
      : data.items;
  return raw.map((a) => normalizeAlert(a as RawRecord));
}

/** POST /api/v1/alerts/{id}/triage — acknowledge (triaged) or resolve. */
export async function triageAlert(
  id: string,
  triage: AlertTriageRequest,
): Promise<Alert> {
  const raw = await apiPost<RawRecord>(
    `/api/v1/alerts/${encodeURIComponent(id)}/triage`,
    triage,
  );
  return normalizeAlert(raw);
}

// ---------------------------------------------------------------------------
// Scenarios / sandbox / score
// ---------------------------------------------------------------------------

/** GET /api/v1/scenarios — list training scenarios.
 *  Accepts a bare array, {items}, or the backend's {scenarios,count}
 *  envelope. Every scenario is normalized (numeric id → string id). */
export async function listScenarios(): Promise<Scenario[]> {
  const data = await apiGet<
    Scenario[] | { items: unknown[] } | { scenarios: unknown[] }
  >("/api/v1/scenarios");
  const raw: unknown[] = Array.isArray(data)
    ? data
    : "scenarios" in data
      ? data.scenarios
      : data.items;
  return raw.map((s) => normalizeScenario(s as RawRecord));
}

/** POST /api/v1/scenarios/{id}/run — launch a scenario (auth + RBAC + safety gate). */
export async function runScenario(
  scenarioId: string,
  run: ScenarioRunRequest,
): Promise<ScenarioRun> {
  const raw = await apiPost<RawRecord>(
    `/api/v1/scenarios/${encodeURIComponent(scenarioId)}/run`,
    run,
  );
  return normalizeScenarioRun(raw);
}

/** GET /api/v1/sandbox/status — sandbox state.
 *  (Assumed status endpoint; docs/api.md documents start/stop/reset.) */
export async function getSandboxStatus(): Promise<SandboxStatus> {
  return apiGet<SandboxStatus>("/api/v1/sandbox/status");
}

/** POST /api/v1/sandbox/start — start the sandbox. */
export async function startSandbox(): Promise<SandboxStatus> {
  return apiPost<SandboxStatus>("/api/v1/sandbox/start");
}

/** POST /api/v1/sandbox/stop — stop the sandbox (also halts a running attack). */
export async function stopSandbox(): Promise<SandboxStatus> {
  return apiPost<SandboxStatus>("/api/v1/sandbox/stop");
}

/** POST /api/v1/sandbox/reset — reset the sandbox to a clean state. */
export async function resetSandbox(): Promise<SandboxStatus> {
  return apiPost<SandboxStatus>("/api/v1/sandbox/reset");
}

/** GET /api/v1/score — recorded model metrics. The response identifies its
 *  data source so synthetic evaluation is not presented as real-world results.
 *  Dashboard traffic metrics are still computed from recorded flows. */
export async function getScore(): Promise<ModelScore> {
  return apiGet<ModelScore>("/api/v1/score");
}
