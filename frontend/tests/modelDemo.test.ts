// "Score a flow" demo helpers: the 78-feature schema order and the
// demo feature-dict builder. The demo never fabricates a score — these
// helpers only build the input row sent to the real scoring endpoint.

import { describe, expect, it } from "vitest";
import { DEMO_FIELDS, SCHEMA_KEYS, buildDemoFeatureDict } from "@/lib/modelDemo";

describe("SCHEMA_KEYS", () => {
  it("has exactly 78 canonical CICFlowMeter keys, in order", () => {
    expect(SCHEMA_KEYS).toHaveLength(78);
    expect(SCHEMA_KEYS[0]).toBe("destination_port");
    expect(SCHEMA_KEYS[1]).toBe("flow_duration");
    expect(SCHEMA_KEYS[77]).toBe("idle_min");
    expect(new Set(SCHEMA_KEYS).size).toBe(78);
  });

  it("covers every demo form field", () => {
    for (const field of DEMO_FIELDS) {
      expect(SCHEMA_KEYS).toContain(field.key);
    }
    expect(DEMO_FIELDS.length).toBeGreaterThan(0);
  });
});

describe("buildDemoFeatureDict", () => {
  it("returns all 78 keys with supplied values winning and the rest 0", () => {
    const row = buildDemoFeatureDict({
      destination_port: 80,
      syn_flag_count: 3,
    });
    expect(Object.keys(row)).toHaveLength(78);
    expect(row.destination_port).toBe(80);
    expect(row.syn_flag_count).toBe(3);
    expect(row.flow_duration).toBe(0);
    expect(row.idle_min).toBe(0);
  });

  it("ignores unknown keys and non-finite values", () => {
    const row = buildDemoFeatureDict({
      destination_port: 443,
      not_a_feature: 9,
      flow_duration: Number.NaN,
    } as Record<string, number>);
    expect(Object.keys(row)).toHaveLength(78);
    expect(row.destination_port).toBe(443);
    expect(row.flow_duration).toBe(0);
    expect("not_a_feature" in row).toBe(false);
  });
});
