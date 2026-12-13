// Typed API client for the NeuroShield AI FastAPI backend.
//
// Base URL: NEXT_PUBLIC_API_URL, default http://localhost:8000.
// Auth: JWT Bearer token stored in localStorage under TOKEN_KEY.
// No secrets or tokens are hardcoded here.
//
// Error model: every failure throws ApiError, which carries the HTTP status
// and a human-readable message. The Phase 4 backend returns HTTP 501
// (`{"status": "not_implemented", "phase": "Phase 5", ...}`) for every
// Phase 5 endpoint, so callers can distinguish "not implemented yet" from
// "backend unreachable" (a failed fetch) and say so honestly in the UI.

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
} from "@/types";

export const TOKEN_KEY = "neuroshield_token";

/** Resolve the API base URL. Exported for tests; trims a trailing slash
 *  and falls back to the local default when the env var is empty. */
export function resolveApiBaseUrl(envValue?: string): string {
  const raw = (envValue ?? "").trim();
  if (raw.length === 0) return "http://localhost:8000";
  return raw.replace(/\/+$/, "");
}

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl(process.env.NEXT_PUBLIC_API_URL);
}

export function getWsBaseUrl(): string {
  const api = getApiBaseUrl();
  return api.replace(/^http:/, "ws:").replace(/^https:/, "wss:");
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

function friendlyMessage(status: number, detail: unknown): string {
  if (status === 0) {
    return "Backend unavailable — start the API server.";
  }
  if (status === 501) {
    return "Endpoint not implemented yet — the backend returns 501 (Phase 5 backend pending).";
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
  return apiGet<User>("/api/v1/auth/me");
}

// ---------------------------------------------------------------------------
// Health / flows / alerts
// ---------------------------------------------------------------------------

export async function getHealth(): Promise<{
  status: string;
  service?: string;
}> {
  return apiGet<{ status: string; service?: string }>("/health");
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

/** GET /api/v1/flows — accepts both the paginated envelope and a bare array. */
export async function listFlows(
  filters: FlowFilters = {},
): Promise<FlowListResponse> {
  const data = await apiGet<FlowListResponse | Flow[]>(
    `/api/v1/flows${buildFlowQuery(filters)}`,
  );
  if (Array.isArray(data)) return { items: data, total: data.length };
  return data;
}

/** GET /api/v1/flows/{id} — one flow plus model evidence. */
export async function getFlow(id: string): Promise<FlowDetail> {
  return apiGet<FlowDetail>(`/api/v1/flows/${encodeURIComponent(id)}`);
}

/** GET /api/v1/alerts — list alerts (optionally filtered by status). */
export async function listAlerts(status?: string): Promise<Alert[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const data = await apiGet<Alert[] | { items: Alert[] }>(
    `/api/v1/alerts${query}`,
  );
  return Array.isArray(data) ? data : data.items;
}

/** PATCH /api/v1/alerts/{id} — triage: acknowledge (triaged) or resolve. */
export async function triageAlert(
  id: string,
  triage: AlertTriageRequest,
): Promise<Alert> {
  return apiPatch<Alert>(`/api/v1/alerts/${encodeURIComponent(id)}`, triage);
}

// ---------------------------------------------------------------------------
// Scenarios / sandbox / score
// ---------------------------------------------------------------------------

/** GET /api/v1/scenarios — list training scenarios.
 *  (Assumed list endpoint; docs/api.md documents only the run endpoint.) */
export async function listScenarios(): Promise<Scenario[]> {
  const data = await apiGet<Scenario[] | { items: Scenario[] }>(
    "/api/v1/scenarios",
  );
  return Array.isArray(data) ? data : data.items;
}

/** POST /api/v1/scenarios/{id}/run — launch a scenario (auth + RBAC + safety gate). */
export async function runScenario(
  scenarioId: string,
  run: ScenarioRunRequest,
): Promise<ScenarioRun> {
  return apiPost<ScenarioRun>(
    `/api/v1/scenarios/${encodeURIComponent(scenarioId)}/run`,
    run,
  );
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

/** GET /api/v1/score — model metrics (detection rate, false positives, latency).
 *  Assumed endpoint: NOT listed in docs/api.md. The dashboard computes its
 *  metrics from real flows and never depends on this call succeeding. */
export async function getScore(): Promise<ModelScore> {
  return apiGet<ModelScore>("/api/v1/score");
}
