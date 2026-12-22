import { describe, expect, it } from "vitest";
import { predict, type Weights } from "@/lib/browserEngine";
import { TRAINING_SCENARIOS } from "@/lib/trainingScenarios";
import weights from "../public/model/neuroshield_dnn_weights.json";
import samples from "../public/data/lab-samples.json";
import { VIRTUAL_TARGETS, VIRTUAL_TARGET_BY_NAME } from "@/lib/virtualTargets";

describe("training scenario library", () => {
  it("maps every named attack variant to a real bundled model class and a matching sample", () => {
    expect(new Set(TRAINING_SCENARIOS.map((item) => item.name)).size).toBe(TRAINING_SCENARIOS.length);
    expect(TRAINING_SCENARIOS.length).toBe(14);
    for (const scenario of TRAINING_SCENARIOS) {
      if (scenario.className === "mixed") continue;
      const rows = samples.scenarios[scenario.className];
      expect(rows).toBeDefined();
      expect(scenario.sampleOffset).toBeGreaterThanOrEqual(0);
      expect(scenario.sampleOffset + 4).toBeLessThan(rows.length);
      for (let index = 0; index < 5; index += 1) {
        expect(predict(weights as Weights, rows[scenario.sampleOffset + index]).classification).toBe(scenario.className);
      }
    }
  });

  it("offers distinct virtual service profiles without a network endpoint", () => {
    expect(VIRTUAL_TARGETS).toHaveLength(8);
    expect(new Set(VIRTUAL_TARGETS.map((item) => item.name)).size).toBe(VIRTUAL_TARGETS.length);
    for (const target of VIRTUAL_TARGETS) {
      expect(VIRTUAL_TARGET_BY_NAME[target.name]).toEqual(target);
      expect(target.role.length).toBeGreaterThan(3);
      expect(target.virtualResponse.length).toBeGreaterThan(3);
    }
  });
});
