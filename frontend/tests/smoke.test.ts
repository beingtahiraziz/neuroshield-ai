// Smoke test: health check + base-URL handling of the API client.
// The fetch global is stubbed — no backend is needed.
// Backend URLs come only from the environment; with no env var set the
// client makes same-origin relative requests ("") — there is no
// hardcoded host anywhere in the frontend.

import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealth, getWsBaseUrl, resolveApiBaseUrl } from "@/services/api";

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
  delete process.env.NEXT_PUBLIC_WS_URL;
});

describe("resolveApiBaseUrl", () => {
  it("returns empty (same-origin relative) when the env var is unset", () => {
    expect(resolveApiBaseUrl(undefined)).toBe("");
  });

  it("returns empty when the env var is blank", () => {
    expect(resolveApiBaseUrl("   ")).toBe("");
  });

  it("trims a trailing slash from a configured URL", () => {
    expect(resolveApiBaseUrl("https://api.example.com/")).toBe(
      "https://api.example.com",
    );
  });

  it("keeps a configured URL as-is otherwise", () => {
    expect(resolveApiBaseUrl("https://api.example.com")).toBe(
      "https://api.example.com",
    );
  });
});

describe("getWsBaseUrl", () => {
  it("prefers NEXT_PUBLIC_WS_URL when set", () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
    process.env.NEXT_PUBLIC_WS_URL = "wss://ws.example.com";
    expect(getWsBaseUrl()).toBe("wss://ws.example.com");
  });

  it("derives wss:// from an https:// API URL", () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
    expect(getWsBaseUrl()).toBe("wss://api.example.com");
  });

  it("derives ws:// from an http:// API URL", () => {
    process.env.NEXT_PUBLIC_API_URL = "http://api.example.com";
    expect(getWsBaseUrl()).toBe("ws://api.example.com");
  });

  it("returns empty (same-origin) when nothing is configured", () => {
    expect(getWsBaseUrl()).toBe("");
  });
});

describe("getHealth", () => {
  it("returns the backend health payload via a relative URL by default", async () => {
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
      "/api/v1/health",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("uses NEXT_PUBLIC_API_URL when set", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.com";
    vi.stubGlobal("fetch", mockFetchJson(200, { status: "ok" }));
    await getHealth();
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/api/v1/health",
      expect.objectContaining({ method: "GET" }),
    );
  });
});
