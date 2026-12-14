// Live backend status pill for the landing page.
//
// Probes GET /health once on mount and reports the truth, nothing more:
//  - online: the backend answered the health check.
//  - offline: the backend is unreachable, or no API URL is configured so
//    the request hit this frontend itself (no backend hosted).
//  - error: the backend answered with a real HTTP error.
// No numbers, no metrics and no verdicts are invented here — this is a
// connectivity indicator only.

"use client";

import { useEffect, useState } from "react";
import { ApiError, getApiBaseUrl, getHealth } from "@/services/api";
import {
  backendTargetDescription,
  isBackendOfflineError,
} from "@/lib/backendStatus";

type Status =
  | { kind: "checking" }
  | { kind: "online"; service?: string }
  | { kind: "offline"; detail: string }
  | { kind: "error"; detail: string };

export function BackendStatus() {
  const [status, setStatus] = useState<Status>({ kind: "checking" });

  useEffect(() => {
    let cancelled = false;
    void getHealth()
      .then((health) => {
        if (!cancelled) {
          setStatus({ kind: "online", service: health.service });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const apiBase = getApiBaseUrl();
        if (isBackendOfflineError(err, apiBase)) {
          setStatus({
            kind: "offline",
            detail: backendTargetDescription(apiBase),
          });
        } else if (err instanceof ApiError) {
          setStatus({ kind: "error", detail: err.message });
        } else {
          setStatus({ kind: "error", detail: "Unexpected error." });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (status.kind === "checking") {
    return (
      <p className="status-pill" role="status">
        <span className="status-dot" />
        Checking backend status…
      </p>
    );
  }

  if (status.kind === "online") {
    return (
      <p className="status-pill" role="status">
        <span className="status-dot live" />
        Backend online
        {status.service ? (
          <span className="detail">{status.service}</span>
        ) : null}
      </p>
    );
  }

  if (status.kind === "offline") {
    return (
      <div className="status-block" role="status">
        <p className="status-pill is-down">
          <span className="status-dot down" />
          Backend offline
        </p>
        <p className="status-detail">{status.detail} is not reachable.</p>
      </div>
    );
  }

  return (
    <p className="status-pill is-down" role="status">
      <span className="status-dot down" />
      Backend error
      <span className="detail">{status.detail}</span>
    </p>
  );
}
