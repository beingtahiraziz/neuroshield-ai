// Simulation walkthrough steps: status is computed from real dashboard
// state, so the walkthrough never pretends a step ran when it did not.

import { describe, expect, it } from "vitest";
import {
  availableScenarios,
  getSimulationSteps,
  unavailableScenarios,
  type SimulationInput,
} from "@/lib/simulation";
import type { Alert, Flow, Scenario } from "@/types";

function flow(overrides: Partial<Flow>): Flow {
  return {
    id: "f1",
    captured_at: "2026-12-13T10:00:00Z",
    dst_port: 80,
    predicted_class: "PortScan",
    verdict: "attack",
    confidence: 0.9,
    ...overrides,
  };
}

function scenario(overrides: Partial<Scenario>): Scenario {
  return {
    id: "s1",
    name: "Port scan",
    attack_type: "PortScan",
    intensity: 1,
    available: true,
    ...overrides,
  };
}

function alert(overrides: Partial<Alert>): Alert {
  return {
    id: "a1",
    flow_id: "f1",
    severity: "high",
    status: "new",
    ...overrides,
  };
}

const base: SimulationInput = {
  backendOffline: false,
  sandbox: { status: "stopped" },
  scenarios: [scenario({})],
  flows: [],
  alerts: [],
};

describe("getSimulationSteps", () => {
  it("returns five numbered steps in pipeline order", () => {
    const steps = getSimulationSteps(base);
    expect(steps).toHaveLength(5);
    expect(steps.map((s) => s.id)).toEqual([1, 2, 3, 4, 5]);
    expect(steps.map((s) => s.title)).toEqual([
      "Start the sandbox",
      "Pick an attack scenario and launch it",
      "Traffic is captured and turned into flow features",
      "The neural network scores each flow — watch it live",
      "Triage the alert",
    ]);
  });

  it("blocks every step while the backend is offline", () => {
    const steps = getSimulationSteps({
      ...base,
      backendOffline: true,
      sandbox: { status: "running" },
      flows: [flow({})],
      alerts: [alert({ status: "resolved" })],
    });
    expect(steps.every((s) => s.status === "blocked")).toBe(true);
    expect(steps[0].statusLabel).toMatch(/backend offline/i);
  });

  it("marks the sandbox step done once it is running", () => {
    const steps = getSimulationSteps({
      ...base,
      sandbox: { status: "running" },
    });
    expect(steps[0].status).toBe("done");
    expect(steps[1].status).toBe("ready");
  });

  it("marks the launch and capture steps done once attack flows exist", () => {
    const steps = getSimulationSteps({
      ...base,
      sandbox: { status: "running" },
      flows: [flow({})],
      alerts: [alert({})],
    });
    expect(steps[1].status).toBe("done");
    expect(steps[2].status).toBe("done");
    expect(steps[3].status).toBe("done");
    expect(steps[4].status).toBe("ready");
  });

  it("marks triage done only after an alert is acknowledged or resolved", () => {
    const open = getSimulationSteps({ ...base, alerts: [alert({})] });
    expect(open[4].status).toBe("ready");
    const done = getSimulationSteps({
      ...base,
      alerts: [alert({ status: "triaged" })],
    });
    expect(done[4].status).toBe("done");
  });

  it("waits on step 2 when no scenarios are loaded yet", () => {
    const steps = getSimulationSteps({ ...base, scenarios: [] });
    expect(steps[1].status).toBe("waiting");
  });

  it("waits on steps 3–5 when nothing has been captured or flagged yet", () => {
    const steps = getSimulationSteps(base);
    expect(steps[2].status).toBe("waiting");
    expect(steps[3].status).toBe("waiting");
    expect(steps[4].status).toBe("waiting");
  });

  it("names the unavailable generators in the launch step", () => {
    const steps = getSimulationSteps(base);
    expect(steps[1].action).toMatch(
      /SYN flood, brute force and packet injection/,
    );
    expect(steps[1].action).toMatch(/labelled unavailable/);
  });
});

describe("scenario availability helpers", () => {
  it("splits available from unavailable scenarios", () => {
    const list = [
      scenario({ id: "s1", name: "Port scan", available: true }),
      scenario({
        id: "s2",
        name: "SYN flood",
        attack_type: "SYNFlood",
        available: false,
      }),
    ];
    expect(availableScenarios(list).map((s) => s.id)).toEqual(["s1"]);
    expect(unavailableScenarios(list).map((s) => s.id)).toEqual(["s2"]);
  });

  it("treats a scenario with no availability flag as available", () => {
    const { available, ...rest } = scenario({});
    void available;
    expect(availableScenarios([rest as Scenario]).length).toBe(1);
  });
});
