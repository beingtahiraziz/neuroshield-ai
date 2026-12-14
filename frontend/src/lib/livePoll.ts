// Polling fallback for the live verdict feed.
//
// /ws/live cannot work on Vercel serverless (no long-lived connections),
// so when the WebSocket fails the feed polls GET /api/v1/flows (and
// /api/v1/alerts) instead. The helpers here are pure functions so they
// can be tested without a browser: they merge freshly polled rows into
// the rows already shown, newest first, de-duplicated by id, capped so
// the feed never grows without bound. No data is ever invented — an
// empty poll result means an empty merge, and a failed poll leaves the
// existing rows untouched.

import type { Alert, Flow } from "@/types";

/** How often the feed polls the REST API while the WebSocket is down. */
export const POLL_INTERVAL_MS = 2000;

/** Maximum verdicts kept in the live feed. */
export const MAX_VERDICTS = 200;

function timeOfFlow(flow: Flow): number {
  const t = new Date(flow.captured_at).getTime();
  return Number.isFinite(t) ? t : 0;
}

function timeOfAlert(alert: Alert): number {
  if (!alert.created_at) return 0;
  const t = new Date(alert.created_at).getTime();
  return Number.isFinite(t) ? t : 0;
}

/** Merge freshly polled flows into the verdicts already shown.
 *  Newest first (by captured_at), de-duplicated by id, capped at
 *  MAX_VERDICTS. Returns the previous array unchanged when the poll
 *  added nothing, so React state updates stay cheap. */
export function mergeVerdicts(prev: Flow[], fresh: Flow[]): Flow[] {
  if (fresh.length === 0) return prev;
  const seen = new Set(prev.map((f) => f.id));
  const added = fresh.filter((f) => f.id && !seen.has(f.id));
  if (added.length === 0) return prev;
  return [...prev, ...added]
    .sort((a, b) => timeOfFlow(b) - timeOfFlow(a))
    .slice(0, MAX_VERDICTS);
}

/** Merge freshly polled alerts into the alerts already shown.
 *  Polled rows replace rows with the same id (so a triage that happened
 *  elsewhere shows up); new rows are added. Returns the previous array
 *  unchanged when nothing changed. */
export function mergeAlerts(prev: Alert[], fresh: Alert[]): Alert[] {
  if (fresh.length === 0) return prev;
  const byId = new Map(prev.map((a) => [a.id, a]));
  let changed = false;
  for (const alert of fresh) {
    const existing = byId.get(alert.id);
    if (
      !existing ||
      existing.status !== alert.status ||
      existing.severity !== alert.severity ||
      existing.notes !== alert.notes
    ) {
      byId.set(alert.id, alert);
      changed = true;
    }
  }
  if (!changed) return prev;
  return Array.from(byId.values()).sort(
    (a, b) => timeOfAlert(b) - timeOfAlert(a),
  );
}
