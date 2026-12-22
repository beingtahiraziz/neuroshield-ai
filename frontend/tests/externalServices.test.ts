// External services inventory tests (see lib/externalServices).
//
// Optional integrations must be registered here and expose their purpose.
//
// The Settings page renders its "External services & API keys" card
// from this same module, so asserting on EXTERNAL_SERVICES /
// hasExternalServices() is asserting on the card's data source.

import { describe, expect, it } from "vitest";
import {
  EXTERNAL_SERVICES,
  hasExternalServices,
} from "@/lib/externalServices";
import type { ExternalService } from "@/lib/externalServices";
import { resolveApiBaseUrl } from "@/services/api";

describe("external services inventory", () => {
  it("lists the implemented AbuseIPDB lookup", () => {
    expect(EXTERNAL_SERVICES.map((service) => service.id)).toEqual(["abuseipdb"]);
    expect(EXTERNAL_SERVICES[0].keyRequired).toBe(true);
  });

  it("hasExternalServices() reflects the configured inventory", () => {
    expect(hasExternalServices()).toBe(true);
  });

  it("derives hasExternalServices() from the inventory, not a hardcoded flag", () => {
    // The helper must agree with the array it reads from; if an entry
    // is ever added, both sides move together and this still holds.
    expect(hasExternalServices()).toBe(EXTERNAL_SERVICES.length > 0);
  });

  it("every entry (when one is ever added) carries the full key contract", () => {
    for (const service of EXTERNAL_SERVICES) {
      const entry: ExternalService = service;
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.purpose.length).toBeGreaterThan(0);
      expect(typeof entry.keyRequired).toBe("boolean");
      if (entry.keyRequired) {
        // A keyed service must be free and must say where to sign up.
        expect(entry.freeTier.length).toBeGreaterThan(0);
        expect(entry.signupUrl).toMatch(/^https:\/\//);
      }
    }
  });
});

describe("the app's own API base is same-origin / env-only", () => {
  it("resolves to same-origin (empty base) when no env URL is set", () => {
    expect(resolveApiBaseUrl(undefined)).toBe("");
    expect(resolveApiBaseUrl("")).toBe("");
    expect(resolveApiBaseUrl("   ")).toBe("");
  });

  it("passes an explicitly configured env URL through unchanged (minus a trailing slash)", () => {
    expect(resolveApiBaseUrl("https://api.example.com/")).toBe(
      "https://api.example.com",
    );
    expect(resolveApiBaseUrl("https://api.example.com")).toBe(
      "https://api.example.com",
    );
  });

  it("never invents a host of its own — no hardcoded third-party default", () => {
    // The only base the client ever uses is "" (same-origin /api) or
    // the value the deployment sets in NEXT_PUBLIC_API_URL. There is
    // no fallback host baked into the code.
    expect(resolveApiBaseUrl()).toBe("");
  });
});
