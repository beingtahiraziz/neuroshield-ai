// Shared types — NeuroShield AI frontend.
//
// Wire format: snake_case JSON, matching the FastAPI/Pydantic backend
// (docs/database.md field names; docs/api.md routes).
//
// ASSUMPTIONS (backend schemas are skeleton-only in Phase 4 — see
// backend/app/schemas/*.py, which contain no fields yet):
//  - Login follows the FastAPI OAuth2-password convention:
//    POST /api/v1/auth/login returns { access_token, token_type: "bearer" }.
//  - GET /api/v1/flows returns a paginated envelope
//    { items: Flow[], total: number }; listFlows() also accepts a bare
//    array response, in case the backend returns one.
//  - GET /api/v1/scenarios returns a bare array of Scenario.
//  - GET /api/v1/sandbox/status returns { status: "running" | "stopped", ... }.
//  - GET /api/v1/score is NOT listed in docs/api.md; it is included as an
//    assumed endpoint for model metrics and the dashboard never depends on
//    it — metrics are computed from real flows instead.
//  - WS /ws/live broadcasts { type: "verdict", flow: Flow } messages.

export type TrafficClass =
  | "BENIGN"
  | "PortScan"
  | "SYNFlood"
  | "BruteForce"
  | "PacketInjection";

export type Verdict = "benign" | "attack";

export type Role = "admin" | "instructor" | "trainee";

export interface User {
  id: string;
  email: string;
  /** Optional handle (e.g. "@Tahir123") — login accepts email OR username. */
  username?: string | null;
  role: Role;
  created_at: string;
}

/** Payload for creating a user (POST /api/v1/auth/register, admin only). */
export interface UserCreateRequest {
  email: string;
  /** Optional handle, e.g. "@Tahir123". */
  username?: string;
  /** Minimum 8 characters (enforced by the backend). */
  password: string;
  role: Role;
}
export interface LoginRequest {
  /** Email OR username — the backend looks the user up by either.
   *  Sent exactly as typed; there is no client-side email-format
   *  validation on this field, so a username like @Tahir123 passes
   *  through as-is. */
  identifier: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

/** One classified network flow (backend `flows` table). */
export interface Flow {
  id: string;
  captured_at: string;
  src_ip?: string | null;
  dst_ip?: string | null;
  dst_port: number;
  predicted_class: TrafficClass;
  confidence: number;
  verdict: Verdict;
  model_version_id?: string | null;
}

/** A flow plus the model evidence behind its verdict (GET /flows/{id}). */
export interface FlowDetail extends Flow {
  /** Raw CICFlowMeter feature values, when the backend exposes them. */
  features?: Record<string, number> | null;
  /** Per-feature contribution to the verdict, when exposed. */
  contributions?: Record<string, number> | null;
}

export interface FlowListResponse {
  items: Flow[];
  total: number;
}

export interface FlowFilters {
  predicted_class?: TrafficClass;
  verdict?: Verdict;
  /** Destination port, exact match. */
  dst_port?: number;
  /** ISO-8601 lower bound on captured_at. */
  from?: string;
  /** ISO-8601 upper bound on captured_at. */
  to?: string;
  limit?: number;
  offset?: number;
}

export type AlertSeverity = "low" | "medium" | "high" | "critical";
export type AlertStatus = "new" | "triaged" | "resolved" | "false_positive";

export interface Alert {
  id: string;
  flow_id: string;
  severity: AlertSeverity;
  status: AlertStatus;
  triaged_by?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface AlertTriageRequest {
  status: AlertStatus;
  notes?: string;
}

export interface Scenario {
  id: string;
  name: string;
  attack_type: Exclude<TrafficClass, "BENIGN">;
  intensity: number;
  created_by?: string | null;
  created_at?: string;
  /** False for the blocked attack types (SYNFlood / BruteForce /
   *  PacketInjection) — those never generate traffic. */
  available?: boolean;
  availability_note?: string;
}

export interface ScenarioRun {
  id: string;
  scenario_id: string;
  started_by?: string | null;
  started_at: string;
  ended_at?: string | null;
  status: "running" | "completed" | "stopped" | "failed";
  /** The attack controller's run record (status "unavailable" for the
   *  blocked attack types — no traffic was generated). */
  dispatch?: Record<string, unknown>;
  available?: boolean;
}

export interface ScenarioRunRequest {
  intensity?: number;
  /** Attack duration in seconds. */
  duration_seconds?: number;
  /** Sandbox target (default 172.30.0.10). Must be inside 172.30.0.0/24. */
  target?: string;
  /** Operator confirmation — must be exactly "I OWN THIS SANDBOX".
   *  The dashboard sends it only when the user clicks the second,
   *  explicit confirm button. */
  confirmation?: string;
}

export type SandboxState = "running" | "stopped" | "starting" | "error";

export interface SandboxStatus {
  status: SandboxState;
  /** Free-form backend detail, e.g. container state. */
  detail?: string | null;
}

/** Model score — GET /api/v1/score returns the recorded evaluation
 *  metrics from ml/models/dnn_metrics.json (synthetic held-out
 *  evaluation). All fields optional: the backend may not expose any
 *  of them yet. The recorded values are labelled synthetic — never
 *  real CICIDS2017 results. */
export interface ModelScore {
  model_version?: string;
  detection_rate?: number;
  false_positive_rate?: number;
  latency_ms?: number;
  /** Recorded accuracy from dnn_metrics.json (synthetic evaluation). */
  accuracy?: number;
  /** Recorded macro F1 from dnn_metrics.json (synthetic evaluation). */
  macro_f1?: number;
  /** Always "synthetic" for the recorded metrics. */
  data_source?: string;
  /** Number of flows the recorded metrics were evaluated on. */
  n_samples?: number;
  /** Per-class precision / recall / F1 / support, when recorded. */
  per_class?: Record<string, PerClassScore>;
  /** Honesty note carried by the endpoint (synthetic labelling). */
  note?: string;
}

/** One class's recorded precision / recall / F1 / support. */
export interface PerClassScore {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

/** Messages broadcast on WS /ws/live. The verdict message carries the
 *  scored flow twice: as a `flow` object (dashboard Flow shape) and as
 *  flat fields (flow_id / scored_at / predicted_class / confidence /
 *  verdict, backend shape) — clients accept either. */
export type LiveMessage =
  | { type: "verdict"; flow: Flow }
  | {
      type: "verdict";
      flow_id: string;
      scored_at: string;
      predicted_class: TrafficClass;
      confidence: number;
      verdict: string;
      [key: string]: unknown;
    }
  | { type: "heartbeat"; at: string }
  | { type: string; [key: string]: unknown };

export type LiveConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "closed"
  | "unavailable"
  /** WebSocket failed; the feed now polls the REST API every 2 seconds. */
  | "polling";
