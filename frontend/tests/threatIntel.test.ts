// Threat-intelligence helpers: aggregation, feed and pagination.
// Everything here is computed from supplied flows/alerts only — no
// invented rows, no invented severities.

import { describe, expect, it } from "vitest";
import {
  buildIntelFeed,
  buildThreatRows,
  paginate,
  topSourceIps,
} from "@/lib/threatIntel";
import type { Alert, Flow } from "@/types";

function flow(partial: Partial<Flow> & { id: string }): Flow {
  return {
    captured_at: "2026-12-13T10:00:00Z",
    src_ip: "10.0.0.1",
    dst_ip: "172.30.0.10",
    dst_port: 80,
    predicted_class: "BENIGN",
    confidence: 0.99,
    verdict: "benign",
    ...partial,
  };
}

function alert(partial: Partial<Alert> & { id: string }): Alert {
  return {
    flow_id: "f1",
    severity: "high",
    status: "new",
    created_at: "2026-12-13T10:01:00Z",
    ...partial,
  };
}

describe("buildThreatRows", () => {
  it("returns [] for zero flows and for benign-only flows", () => {
    expect(buildThreatRows([], [])).toEqual([]);
    expect(buildThreatRows([flow({ id: "b1" })], [])).toEqual([]);
  });

  it("groups attack flows by class + source + destination + port", () => {
    const rows = buildThreatRows(
      [
        flow({ id: "a1", verdict: "attack", predicted_class: "PortScan" }),
        flow({ id: "a2", verdict: "attack", predicted_class: "PortScan" }),
        flow({
          id: "a3",
          verdict: "attack",
          predicted_class: "SYNFlood",
          dst_port: 443,
        }),
      ],
      [],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].count).toBe(2);
    expect(rows[0].attackClass).toBe("PortScan");
    expect(rows[1].attackClass).toBe("SYNFlood");
    expect(rows[1].dstPort).toBe(443);
  });

  it("records first/last seen and never invents a severity", () => {
    const rows = buildThreatRows(
      [
        flow({
          id: "a1",
          verdict: "attack",
          predicted_class: "PortScan",
          captured_at: "2026-12-13T10:00:00Z",
        }),
        flow({
          id: "a2",
          verdict: "attack",
          predicted_class: "PortScan",
          captured_at: "2026-12-13T10:05:00Z",
        }),
      ],
      [],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].firstSeen).toBe("2026-12-13T10:00:00.000Z");
    expect(rows[0].lastSeen).toBe("2026-12-13T10:05:00.000Z");
    expect(rows[0].severity).toBeNull();
    expect(rows[0].alertCount).toBe(0);
  });

  it("takes severity only from alerts linked to the row's flows", () => {
    const rows = buildThreatRows(
      [
        flow({ id: "a1", verdict: "attack", predicted_class: "PortScan" }),
        flow({ id: "a2", verdict: "attack", predicted_class: "PortScan" }),
      ],
      [
        alert({ id: "al1", flow_id: "a1", severity: "medium" }),
        alert({ id: "al2", flow_id: "a2", severity: "critical" }),
        alert({ id: "al3", flow_id: "unrelated", severity: "low" }),
      ],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].severity).toBe("critical");
    expect(rows[0].alertCount).toBe(2);
  });
});

describe("buildIntelFeed", () => {
  it("returns [] for no data and never invents entries", () => {
    expect(buildIntelFeed([], [])).toEqual([]);
  });

  it("builds one entry per observed threat plus one per alert", () => {
    const feed = buildIntelFeed(
      [flow({ id: "a1", verdict: "attack", predicted_class: "PortScan" })],
      [alert({ id: "al1", flow_id: "a1" })],
    );
    expect(feed).toHaveLength(2);
    expect(feed[0].kind).toBe("alert");
    expect(feed[0].title).toContain("high alert");
    expect(feed[1].kind).toBe("threat");
    expect(feed[1].title).toContain("PortScan activity from 10.0.0.1");
  });

  it("sorts newest first and caps at the limit", () => {
    const flows = Array.from({ length: 25 }, (_, i) =>
      flow({
        id: `a${i}`,
        verdict: "attack",
        predicted_class: "PortScan",
        src_ip: `10.0.0.${i}`,
        captured_at: `2026-12-13T10:${String(i).padStart(2, "0")}:00Z`,
      }),
    );
    const feed = buildIntelFeed(flows, [], 20);
    expect(feed).toHaveLength(20);
    expect(feed[0].title).toContain("10.0.0.24");
  });
});

describe("topSourceIps", () => {
  it("returns [] for no attack flows and skips flows without a source IP", () => {
    expect(topSourceIps([])).toEqual([]);
    expect(
      topSourceIps([
        flow({ id: "a1", verdict: "attack", src_ip: null }),
        flow({ id: "b1" }),
      ]),
    ).toEqual([]);
  });

  it("ranks source IPs by attack count with the top class", () => {
    const rows = topSourceIps([
      flow({ id: "a1", verdict: "attack", predicted_class: "PortScan" }),
      flow({ id: "a2", verdict: "attack", predicted_class: "PortScan" }),
      flow({
        id: "a3",
        verdict: "attack",
        predicted_class: "SYNFlood",
        src_ip: "10.0.0.2",
      }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].srcIp).toBe("10.0.0.1");
    expect(rows[0].attackCount).toBe(2);
    expect(rows[0].topClass).toBe("PortScan");
    expect(rows[1].srcIp).toBe("10.0.0.2");
  });
});

describe("paginate", () => {
  it("pages a list and clamps out-of-range pages", () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    expect(paginate(items, 1, 10)).toEqual({
      pageItems: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      pageCount: 2,
      page: 1,
    });
    expect(paginate(items, 2, 10)).toEqual({
      pageItems: [11],
      pageCount: 2,
      page: 2,
    });
    expect(paginate(items, 99, 10).page).toBe(2);
    expect(paginate(items, 0, 10).page).toBe(1);
  });

  it("handles an empty list as one empty page", () => {
    expect(paginate([], 1, 10)).toEqual({
      pageItems: [],
      pageCount: 1,
      page: 1,
    });
  });
});
