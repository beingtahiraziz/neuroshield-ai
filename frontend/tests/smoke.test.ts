// Smoke test: health check + base-URL handling of the API client.
// The fetch global is stubbed — no backend is needed.

import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealth, resolveApiBaseUrl } from "@/services/api";

function mockFetchJson(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response);
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_API_URL;
});

describe("resolveApiBaseUrl", () => {
  it("defaults to http://localhost:8000 when the env var is unset", () => {
    expect(resolveApiBaseUrl(undefined)).toBe("http://localhost:8000");
  });

  it("defaults when the env var is blank", () => {
    expect(resolveApiBaseUrl("   ")).toBe("http://localhost:8000");
  });

  it("trims a trailing slash from a configured URL", () => {
    expect(resolveApiBaseUrl("http://api.internal:8000/")).toBe(
      "http://api.internal:8000",
    );
  });

  it("keeps a configured URL as-is otherwise", () => {
    expect(resolveApiBaseUrl("https://api.example.com")).toBe(
      "https://api.example.com",
    );
  });
});

describe("getHealth", () => {
  it("returns the backend health payload", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetchJson(200, { status: "ok", service: "neuroshield-ai" }),
    );
    await expect(getHealth()).resolves.toEqual({
      status: "ok",
      service: "neuroshield-ai",
    });
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/health",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("uses NEXT_PUBLIC_API_URL when set", async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://backend:9000";
    vi.stubGlobal("fetch", mockFetchJson(200, { status: "ok" }));
    await getHealth();
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    expect(fetchMock).toHaveBeenCalledWith(
      "http://backend:9000/health",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
