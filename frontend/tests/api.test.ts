// API client tests: error mapping, login request shape, and the flows
// list accepting both the paginated envelope and a bare array.
// Fetch is stubbed — no backend is needed.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  getSandboxStatus,
  listAlerts,
  listFlows,
  listScenarios,
  login,
  normalizeAlert,
  normalizeFlow,
  normalizeScenario,
  triageAlert,
} from "@/services/api";
import type { Alert, Flow, Scenario } from "@/types";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response);
}

// Tests run against a configured API base URL (from the environment,
// as the app does) — never a hardcoded host in the app code.
const TEST_API_URL = "https://api.neuroshield.test";

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = TEST_API_URL;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_API_URL;
});

describe("ApiError", () => {
  it("flags a 501 as not-implemented with an honest message", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(501, {
        status: "not_implemented",
        phase: "Phase 5",
        module: "flows",
      }),
    );
    const err = await listFlows().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(501);
    expect(apiErr.isNotImplemented).toBe(true);
    expect(apiErr.message).toMatch(/not implemented/i);
  });

  it("flags a network failure as unreachable (status 0)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );
    const err = await listFlows().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(0);
    expect(apiErr.isUnreachable).toBe(true);
    expect(apiErr.message).toMatch(/Backend unavailable/i);
  });

  it("flags a 401 as an auth problem", async () => {
    vi.stubGlobal("fetch", mockFetch(401, { detail: "Not authenticated" }));
    const err = await listFlows().catch((e: unknown) => e);
    expect((err as ApiError).status).toBe(401);
    expect((err as ApiError).message).toMatch(/log in/i);
  });
});

describe("login", () => {
  it("POSTs { identifier, password } to /api/v1/auth/login and returns the token", async () => {
    const fetchMock = mockFetch(200, {
      access_token: "tok-123",
      token_type: "bearer",
    });
    vi.stubGlobal("fetch", fetchMock);
    const token = await login({
      identifier: "admin@example.com",
      password: "secret",
    });
    expect(token).toEqual({ access_token: "tok-123", token_type: "bearer" });
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/auth/login`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          identifier: "admin@example.com",
          password: "secret",
        }),
      }),
    );
  });

  it("sends a username identifier as-is, with no email-format requirement", async () => {
    const fetchMock = mockFetch(200, {
      access_token: "tok-456",
      token_type: "bearer",
    });
    vi.stubGlobal("fetch", fetchMock);
    await login({ identifier: "@Tahir123", password: "secret" });
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/auth/login`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          identifier: "@Tahir123",
          password: "secret",
        }),
      }),
    );
  });
});

describe("listFlows", () => {
  const flow: Flow = {
    id: "f1",
    captured_at: "2026-12-13T10:00:00Z",
    dst_port: 22,
    predicted_class: "BruteForce",
    confidence: 0.91,
    verdict: "attack",
  };

  it("accepts the paginated envelope", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { items: [flow], total: 1 }));
    await expect(listFlows()).resolves.toEqual({
      items: [{ ...flow, src_ip: null, dst_ip: null, model_version_id: null }],
      total: 1,
    });
  });

  it("accepts a bare array response", async () => {
    vi.stubGlobal("fetch", mockFetch(200, [flow]));
    await expect(listFlows()).resolves.toEqual({
      items: [{ ...flow, src_ip: null, dst_ip: null, model_version_id: null }],
      total: 1,
    });
  });

  it("accepts the backend {flows,count} envelope", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { flows: [flow], count: 1 }));
    await expect(listFlows()).resolves.toEqual({
      items: [{ ...flow, src_ip: null, dst_ip: null, model_version_id: null }],
      total: 1,
    });
  });

  it("passes filters as query params", async () => {
    const fetchMock = mockFetch(200, { items: [], total: 0 });
    vi.stubGlobal("fetch", fetchMock);
    await listFlows({ verdict: "attack", limit: 10 });
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/flows?verdict=attack&limit=10`,
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("listAlerts / listScenarios", () => {
  const alert: Alert = {
    id: "a1",
    flow_id: "f1",
    severity: "high",
    status: "new",
  };
  const scenario: Scenario = {
    id: "1",
    name: "PortScan — Nmap SYN probe",
    attack_type: "PortScan",
    intensity: 1,
  };

  it("accepts the backend {alerts,count} envelope", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { alerts: [alert], count: 1 }));
    await expect(listAlerts()).resolves.toEqual([
      { ...alert, triaged_by: null, notes: null, created_at: "" },
    ]);
  });

  it("accepts a bare array of alerts", async () => {
    vi.stubGlobal("fetch", mockFetch(200, [alert]));
    await expect(listAlerts()).resolves.toEqual([
      { ...alert, triaged_by: null, notes: null, created_at: "" },
    ]);
  });

  it("accepts the backend {scenarios,count} envelope", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { scenarios: [scenario], count: 1 }));
    await expect(listScenarios()).resolves.toEqual([
      { ...scenario, created_by: null, created_at: "" },
    ]);
  });

  it("triages via POST /alerts/{id}/triage (the backend's real route)", async () => {
    const fetchMock = mockFetch(200, { ...alert, status: "triaged" });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      triageAlert("a1", { status: "triaged" }),
    ).resolves.toMatchObject({ status: "triaged" });
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/alerts/a1/triage`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ status: "triaged" }),
      }),
    );
  });
});

describe("getSandboxStatus", () => {
  it("resolves the Docker-unavailable 200 error state instead of throwing (BUG-2)", async () => {
    // GET /status answers 200 with status "error" when Docker is
    // missing — an expected state the dashboard polls on every page,
    // so it must resolve (no ApiError, no console error), not 503.
    vi.stubGlobal(
      "fetch",
      mockFetch(200, {
        status: "error",
        detail: "Docker unavailable: Docker is not installed",
        docker_available: false,
        running: false,
      }),
    );
    await expect(getSandboxStatus()).resolves.toEqual({
      status: "error",
      detail: "Docker unavailable: Docker is not installed",
      docker_available: false,
      running: false,
    });
  });

  it("resolves the running state with the UI status field", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(200, {
        status: "running",
        docker_available: true,
        running: true,
        containers: [],
      }),
    );
    const status = await getSandboxStatus();
    expect(status.status).toBe("running");
  });
});

describe("backend wire-format normalization", () => {
  it("maps a backend flow to the dashboard Flow type", () => {
    expect(
      normalizeFlow({
        flow_id: "f-1",
        scored_at: "2026-12-13T10:00:00Z",
        src_ip: "172.30.0.5",
        dst_ip: "172.30.0.10",
        dst_port: 22,
        predicted_class: "BruteForce",
        confidence: 0.91,
        verdict: "ATTACK",
        model_version: "v0.1.0-synthetic",
      }),
    ).toEqual({
      id: "f-1",
      captured_at: "2026-12-13T10:00:00Z",
      src_ip: "172.30.0.5",
      dst_ip: "172.30.0.10",
      dst_port: 22,
      predicted_class: "BruteForce",
      confidence: 0.91,
      verdict: "attack",
      model_version_id: "v0.1.0-synthetic",
    });
  });

  it("normalizes flows inside listFlows so metrics count attacks", async () => {
    const backendFlow = {
      flow_id: "f-9",
      scored_at: "2026-12-13T10:00:00Z",
      dst_port: 80,
      predicted_class: "SYNFlood",
      confidence: 1,
      verdict: "ATTACK",
    };
    vi.stubGlobal("fetch", mockFetch(200, { flows: [backendFlow], count: 1 }));
    await expect(listFlows()).resolves.toEqual({
      items: [
        {
          id: "f-9",
          captured_at: "2026-12-13T10:00:00Z",
          src_ip: null,
          dst_ip: null,
          dst_port: 80,
          predicted_class: "SYNFlood",
          confidence: 1,
          verdict: "attack",
          model_version_id: null,
        },
      ],
      total: 1,
    });
  });

  it("maps a backend alert (alert_id → id) inside listAlerts", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(200, {
        alerts: [
          {
            alert_id: "al-1",
            flow_id: "f-9",
            predicted_class: "SYNFlood",
            confidence: 1,
            severity: "critical",
            status: "new",
            created_at: "2026-12-13T10:00:00Z",
          },
        ],
        count: 1,
      }),
    );
    await expect(listAlerts()).resolves.toEqual([
      {
        id: "al-1",
        flow_id: "f-9",
        severity: "critical",
        status: "new",
        triaged_by: null,
        notes: null,
        created_at: "2026-12-13T10:00:00Z",
      },
    ]);
  });

  it("maps a backend scenario (numeric id → string id)", () => {
    expect(
      normalizeScenario({
        id: 3,
        name: "Benign baseline traffic",
        attack_type: "Benign",
        intensity: 1,
        created_by: null,
        available: true,
      }),
    ).toMatchObject({ id: "3", available: true });
  });

  it("normalizeAlert passes an already-frontend-shaped alert through", () => {
    expect(
      normalizeAlert({
        id: "a1",
        flow_id: "f1",
        severity: "high",
        status: "new",
      }),
    ).toMatchObject({ id: "a1", flow_id: "f1", status: "new" });
  });
});
