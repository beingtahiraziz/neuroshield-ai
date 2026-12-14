// Tests for backend reachability classification (see lib/backendStatus).
// The dashboard must show ONE "backend offline" banner — never four
// misleading "Not found" banners — when the backend is unreachable or
// simply not hosted (no API URL configured, so requests hit the Vercel
// frontend itself and 404).

import { describe, expect, it } from "vitest";
import { ApiError } from "@/services/api";
import {
  backendTargetDescription,
  isBackendOfflineError,
} from "@/lib/backendStatus";

describe("isBackendOfflineError", () => {
  it("treats a network error (status 0) as offline", () => {
    expect(
      isBackendOfflineError(new ApiError(0, "Backend unavailable"), ""),
    ).toBe(true);
    expect(
      isBackendOfflineError(
        new ApiError(0, "Backend unavailable"),
        "https://api.example.com",
      ),
    ).toBe(true);
  });

  it("treats a 404 with no API URL configured as offline (no backend hosted)", () => {
    expect(isBackendOfflineError(new ApiError(404, "Not found"), "")).toBe(
      true,
    );
  });

  it("does NOT treat a 404 against a configured API URL as offline", () => {
    expect(
      isBackendOfflineError(
        new ApiError(404, "Not found"),
        "https://api.example.com",
      ),
    ).toBe(false);
  });

  it("does NOT treat other HTTP errors as offline", () => {
    expect(isBackendOfflineError(new ApiError(500, "Server error"), "")).toBe(
      false,
    );
    expect(isBackendOfflineError(new ApiError(401, "Unauthorized"), "")).toBe(
      false,
    );
    expect(isBackendOfflineError(new Error("boom"), "")).toBe(false);
  });
});

describe("backendTargetDescription", () => {
  it("names the configured API URL", () => {
    expect(backendTargetDescription("https://api.example.com")).toBe(
      "the API at https://api.example.com",
    );
  });

  it("explains the unconfigured case honestly (same-origin /api)", () => {
    expect(backendTargetDescription("")).toContain("same-origin /api");
  });
});
