// Polling-fallback merge tests (see lib/livePoll): the feed polls
// GET /api/v1/flows (and /api/v1/alerts) every 2 seconds once the
// WebSocket is unavailable. Merging must de-duplicate, keep newest
// first, cap the feed, and never invent rows from an empty poll.

import { describe, expect, it } from "vitest";
import {
  MAX_VERDICTS,
  POLL_INTERVAL_MS,
  mergeAlerts,
  mergeVerdicts,
} from "@/lib/livePoll";
import type { Alert, Flow } from "@/types";

function flow(id: string, capturedAt: string): Flow {
  return {
    id,
    captured_at: capturedAt,
    src_ip: null,
    dst_ip: null,
    dst_port: 80,
    predicted_class: "BENIGN",
    confidence: 0.9,
    verdict: "benign",
    model_version_id: null,
  };
}

function alert(id: string, status: Alert["status"]): Alert {
  return {
    id,
    flow_id: "1",
    severity: "high",
    status,
    triaged_by: null,
    notes: null,
    created_at: "2026-12-14T10:00:00Z",
  };
}

describe("POLL_INTERVAL_MS", () => {
  it("polls every 2 seconds", () => {
    expect(POLL_INTERVAL_MS).toBe(2000);
  });
});

describe("mergeVerdicts", () => {
  it("adds new flows newest first and skips ids already shown", () => {
    const prev = [flow("2", "2026-12-14T10:02:00Z")];
    const merged = mergeVerdicts(prev, [
      flow("2", "2026-12-14T10:02:00Z"),
      flow("3", "2026-12-14T10:03:00Z"),
      flow("1", "2026-12-14T10:01:00Z"),
    ]);
    expect(merged.map((f) => f.id)).toEqual(["3", "2", "1"]);
  });

  it("returns the previous array unchanged for an empty poll", () => {
    const prev = [flow("2", "2026-12-14T10:02:00Z")];
    expect(mergeVerdicts(prev, [])).toBe(prev);
  });

  it("caps the feed at MAX_VERDICTS", () => {
    const prev = Array.from({ length: MAX_VERDICTS }, (_, i) =>
      flow(String(i), "2026-12-14T10:00:00Z"),
    );
    const merged = mergeVerdicts(prev, [flow("new", "2026-12-14T11:00:00Z")]);
    expect(merged).toHaveLength(MAX_VERDICTS);
    expect(merged[0].id).toBe("new");
  });
});

describe("mergeAlerts", () => {
  it("adds new alerts and replaces rows whose status changed", () => {
    const prev = [alert("1", "new"), alert("2", "new")];
    const merged = mergeAlerts(prev, [
      alert("1", "triaged"),
      alert("3", "new"),
    ]);
    expect(merged.map((a) => a.id)).toEqual(["1", "2", "3"]);
    expect(merged.find((a) => a.id === "1")?.status).toBe("triaged");
  });

  it("returns the previous array unchanged when nothing changed", () => {
    const prev = [alert("1", "new")];
    expect(mergeAlerts(prev, [alert("1", "new")])).toBe(prev);
    expect(mergeAlerts(prev, [])).toBe(prev);
  });
});
