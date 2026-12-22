// Scenarios — the scenario library + attack control, and the guided
// "Run the simulation" walkthrough: the real pipeline as numbered DO
// steps, honest about what runs today and what is blocked.

"use client";

import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { AttackPanel } from "@/features/attacks/AttackPanel";
import { SimulationWalkthrough } from "@/components/dashboard/SimulationWalkthrough";
import { useAuth } from "@/store/auth";
import { Activity, LockKeyhole, ScanLine } from "lucide-react";

export default function ScenariosPage() {
  const { scenarios, loading, sandbox, backendOffline, refreshSandbox, onRunStarted } =
    useDashboard();
  const { user } = useAuth();

  return (
    <>
      <div className="scenario-hero">
        <div className="scenario-hero-copy">
          <span className="scenario-eyebrow"><ScanLine size={14} aria-hidden="true" /> TRAINING RANGE / SCENARIOS</span>
          <h1>Scenarios</h1>
          <p>
            Run controlled traffic in the isolated range, then follow each
            classified flow from detection through alert triage.
          </p>
        </div>
        <div className="scenario-hero-status" aria-label="Scenario readiness">
          <div><Activity size={17} aria-hidden="true" /><span>Backend</span><strong>{backendOffline ? "Offline" : loading ? "Checking" : "Online"}</strong></div>
          <div><LockKeyhole size={17} aria-hidden="true" /><span>Sandbox</span><strong>{sandbox?.status ?? (user ? "Unavailable" : "Sign in required")}</strong></div>
          <div><ScanLine size={17} aria-hidden="true" /><span>Scenarios</span><strong>{user ? loading ? "Loading" : `${scenarios.filter((s) => s.available !== false).length} available` : "Sign in to load"}</strong></div>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Attack control"
            subtitle="Scenarios run only inside the isolated sandbox"
            action={user ? `${scenarios.length} loaded` : "Operator access"}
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
