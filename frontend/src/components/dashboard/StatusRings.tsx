// Detection and system status — four circular ring indicators, each
// driven by the real /health document and the live-feed state. A ring
// is full only when the thing it measures is actually up; anything
// else is an honest label, never a guessed percentage.
//
//  - Backend: the /health status (offline when the backend is down).
//  - Model: whether the model artefacts are present on the backend.
//  - Monitoring: the live feed — connected, or polling the REST API
//    every 2 seconds when no WebSocket is available.
//  - Sandbox: Docker availability and running state. When Docker is
//    not installed on the backend host the sandbox has never run live,
//    and the ring says exactly that.

"use client";

import type { HealthDoc } from "@/services/api";
import type { LiveConnectionStatus } from "@/types";

interface Ring {
  label: string;
  /** 0..1 — binary states are 0 or 1, never a made-up percentage. */
  value: number;
  state: string;
  color: string;
}

const R = 26;
const CIRCUMFERENCE = 2 * Math.PI * R;

function StatusRing({ ring }: { ring: Ring }) {
  const offset = CIRCUMFERENCE * (1 - ring.value);
  return (
    <div className="status-ring">
      <svg
        width={72}
        height={72}
        viewBox="0 0 72 72"
        role="img"
        aria-label={`${ring.label}: ${ring.state}`}
      >
        <circle
          cx={36}
          cy={36}
          r={R}
          fill="none"
          stroke="#252B45"
          strokeWidth={6}
        />
        <circle
          cx={36}
          cy={36}
          r={R}
          fill="none"
          stroke={ring.color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          transform="rotate(-90 36 36)"
        />
        <text
          x={36}
          y={40}
          textAnchor="middle"
          fill="#F1F3FA"
          fontSize={13}
          fontWeight={700}
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.round(ring.value * 100)}%
        </text>
      </svg>
      <span className="ring-label">{ring.label}</span>
      <span className="ring-state">{ring.state}</span>
    </div>
  );
}

export function StatusRings({
  health,
  offline,
  liveStatus,
}: {
  health: HealthDoc | null;
  offline: boolean;
  liveStatus: LiveConnectionStatus;
}) {
  const rings: Ring[] = [];

  if (offline || health === null) {
    rings.push({
      label: "Backend",
      value: 0,
      state: offline ? "Offline" : "Not reported",
      color: offline ? "#EF4444" : "#525A75",
    });
    rings.push({ label: "Model", value: 0, state: "Not reported", color: "#525A75" });
    rings.push({ label: "Monitoring", value: 0, state: "Not reported", color: "#525A75" });
    rings.push({ label: "Sandbox", value: 0, state: "Not reported", color: "#525A75" });
  } else {
    rings.push(
      health.status === "ok"
        ? { label: "Backend", value: 1, state: "Online", color: "#20C997" }
        : { label: "Backend", value: 0, state: health.status, color: "#F5B942" },
    );
    rings.push(
      health.model?.artefacts_present === true
        ? { label: "Model", value: 1, state: "Available", color: "#20C997" }
        : health.model?.artefacts_present === false
          ? { label: "Model", value: 0, state: "Missing", color: "#EF4444" }
          : { label: "Model", value: 0, state: "Not reported", color: "#525A75" },
    );
    rings.push(
      liveStatus === "connected"
        ? { label: "Monitoring", value: 1, state: "Connected", color: "#20C997" }
        : liveStatus === "polling"
          ? { label: "Monitoring", value: 1, state: "Polling · 2s", color: "#20C997" }
          : liveStatus === "connecting" || liveStatus === "reconnecting"
            ? { label: "Monitoring", value: 0, state: "Connecting…", color: "#F5B942" }
            : { label: "Monitoring", value: 0, state: "Unavailable", color: "#EF4444" },
    );
    rings.push(
      health.sandbox?.running === true
        ? { label: "Sandbox", value: 1, state: "Running", color: "#20C997" }
        : health.sandbox?.docker_available === false
          ? { label: "Sandbox", value: 0, state: "Never run live", color: "#EF4444" }
          : health.sandbox?.docker_available === true
            ? { label: "Sandbox", value: 0, state: "Stopped", color: "#F5B942" }
            : { label: "Sandbox", value: 0, state: "Not reported", color: "#525A75" },
    );
  }

  return (
    <div className="ring-grid">
      {rings.map((ring) => (
        <StatusRing key={ring.label} ring={ring} />
      ))}
    </div>
  );
}
