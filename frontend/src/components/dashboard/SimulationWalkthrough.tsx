// Run the simulation — the guided, step-by-step walkthrough of one
// training run. Each step says exactly what to click and what you will
// see; the status of every step is computed from real dashboard state
// (see lib/simulation), so while the backend is offline the steps show
// the honest offline state instead of pretending to run.

"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import {
  getSimulationSteps,
  unavailableScenarios,
  type SimulationStepStatus,
} from "@/lib/simulation";

const STATUS_CLASS: Record<SimulationStepStatus, string> = {
  done: "sim-status-done",
  ready: "sim-status-ready",
  waiting: "sim-status-waiting",
  blocked: "sim-status-blocked",
};

export function SimulationWalkthrough() {
  const { backendOffline, sandbox, scenarios, flows, alerts } = useDashboard();

  const steps = useMemo(
    () =>
      getSimulationSteps({ backendOffline, sandbox, scenarios, flows, alerts }),
    [backendOffline, sandbox, scenarios, flows, alerts],
  );
  const unavailable = useMemo(
    () => unavailableScenarios(scenarios),
    [scenarios],
  );

  return (
    <div className="scenario-guide">
      <p className="scenario-guide-intro">
        Follow the pipeline from sandbox start to alert resolution. Each step
        updates from live platform state.
      </p>
      <ol className="sim-steps">
        {steps.map((step) => (
          <li key={step.id} className="sim-step">
            <span className="sim-num" aria-hidden="true">
              {step.id}
            </span>
            <div className="sim-body">
              <div className="sim-head">
                <h3>{step.title}</h3>
                <span className={`sim-status ${STATUS_CLASS[step.status]}`}>
                  {step.statusLabel}
                </span>
              </div>
              <p className="sim-instruction">
                <strong>Action</strong> {step.action}
              </p>
              <p className="sim-outcome">
                <strong>Expected result</strong> {step.see}
              </p>
              <Link href={step.href} className="sim-link">
                {step.hrefLabel} →
              </Link>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted sim-note">
        <strong>Scenario availability.</strong> Port scan and benign traffic are
        implemented. SYN flood, brute force and packet injection generators
        remain unavailable
        {unavailable.length > 0
          ? ` (${unavailable.map((s) => s.name).join(", ")} report as unavailable)`
          : ""}{" "}
        and generate no traffic.
        {backendOffline ? " The backend is offline, so all steps are blocked." : ""}
      </p>
    </div>
  );
}
