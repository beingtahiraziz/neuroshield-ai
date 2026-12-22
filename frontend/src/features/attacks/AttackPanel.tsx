// Attack control panel — launch a training scenario against the sandbox.
//
// Flow: pick a scenario (attack type) → set intensity + duration →
// confirm (two-step button, no accidental launches) → POST
// /api/v1/scenarios/{id}/run. Stop halts the sandbox via
// POST /api/v1/sandbox/stop, which also halts a running attack.
//
// Requires sign-in: without a user the panel explains that and links to
// /login instead of pretending to launch anything. Backend errors (501,
// 403, unreachable) are shown verbatim — the panel never claims an attack
// started when the API did not confirm it.

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import {
  ApiError,
  getSandboxStatus,
  runScenario,
  stopSandbox,
} from "@/services/api";
import type { SandboxStatus, Scenario, ScenarioRun } from "@/types";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/store/auth";

interface AttackPanelProps {
  scenarios: Scenario[];
  loading: boolean;
  sandbox: SandboxStatus | null;
  onSandboxChange: (status: SandboxStatus) => void;
  onRunStarted: (run: ScenarioRun) => void;
}

const INTENSITY_LABELS = ["Low", "Medium", "High"] as const;

export function AttackPanel({
  scenarios,
  loading,
  sandbox,
  onSandboxChange,
  onRunStarted,
}: AttackPanelProps) {
  const { user } = useAuth();
  const [scenarioId, setScenarioId] = useState("");
  const [intensity, setIntensity] = useState(1);
  const [duration, setDuration] = useState(60);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<ScenarioRun | null>(null);

  const selected = useMemo(
    () => scenarios.find((s) => s.id === scenarioId) ?? null,
    [scenarios, scenarioId],
  );

  const startAttack = async () => {
    if (!selected) return;
    setError(null);
    setBusy(true);
    try {
      const run = await runScenario(selected.id, {
        intensity,
        duration_seconds: duration,
        // Sent only from the explicit second-click confirm: this string is
        // the operator confirmation the backend safety gate requires.
        confirmation: "I OWN THIS SANDBOX",
      });
      setLastRun(run);
      setConfirming(false);
      onRunStarted(run);
      // Refresh sandbox state so the panel reflects the running attack.
      try {
        onSandboxChange(await getSandboxStatus());
      } catch {
        // Non-fatal: the run itself was confirmed by the API.
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to start the attack.",
      );
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  const stopAttack = async () => {
    setError(null);
    setBusy(true);
    try {
      const status = await stopSandbox();
      onSandboxChange(status);
      setLastRun(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to stop the sandbox.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="scenario-access">
        <div className="scenario-access-icon"><LockKeyhole size={22} aria-hidden="true" /></div>
        <div>
          <h3>Operator sign-in required</h3>
          <p>Sign in to load available scenarios and control the isolated sandbox. The API checks your role and sandbox ownership before a run starts.</p>
        </div>
        <Link href="/login" className="btn btn-secondary">Sign in <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    );
  }

  if (loading) {
    return <p className="muted">Loading scenarios…</p>;
  }

  if (scenarios.length === 0) {
    return (
      <EmptyState message="No scenarios defined yet — an instructor creates scenarios in the backend before attacks can be launched." />
    );
  }

  return (
    <div>
      <p className="muted">
        Sandbox: <strong>{sandbox?.status ?? "unknown"}</strong>
        {sandbox?.detail ? ` — ${sandbox.detail}` : ""}
      </p>
      {lastRun ? (
        <p>
          Running: <span className="mono">{lastRun.id}</span> — {lastRun.status}
          {lastRun.started_at
            ? ` (started ${new Date(lastRun.started_at).toLocaleTimeString()})`
            : ""}
        </p>
      ) : null}
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <div className="form">
        <label>
          Attack scenario
          <select
            value={scenarioId}
            onChange={(e) => setScenarioId(e.target.value)}
          >
            <option value="">Select a scenario…</option>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {s.attack_type}
                {s.available === false ? " (unavailable — blocked)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Intensity: {INTENSITY_LABELS[intensity - 1] ?? intensity} ({intensity}
          /3)
          <input
            type="range"
            min={1}
            max={3}
            step={1}
            value={intensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
          />
        </label>
        <label>
          Duration (seconds)
          <input
            type="number"
            min={10}
            max={3600}
            step={10}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
          />
        </label>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {!confirming ? (
            <Button
              disabled={!selected || busy}
              onClick={() => setConfirming(true)}
            >
              Start attack
            </Button>
          ) : (
            <>
              <Button disabled={busy} onClick={() => void startAttack()}>
                {busy
                  ? "Starting…"
                  : `Confirm: launch ${selected?.attack_type ?? ""} for ${duration}s at intensity ${intensity}`}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </>
          )}
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => void stopAttack()}
          >
            {busy ? "Stopping…" : "Stop sandbox"}
          </Button>
        </div>
        <p className="muted">
          Attacks run only inside the isolated sandbox. The backend safety gate
          applies before any scenario starts.
        </p>
      </div>
    </div>
  );
}
