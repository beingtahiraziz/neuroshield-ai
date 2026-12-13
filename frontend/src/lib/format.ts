export function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

export function shortTime(iso: string): string {
  return new Date(iso).toLocaleTimeString();
}

/** Full date + time, e.g. "13 Dec 2026, 23:41:02". */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Whole-number formatting with thousands separators (1,234). */
export function formatInt(n: number): string {
  return n.toLocaleString(undefined);
}

/** Confidence 0–1 as a whole percent, e.g. 0.923 -> "92%". */
export function formatConfidence(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return `${Math.round(n * 100)}%`;
}

/** Detection rate from real counts only. Returns null when there is
 *  nothing to measure yet — callers render an empty state, never 0%. */
export function detectionRate(attacks: number, total: number): number | null {
  if (total <= 0) return null;
  return attacks / total;
}
