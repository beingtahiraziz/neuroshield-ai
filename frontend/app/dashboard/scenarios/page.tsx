// Scenarios — the scenario library + attack control, and the guided
// "Run the simulation" walkthrough: the real pipeline as numbered DO
// steps, honest about what runs today and what is blocked.

"use client";

import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { AttackPanel } from "@/features/attacks/AttackPanel";
import { SimulationWalkthrough } from "@/components/dashboard/SimulationWalkthrough";

export default function ScenariosPage() {
  const { scenarios, loading, sandbox, refreshSandbox, onRunStarted } =
    useDashboard();

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Scenarios</h1>
          <p>
            Pick an attack, launch it inside the isolated sandbox, and watch the
            model score the traffic — then follow the walkthrough below for the
            full run, step by step.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Attack control"
            subtitle="Scenarios run only inside the isolated sandbox"
            action={`${scenarios.length} scenarios`}
          >
            <AttackPanel
              scenarios={scenarios}
              loading={loading}
              sandbox={sandbox}
              onSandboxChange={() => void refreshSandbox()}
              onRunStarted={onRunStarted}
            />
          </Card>
        </Reveal>

        <Reveal delay={80}>
          <section id="simulation" aria-label="Run the simulation">
            <Card
              title="Run the simulation"
              subtitle="One training run, end to end — five steps, in order"
              action="Guided"
            >
              <SimulationWalkthrough />
            </Card>
          </section>
        </Reveal>
      </div>
    </>
  );
}
