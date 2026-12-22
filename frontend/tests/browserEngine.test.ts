import { describe, expect, it } from "vitest";
import { predict, validateWeights, type Weights } from "@/lib/browserEngine";
import weights from "../public/model/neuroshield_dnn_weights.json";
import samples from "../public/data/lab-samples.json";

describe("bundled browser MLP", () => {
  it("keeps the exported 78-feature class contract", () => {
    expect(() => validateWeights(weights as Weights)).not.toThrow();
    expect(samples.feature_keys).toHaveLength(78);
    expect(weights.data_source).toBe("synthetic");
  });

  it("matches the Python light engine on a port scan fixture", () => {
    const output = predict(weights as Weights, samples.scenarios.PortScan[0]);
    expect(output.classification).toBe("PortScan");
    expect(output.confidence).toBeCloseTo(0.8608, 4);
    expect(output.probabilities.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
  });

  it("rejects incomplete model input", () => {
    expect(() => predict(weights as Weights, [1, 2, 3])).toThrow(/78/);
  });

  it("classifies every bundled educational scenario with the exported model", () => {
    for (const [label, rows] of Object.entries(samples.scenarios)) {
      expect(rows).toHaveLength(24);
      for (const row of rows) {
        const output = predict(weights as Weights, row);
        expect(output.classification).toBe(label);
        expect(output.confidence).toBeGreaterThan(0);
        expect(output.confidence).toBeLessThanOrEqual(1);
      }
    }
  });
});
