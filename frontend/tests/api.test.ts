// API client tests: error mapping, login request shape, and the flows
// list accepting both the paginated envelope and a bare array.
// Fetch is stubbed — no backend is needed.

import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, listFlows, login } from "@/services/api";
import type { Flow } from "@/types";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response);
}

afterEach(() => {
  vi.unstubAllGlobals();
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
    expect(apiErr.message).toMatch(/not implemented yet/i);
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
  it("POSTs credentials to /api/v1/auth/login and returns the token", async () => {
    const fetchMock = mockFetch(200, {
      access_token: "tok-123",
      token_type: "bearer",
    });
    vi.stubGlobal("fetch", fetchMock);
    const token = await login({
      email: "admin@example.com",
      password: "secret",
    });
    expect(token).toEqual({ access_token: "tok-123", token_type: "bearer" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "admin@example.com",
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
    await expect(listFlows()).resolves.toEqual({ items: [flow], total: 1 });
  });

  it("accepts a bare array response", async () => {
    vi.stubGlobal("fetch", mockFetch(200, [flow]));
    await expect(listFlows()).resolves.toEqual({ items: [flow], total: 1 });
  });

  it("passes filters as query params", async () => {
    const fetchMock = mockFetch(200, { items: [], total: 0 });
    vi.stubGlobal("fetch", fetchMock);
    await listFlows({ verdict: "attack", limit: 10 });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/flows?verdict=attack&limit=10",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
