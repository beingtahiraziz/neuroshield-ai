// External services & API keys — inventory as data.
//
// Optional server-side integrations. Never store provider keys in the browser.
//
//  - The dashboard, polling live feed, model scoring, flows, alerts,
//    users and simulation all run on the project's own backend API
//    (same-origin /api on Vercel serverless, or NEXT_PUBLIC_API_URL —
//    see src/services/api.ts). That is the product's own API, not an
//    external service, and it needs no key.
//  - Fonts are self-hosted woff2 files (src/fonts, next/font/local);
//    charts are the bundled recharts package; the threat map is an
//    SVG drawn from code with no tiles and no network fetch.
//  - Recorded flows carry no public IPs, so the map shows sandbox
//    topology. Reputation checks only use an address entered by staff.
//  - The optional AbuseIPDB key stays in the backend environment.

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

/** Every optional external service implemented by the app. */
export const EXTERNAL_SERVICES: ExternalService[] = [{
  id: "abuseipdb",
  name: "AbuseIPDB",
  purpose: "Manual reputation checks for public IP addresses only",
  keyRequired: true,
  freeTier: "Free individual plan; provider quota applies",
  signupUrl: "https://www.abuseipdb.com/register",
}];

/** True when at least one external service is configured. */
export function hasExternalServices(): boolean {
  return EXTERNAL_SERVICES.length > 0;
}
