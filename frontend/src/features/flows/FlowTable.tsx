// Flow table — search/filter over the flows already loaded in the browser,
// plus client-side CSV export of those loaded flows only.
//
// Filtering is client-side by design: the backend list endpoint is a
// skeleton and its server-side filter behaviour is unverified, so the UI
// filters what it actually holds and says so in the export label.

"use client";

import { useMemo, useState } from "react";
import type { Flow, TrafficClass, Verdict } from "@/types";
import { CLASSES } from "@/constants";
import { filterFlows, type FlowSearch } from "@/lib/stats";
import { buildFlowCsv, downloadCsv } from "@/lib/csv";
import { formatConfidence, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

interface FlowTableProps {
  flows: Flow[];
  loading: boolean;
}

export function FlowTable({ flows, loading }: FlowTableProps) {
  const [search, setSearch] = useState<FlowSearch>({});

  const filtered = useMemo(() => filterFlows(flows, search), [flows, search]);

  const exportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    downloadCsv(`neuroshield-flows-${stamp}.csv`, buildFlowCsv(filtered));
  };

  if (loading) {
    return <p className="muted">Loading flows…</p>;
  }
  if (flows.length === 0) {
    return (
      <EmptyState message="No flows captured yet — start the sandbox and generate traffic to see classified flows here." />
    );
  }

  return (
    <div>
      <div className="filters">
        <input
          type="search"
          placeholder="Search id, class, port…"
          aria-label="Search flows"
          value={search.text ?? ""}
          onChange={(e) => setSearch((s) => ({ ...s, text: e.target.value }))}
        />
        <select
          aria-label="Filter by class"
          value={search.predicted_class ?? "all"}
          onChange={(e) =>
            setSearch((s) => ({
              ...s,
              predicted_class: e.target.value as TrafficClass | "all",
            }))
          }
        >
          <option value="all">All classes</option>
          {CLASSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by verdict"
          value={search.verdict ?? "all"}
          onChange={(e) =>
            setSearch((s) => ({
              ...s,
              verdict: e.target.value as Verdict | "all",
            }))
          }
        >
          <option value="all">All verdicts</option>
          <option value="attack">Attack</option>
          <option value="benign">Benign</option>
        </select>
        <input
          type="text"
          inputMode="numeric"
          placeholder="Port"
          aria-label="Filter by destination port"
          value={search.dst_port ?? ""}
          onChange={(e) =>
            setSearch((s) => ({ ...s, dst_port: e.target.value }))
          }
          style={{ width: "6rem" }}
        />
        <Button
          variant="secondary"
          size="small"
          onClick={exportCsv}
          disabled={filtered.length === 0}
        >
          Export loaded flows (CSV)
        </Button>
        <span className="muted">
          Showing {filtered.length} of {flows.length} loaded flows
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState message="No flows match these filters." />
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Captured</th>
                <th>Class</th>
                <th>Verdict</th>
                <th>Port</th>
                <th>Confidence</th>
                <th className="mono">Flow ID</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((flow) => (
                <tr key={flow.id}>
                  <td className="mono">{formatDateTime(flow.captured_at)}</td>
                  <td className="mono">{flow.predicted_class}</td>
                  <td>
                    <span
                      className={`badge ${flow.verdict === "attack" ? "badge-attack" : "badge-benign"}`}
                    >
                      {flow.verdict}
                    </span>
                  </td>
                  <td className="mono">{flow.dst_port}</td>
                  <td className="mono">{formatConfidence(flow.confidence)}</td>
                  <td className="mono">{flow.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
