// Backend reachability classification.
//
// The dashboard and the landing page must tell the truth about one thing:
// is the FastAPI backend actually there? Two different failures both mean
// "no backend", and they must never be reported as four separate
// "Not found" resource errors:
//  - network error (ApiError status 0) — the configured API host cannot
//    be reached at all;
//  - HTTP 404 when NO api base URL is configured — the request went
//    same-origin to this deployment, which serves the backend at /api
//    (serverless functions); a 404 there says "no backend function
//    answered", not "this resource is missing".
// A 404 against a *configured* API URL is different: the backend host
// answered, so the resource really may be missing — that stays a
// per-section error, not an offline banner.

import { ApiError } from "@/services/api";

/** True when the error means "there is no backend to talk to". */
export function isBackendOfflineError(
  error: unknown,
  apiBaseUrl: string,
): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.isUnreachable) return true;
  return error.status === 404 && apiBaseUrl.trim().length === 0;
}

/** Honest one-line explanation of where the frontend is trying to reach. */
export function backendTargetDescription(apiBaseUrl: string): string {
  const base = apiBaseUrl.trim();
  if (base.length > 0) return `the API at ${base}`;
  return "the API at same-origin /api (the backend runs as serverless functions under /api on this deployment)";
}
