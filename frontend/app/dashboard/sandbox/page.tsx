// Sandbox — status and control for the Docker-isolated attack range:
// start, stop and reset. It starts stopped; launching a scenario
// starts it, and stopping it halts any running attack.

"use client";

import Link from "next/link";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";

export default function SandboxPage() {
  const {
    sandbox,
    backendOffline,
    sandboxBusy,
    startSandboxNow,
    stopSandboxNow,
    resetSandboxNow,
  } = useDashboard();

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Sandbox</h1>
          <p>
            The Docker-isolated attack range on its own internal network — the
            vulnerable web server every scenario runs against.
          </p>
        </div>
      </div>

      <Reveal>
        <Card
          title="Sandbox"
          subtitle="Docker-isolated attack range on its own internal network"
        >
          <div className="sandbox-status">
            <span
              className={`status-dot ${sandbox?.status === "running" ? "live" : "down"}`}
            />
            <strong>
              {sandbox
                ? `Sandbox: ${sandbox.status}`
                : "Sandbox: unknown — backend not reached"}
            </strong>
            {sandbox?.detail ? (
              <span className="detail">{sandbox.detail}</span>
            ) : null}
          </div>
          <p className="muted">
            The sandbox hosts the vulnerable web server that attacks run
            against. It starts stopped; launching a scenario starts it, and
            stopping it halts any running attack. Reset returns it to a clean
            state.
          </p>
          <div className="panel-row">
            {sandbox?.status === "stopped" ? (
              <Button
                size="small"
                onClick={() => void startSandboxNow()}
                disabled={sandboxBusy}
              >
                {sandboxBusy ? "Starting…" : "Start sandbox"}
              </Button>
            ) : null}
            {sandbox?.status === "running" ? (
              <Button
                variant="danger"
                size="small"
                onClick={() => void stopSandboxNow()}
                disabled={sandboxBusy}
              >
                {sandboxBusy ? "Stopping…" : "Stop sandbox"}
              </Button>
            ) : null}
            {sandbox ? (
              <Button
                variant="secondary"
                size="small"
                onClick={() => void resetSandboxNow()}
                disabled={sandboxBusy}
              >
                {sandboxBusy ? "Resetting…" : "Reset sandbox"}
              </Button>
            ) : null}
            {sandbox === null && !backendOffline ? (
              <span className="muted">
                Status appears once the backend answers.
              </span>
            ) : null}
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            Next step:{" "}
            <Link href="/dashboard/scenarios">launch a scenario</Link> — or
            follow the guided run in{" "}
            <Link href="/dashboard/scenarios#simulation">
              Run the simulation
            </Link>
            .
          </p>
        </Card>
      </Reveal>
    </>
  );
}
