// System health — real values from the /health document only. Every row
// is labelled with what the backend actually reported; a missing section
// renders as "not reported" rather than a guessed value. While the
// backend is offline the card says so and shows nothing else.

"use client";

import type { HealthDoc } from "@/services/api";
import { EmptyState } from "@/components/ui/EmptyState";

function formatUptime(seconds?: number): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return "—";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function Row({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok?: boolean;
}) {
  return (
    <li className="health-row">
      <span className="health-label">{label}</span>
      <span className="health-value mono">
        {ok !== undefined ? (
          <span
            className={`status-dot ${ok ? "live" : "down"}`}
            aria-hidden="true"
          />
        ) : null}
        {value}
      </span>
    </li>
  );
}

export function SystemHealthCard({
  health,
  offline,
}: {
  health: HealthDoc | null;
  offline: boolean;
}) {
  if (offline || health === null) {
    return (
      <EmptyState
        message={
          offline
            ? "Backend offline — health data is unavailable until the backend answers."
            : "Health data not reported by this backend."
        }
      />
    );
  }
  return (
    <ul className="health-rows">
      <Row label="Backend" value={health.status} ok={health.status === "ok"} />
      <Row
        label="Database"
        value={
          health.db
            ? `${health.db.scheme ?? "—"} · ${health.db.status ?? "—"}`
            : "not reported"
        }
        ok={health.db?.status === "ok"}
      />
      <Row
        label="Model"
        value={
          health.model
            ? `${health.model.backend ?? "—"} · ${health.model.data_source ?? "—"}`
            : "not reported"
        }
        ok={health.model?.artefacts_present}
      />
      <Row
        label="Model artefacts"
        value={
          health.model?.artefacts_present === undefined
            ? "not reported"
            : health.model.artefacts_present
              ? "present"
              : "missing"
        }
        ok={health.model?.artefacts_present}
      />
      <Row
        label="Docker"
        value={
          health.sandbox?.docker_available === undefined
            ? "not reported"
            : health.sandbox.docker_available
              ? "available"
              : "not installed"
        }
        ok={health.sandbox?.docker_available}
      />
      <Row
        label="Sandbox"
        value={
          health.sandbox?.running === undefined
            ? "not reported"
            : health.sandbox.running
              ? "running"
              : "stopped"
        }
        ok={health.sandbox?.running}
      />
      <Row label="Uptime" value={formatUptime(health.uptime_seconds)} />
    </ul>
  );
}
