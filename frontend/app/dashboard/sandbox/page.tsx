// Sandbox — status and control for the Docker-isolated attack range:
// start, stop and reset. It starts stopped; launching a scenario
// starts it, and stopping it halts any running attack.

"use client";

import Link from "next/link";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";
import { useAuth } from "@/store/auth";

export default function SandboxPage() {
  const {
    sandbox,
    health,
    backendOffline,
    sandboxBusy,
    startSandboxNow,
    stopSandboxNow,
    resetSandboxNow,
  } = useDashboard();

  // Honest Docker state, from the live /health document: the sandbox has
  // never run live — Docker was not installed on the build machine — so
  // when the backend reports docker_available: false the page says so
  // plainly instead of implying a running range.
  const dockerAvailable = health?.sandbox?.docker_available;
  const dockerError = health?.sandbox?.error;

  // The provider skips the auth-gated sandbox-status call when no token
  // is stored, so a null sandbox with a live backend means "signed out",
  // not "backend not reached" — say so instead of implying an outage.
  const { user } = useAuth();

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
                : user
                  ? "Sandbox: unknown — backend not reached"
                  : "Sandbox: unknown — sign in to see the status"}
            </strong>
            {sandbox?.detail ? (
              <span className="detail">{sandbox.detail}</span>
            ) : null}
          </div>
          {dockerAvailable === false ? (
            <div className="banner banner-muted" role="note">
              Docker sandbox never run live — defined in Docker Compose only.
              The backend reports no Docker daemon available
              {dockerError ? ` (${dockerError})` : ""}, so start / stop /
              reset cannot run a real range until Docker is installed on the
              host machine.
            </div>
          ) : null}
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
                {user
                  ? "Status appears once the backend answers."
                  : "Sign in to see the sandbox status."}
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
