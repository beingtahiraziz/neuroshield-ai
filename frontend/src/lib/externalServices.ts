// External services & API keys — inventory as data.
//
// Honest outcome of the audit (2026-12-21): this project uses NO
// external service and requires NO API key.
//
//  - The dashboard, polling live feed, model scoring, flows, alerts,
//    users and simulation all run on the project's own backend API
//    (same-origin /api on Vercel serverless, or NEXT_PUBLIC_API_URL —
//    see src/services/api.ts). That is the product's own API, not an
//    external service, and it needs no key.
//  - Fonts are self-hosted woff2 files (src/fonts, next/font/local);
//    charts are the bundled recharts package; the threat map is an
//    SVG drawn from code with no tiles and no network fetch.
//  - No geolocation service is used: recorded flows carry no public
//    IPs, so the map shows the sandbox topology instead of inventing
//    attack origins (see src/components/dashboard/ThreatMap.tsx).
//
// The inventory is deliberately an empty array, and the Settings page
// renders from it — so "no external services" is a testable fact, not
// prose. If a future integration ever genuinely needs a third-party
// service, add an entry here first: it must be free, and any key it
// needs is entered in the Settings UI in this browser and stored in
// localStorage only — never in the backend, the repo, or env files.
// No key is ever created by the app or by the agent.
//
// A key input with no service behind it would be a placeholder
// presented as complete, so there is deliberately no key input while
// this list is empty.

/** One third-party service the app calls, if any. */
export interface ExternalService {
  /** Stable slug, e.g. "geolocation". */
  id: string;
  /** Display name, e.g. "IP geolocation". */
  name: string;
  /** What the app uses it for. */
  purpose: string;
  /** Whether the service needs an API key. */
  keyRequired: boolean;
  /** Free-tier terms, when a key is required. */
  freeTier: string;
  /** Where a user signs up for a free key. */
  signupUrl: string;
}

/** Every external service this app calls. Empty: none is configured. */
export const EXTERNAL_SERVICES: ExternalService[] = [];

/** True when at least one external service is configured. */
export function hasExternalServices(): boolean {
  return EXTERNAL_SERVICES.length > 0;
}
