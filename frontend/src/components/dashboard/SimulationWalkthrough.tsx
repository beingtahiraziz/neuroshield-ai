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
    <div>
      <p className="muted" style={{ marginTop: 0 }}>
        One training run, end to end — five things you do, in order. No theory:
        every step names the button to press and what appears when it works.
        While the backend is offline every step is blocked and says so; nothing
        here runs without it.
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
              <p>
                <strong>Do:</strong> {step.action}
              </p>
              <p>
                <strong>You will see:</strong> {step.see}
              </p>
              <Link href={step.href} className="sim-link">
                {step.hrefLabel} →
              </Link>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted sim-note">
        What runs today: the port scan scenario and benign traffic. What does
        not: SYN flood, brute force and packet injection — their generators were
        never implemented
        {unavailable.length > 0
          ? ` (${unavailable.map((s) => s.name).join(", ")} report as unavailable)`
          : ""}{" "}
        and they generate no traffic. Everything above needs the backend hosted
        — while it is offline, the steps stay blocked instead of pretending to
        run.
      </p>
    </div>
  );
}
