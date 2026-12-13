// Alert triage — acknowledge (triaged) or resolve an alert.
//
// The list only changes AFTER the PATCH succeeds: the button stays busy
// while the request is in flight, and a failed request leaves the alert
// untouched and shows the backend's error honestly. No optimistic update
// before API success.

"use client";

import { useState } from "react";
import { ApiError, triageAlert } from "@/services/api";
import type { Alert, AlertStatus } from "@/types";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

interface AlertListProps {
  alerts: Alert[];
  loading: boolean;
  /** Called with the updated alert only after the API confirms the change. */
  onAlertUpdated: (alert: Alert) => void;
}

export function AlertList({ alerts, loading, onAlertUpdated }: AlertListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const triage = async (alert: Alert, status: AlertStatus) => {
    setError(null);
    setBusyId(alert.id);
    try {
      const updated = await triageAlert(alert.id, { status });
      onAlertUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Triage failed — please try again.",
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <p className="muted">Loading alerts…</p>;
  }
  if (alerts.length === 0) {
    return <EmptyState message="No alerts — nothing has been flagged yet." />;
  }

  return (
    <div>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {alerts.map((alert) => (
        <div className="alert-row" key={alert.id}>
          <span className={`badge badge-severity-${alert.severity}`}>
            {alert.severity}
          </span>
          <div className="grow">
            <div
              className="mono"
              style={{ fontFamily: "var(--font-mono)", fontSize: "0.85rem" }}
            >
              Alert {alert.id} · flow {alert.flow_id}
            </div>
            <div className="muted">Status: {alert.status}</div>
          </div>
          {alert.status !== "triaged" &&
          alert.status !== "resolved" &&
          alert.status !== "false_positive" ? (
            <Button
              variant="secondary"
              size="small"
              disabled={busyId === alert.id}
              onClick={() => void triage(alert, "triaged")}
            >
              {busyId === alert.id ? "Saving…" : "Acknowledge"}
            </Button>
          ) : null}
          {alert.status !== "resolved" && alert.status !== "false_positive" ? (
            <Button
              size="small"
              disabled={busyId === alert.id}
              onClick={() => void triage(alert, "resolved")}
            >
              {busyId === alert.id ? "Saving…" : "Resolve"}
            </Button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
