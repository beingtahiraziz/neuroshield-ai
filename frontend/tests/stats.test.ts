// Pure dashboard helpers: metrics, time buckets, class distribution,
// and flow search/filter. No API, no React — these must never invent
// numbers, so zero flows means zero counts and a null detection rate.

import { describe, expect, it } from "vitest";
import {
  bucketFlowsByTime,
  classDistribution,
  computeDashboardMetrics,
  filterFlows,
  recentActivity,
  severityDistribution,
  topThreats,
} from "@/lib/stats";
import type { Alert, Flow } from "@/types";

function flow(partial: Partial<Flow> & { id: string }): Flow {
  return {
    captured_at: "2026-12-13T10:00:00Z",
    dst_port: 80,
    predicted_class: "BENIGN",
    confidence: 0.99,
    verdict: "benign",
    ...partial,
  };
}

describe("computeDashboardMetrics", () => {
  it("returns zeros and a null detection rate for zero flows", () => {
    expect(computeDashboardMetrics([])).toEqual({
      totalFlows: 0,
      attacks: 0,
      benign: 0,
      detectionRate: null,
    });
  });

  it("counts attacks vs benign and computes the rate from real data", () => {
    const flows = [
      flow({ id: "1", verdict: "attack", predicted_class: "PortScan" }),
      flow({ id: "2", verdict: "attack", predicted_class: "SYNFlood" }),
      flow({ id: "3", verdict: "benign" }),
      flow({ id: "4", verdict: "benign" }),
    ];
    expect(computeDashboardMetrics(flows)).toEqual({
      totalFlows: 4,
      attacks: 2,
      benign: 2,
      detectionRate: 0.5,
    });
  });
});

describe("bucketFlowsByTime", () => {
  it("returns [] for zero flows", () => {
    expect(bucketFlowsByTime([])).toEqual([]);
  });

  it("buckets flows and counts attacks per bucket", () => {
    const flows = [
      flow({ id: "1", captured_at: "2026-12-13T10:00:00Z", verdict: "attack" }),
      flow({ id: "2", captured_at: "2026-12-13T10:01:00Z", verdict: "attack" }),
      flow({ id: "3", captured_at: "2026-12-13T10:59:00Z", verdict: "benign" }),
    ];
    const buckets = bucketFlowsByTime(flows, 2);
    expect(buckets).toHaveLength(2);
    expect(buckets.reduce((n, b) => n + b.total, 0)).toBe(3);
    expect(buckets.reduce((n, b) => n + b.attacks, 0)).toBe(2);
    expect(buckets.reduce((n, b) => n + b.benign, 0)).toBe(1);
  });
});

describe("classDistribution", () => {
  it("returns [] for zero flows and sorts most common first", () => {
    expect(classDistribution([])).toEqual([]);
    const flows = [
      flow({ id: "1", predicted_class: "PortScan" }),
      flow({ id: "2", predicted_class: "PortScan" }),
      flow({ id: "3", predicted_class: "BENIGN" }),
    ];
    expect(classDistribution(flows)).toEqual([
      { predicted_class: "PortScan", count: 2 },
      { predicted_class: "BENIGN", count: 1 },
    ]);
  });
});

describe("filterFlows", () => {
  const flows = [
    flow({
      id: "abc-1",
      predicted_class: "PortScan",
      verdict: "attack",
      dst_port: 22,
    }),
    flow({
      id: "def-2",
      predicted_class: "BENIGN",
      verdict: "benign",
      dst_port: 443,
    }),
    flow({
      id: "ghi-3",
      predicted_class: "SYNFlood",
      verdict: "attack",
      dst_port: 80,
    }),
  ];

  it("filters by class", () => {
    expect(filterFlows(flows, { predicted_class: "PortScan" })).toHaveLength(1);
  });

  it("filters by verdict", () => {
    expect(filterFlows(flows, { verdict: "attack" })).toHaveLength(2);
    expect(filterFlows(flows, { verdict: "benign" })).toHaveLength(1);
  });

  it("filters by exact port", () => {
    expect(filterFlows(flows, { dst_port: "443" })).toHaveLength(1);
    expect(filterFlows(flows, { dst_port: "9999" })).toHaveLength(0);
  });

  it("matches free text against id, class, and port", () => {
    expect(filterFlows(flows, { text: "abc" })).toHaveLength(1);
    expect(filterFlows(flows, { text: "synflood" })).toHaveLength(1);
    expect(filterFlows(flows, { text: "443" })).toHaveLength(1);
    expect(filterFlows(flows, { text: "zzz" })).toHaveLength(0);
  });

  it("combines filters", () => {
    expect(filterFlows(flows, { verdict: "attack", text: "22" })).toHaveLength(
      1,
    );
  });
});

describe("severityDistribution", () => {
  function alert(partial: Partial<Alert> & { id: string }): Alert {
    return {
      flow_id: "f-1",
      severity: "low",
      status: "new",
      ...partial,
    };
  }

  it("returns [] for zero alerts", () => {
    expect(severityDistribution([])).toEqual([]);
  });

  it("counts every severity in critical-first order, zeros included", () => {
    const alerts = [
      alert({ id: "1", severity: "critical" }),
      alert({ id: "2", severity: "critical" }),
      alert({ id: "3", severity: "high" }),
      alert({ id: "4", severity: "low" }),
    ];
    expect(severityDistribution(alerts)).toEqual([
      { severity: "critical", count: 2 },
      { severity: "high", count: 1 },
      { severity: "medium", count: 0 },
      { severity: "low", count: 1 },
    ]);
  });
});

describe("topThreats", () => {
  it("returns [] when there are no attack flows", () => {
    expect(topThreats([])).toEqual([]);
    expect(topThreats([flow({ id: "1", verdict: "benign" })])).toEqual([]);
  });

  it("aggregates attacks by class with share, last seen and top port", () => {
    const flows = [
      flow({
        id: "1",
        verdict: "attack",
        predicted_class: "PortScan",
        dst_port: 22,
        captured_at: "2026-12-13T10:00:00Z",
      }),
      flow({
        id: "2",
        verdict: "attack",
        predicted_class: "PortScan",
        dst_port: 22,
        captured_at: "2026-12-13T10:05:00Z",
      }),
      flow({
        id: "3",
        verdict: "attack",
        predicted_class: "SYNFlood",
        dst_port: 80,
        captured_at: "2026-12-13T10:02:00Z",
      }),
      flow({ id: "4", verdict: "benign" }),
    ];
    const rows = topThreats(flows);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      predicted_class: "PortScan",
      count: 2,
      share: 2 / 3,
      lastSeen: "2026-12-13T10:05:00.000Z",
      topPort: 22,
    });
    expect(rows[1].predicted_class).toBe("SYNFlood");
    expect(rows[1].share).toBeCloseTo(1 / 3);
  });
});

describe("recentActivity", () => {
  it("returns newest first, capped at the limit, bad dates last", () => {
    const flows = [
      flow({ id: "old", captured_at: "2026-12-13T09:00:00Z" }),
      flow({ id: "new", captured_at: "2026-12-13T11:00:00Z" }),
      flow({ id: "mid", captured_at: "2026-12-13T10:00:00Z" }),
      flow({ id: "bad", captured_at: "not-a-date" }),
    ];
    expect(recentActivity(flows, 2).map((f) => f.id)).toEqual(["new", "mid"]);
    expect(recentActivity(flows).map((f) => f.id)).toEqual([
      "new",
      "mid",
      "old",
      "bad",
    ]);
  });
});
