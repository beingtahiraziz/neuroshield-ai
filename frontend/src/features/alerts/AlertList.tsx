// Alert triage — acknowledge (triaged) or resolve an alert.
//
// The list only changes AFTER the PATCH succeeds: the button stays busy
// while the request is in flight, and a failed request leaves the alert
// untouched and shows the backend's error honestly. No optimistic update
// before API success.
//
// Status filter, sorting (severity / time) and pagination (10 per page)
// are client-side over the alerts already loaded by the dashboard.

"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { ApiError, triageAlert } from "@/services/api";
import type { Alert, AlertStatus } from "@/types";
import { SEVERITY_RANK, paginate } from "@/lib/threatIntel";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

type SortKey = "severity" | "time";
type StatusFilter = AlertStatus | "all";

const PAGE_SIZE = 10;

const STATUS_LABELS: Record<AlertStatus, string> = {
  new: "New",
  triaged: "Triaged",
  resolved: "Resolved",
  false_positive: "False positive",
};

interface AlertListProps {
  alerts: Alert[];
  loading: boolean;
  /** Called with the updated alert only after the API confirms the change. */
  onAlertUpdated: (alert: Alert) => void;
}

export function AlertList({ alerts, loading, onAlertUpdated }: AlertListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("time");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const list =
      statusFilter === "all"
        ? alerts
        : alerts.filter((a) => a.status === statusFilter);
    const timeOf = (a: Alert) => {
      const t = a.created_at ? new Date(a.created_at).getTime() : NaN;
      return Number.isFinite(t) ? t : -Infinity;
    };
    return [...list].sort((a, b) => {
      if (sortKey === "severity") {
        return (SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]) * sortDir;
      }
      return (timeOf(a) - timeOf(b)) * sortDir;
    });
  }, [alerts, statusFilter, sortKey, sortDir]);

  const { pageItems, pageCount, page: safePage } = useMemo(
    () => paginate(filtered, page, PAGE_SIZE),
    [filtered, page],
  );

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(-1);
    }
    setPage(1);
  };

  const sortIcon = (key: SortKey) =>
    sortKey !== key ? (
      <ArrowUpDown size={13} aria-hidden="true" />
    ) : sortDir === 1 ? (
      <ArrowUp size={13} aria-hidden="true" />
    ) : (
      <ArrowDown size={13} aria-hidden="true" />
    );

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

      <div className="filters">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as StatusFilter);
            setPage(1);
          }}
        >
          <option value="all">All statuses</option>
          {(Object.keys(STATUS_LABELS) as AlertStatus[]).map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <Button
          variant="secondary"
          size="small"
          onClick={() => toggleSort("severity")}
          aria-label="Sort by severity"
        >
          Severity {sortIcon("severity")}
        </Button>
        <Button
          variant="secondary"
          size="small"
          onClick={() => toggleSort("time")}
          aria-label="Sort by time"
        >
          Time {sortIcon("time")}
        </Button>
        <span className="muted">
          Showing {filtered.length} of {alerts.length} alerts
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState message="No alerts match this status filter." />
      ) : (
        <>
          {pageItems.map((alert) => (
            <div className="alert-row" key={alert.id}>
              <span className={`badge badge-severity-${alert.severity}`}>
                {alert.severity}
              </span>
              <div className="grow">
                <div
                  className="mono"
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.85rem",
                  }}
                >
                  Alert {alert.id} · flow {alert.flow_id}
                </div>
                <div className="muted">
                  Status: {alert.status}
                  {alert.created_at
                    ? ` · ${formatDateTime(alert.created_at)}`
                    : ""}
                  {alert.triaged_by ? ` · by ${alert.triaged_by}` : ""}
                </div>
                {alert.notes ? (
                  <div className="muted">{alert.notes}</div>
                ) : null}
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
              {alert.status !== "resolved" &&
              alert.status !== "false_positive" ? (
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
          <div className="panel-row" style={{ marginTop: "0.75rem" }}>
            <Button
              variant="secondary"
              size="small"
              onClick={() => setPage(safePage - 1)}
              disabled={safePage <= 1}
            >
              ← Previous
            </Button>
            <span className="muted">
              Page {safePage} of {pageCount} · {filtered.length} matching
              alerts
            </span>
            <Button
              variant="secondary"
              size="small"
              onClick={() => setPage(safePage + 1)}
              disabled={safePage >= pageCount}
            >
              Next →
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
