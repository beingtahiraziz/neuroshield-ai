import { describe, expect, it } from "vitest";
import { evaluateLabeled } from "@/lib/evaluation";
import type { LabFlow } from "@/lib/browserEngine";

const makeFlow = (suppliedLabel: string, classification: LabFlow["classification"]): LabFlow => ({
  id: crypto.randomUUID(), timestamp: "2026-01-01T00:00:00Z", source: "fixture", destination: "fixture", protocol: "fixture", features: Array(78).fill(0), classification, confidence: 0.9, probabilities: [0, 0, 0, 0, 0], sourceKind: "imported", suppliedLabel,
});

describe("local labeled evaluation", () => {
  it("does not evaluate unlabeled records", () => {
    expect(evaluateLabeled([makeFlow("", "BENIGN")])).toBeNull();
  });
  it("calculates real confusion counts and macro metrics", () => {
    const result = evaluateLabeled([makeFlow("BENIGN", "BENIGN"), makeFlow("PortScan", "BENIGN")]);
    expect(result?.sampleCount).toBe(2);
    expect(result?.accuracy).toBe(0.5);
    expect(result?.confusion[1][0]).toBe(1);
    expect(result?.macroRecall).toBe(0.5);
  });
});
