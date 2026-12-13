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
  role: Role;
  created_at: string;
}

export interface LoginRequest {
  email: string;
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
export type AlertStatus = "new" | "triaged" | "resolved";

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
}

export interface ScenarioRun {
  id: string;
  scenario_id: string;
  started_by?: string | null;
  started_at: string;
  ended_at?: string | null;
  status: "running" | "completed" | "stopped" | "failed";
}

export interface ScenarioRunRequest {
  intensity?: number;
  /** Attack duration in seconds. */
  duration_seconds?: number;
}

export type SandboxState = "running" | "stopped" | "starting" | "error";

export interface SandboxStatus {
  status: SandboxState;
  /** Free-form backend detail, e.g. container state. */
  detail?: string | null;
}

/** Model score — assumed endpoint (see header comment). All fields optional:
 *  the backend may not expose any of them yet. */
export interface ModelScore {
  model_version?: string;
  detection_rate?: number;
  false_positive_rate?: number;
  latency_ms?: number;
}

/** Messages broadcast on WS /ws/live. */
export type LiveMessage =
  | { type: "verdict"; flow: Flow }
  | { type: "heartbeat"; at: string }
  | { type: string; [key: string]: unknown };

export type LiveConnectionStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "closed"
  | "unavailable";
