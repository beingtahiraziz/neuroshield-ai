// Flow table — search/filter over the flows already loaded in the browser,
// plus client-side CSV export of those loaded flows only.
//
// Filtering is client-side by design: the backend list endpoint is a
// skeleton and its server-side filter behaviour is unverified, so the UI
// filters what it actually holds and says so in the export label.
// Sorting (time / class / confidence) and pagination (10 rows per page)
// are client-side over the same filtered set.

"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { Flow, TrafficClass, Verdict } from "@/types";
import { CLASSES } from "@/constants";
import { filterFlows, type FlowSearch } from "@/lib/stats";
import { paginate } from "@/lib/threatIntel";
import { buildFlowCsv, downloadCsv } from "@/lib/csv";
import { formatConfidence, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

type SortKey = "time" | "class" | "confidence";

function sortFlows(flows: Flow[], key: SortKey, dir: 1 | -1): Flow[] {
  const timeOf = (f: Flow) => {
    const t = new Date(f.captured_at).getTime();
    return Number.isFinite(t) ? t : -Infinity;
  };
  return [...flows].sort((a, b) => {
    if (key === "time") return (timeOf(a) - timeOf(b)) * dir;
    if (key === "class")
      return a.predicted_class.localeCompare(b.predicted_class) * dir;
    return (a.confidence - b.confidence) * dir;
  });
}

const PAGE_SIZE = 10;

interface FlowTableProps {
  flows: Flow[];
  loading: boolean;
  /** Open the event detail panel for a row (same pattern as the
   *  overview network-intel table). Optional: without it rows are
   *  not clickable. */
  onSelect?: (flow: Flow) => void;
}

export function FlowTable({ flows, loading, onSelect }: FlowTableProps) {
  const [search, setSearch] = useState<FlowSearch>({});
  const [sortKey, setSortKey] = useState<SortKey>("time");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => filterFlows(flows, search), [flows, search]);
  const sorted = useMemo(
    () => sortFlows(filtered, sortKey, sortDir),
    [filtered, sortKey, sortDir],
  );
  const { pageItems, pageCount, page: safePage } = useMemo(
    () => paginate(sorted, page, PAGE_SIZE),
    [sorted, page],
  );

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(key === "time" ? -1 : 1);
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
          placeholder="Search id, class, port, IP…"
          aria-label="Search flows by id, class, port or IP"
          value={search.text ?? ""}
          onChange={(e) => {
            setSearch((s) => ({ ...s, text: e.target.value }));
            setPage(1);
          }}
        />
        <select
          aria-label="Filter by class"
          value={search.predicted_class ?? "all"}
          onChange={(e) => {
            setSearch((s) => ({
              ...s,
              predicted_class: e.target.value as TrafficClass | "all",
            }));
            setPage(1);
          }}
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
          onChange={(e) => {
            setSearch((s) => ({
              ...s,
              verdict: e.target.value as Verdict | "all",
            }));
            setPage(1);
          }}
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
          onChange={(e) => {
            setSearch((s) => ({ ...s, dst_port: e.target.value }));
            setPage(1);
          }}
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
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      onClick={() => toggleSort("time")}
                      aria-label="Sort by capture time"
                    >
                      Captured {sortIcon("time")}
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      onClick={() => toggleSort("class")}
                      aria-label="Sort by class"
                    >
                      Class {sortIcon("class")}
                    </button>
                  </th>
                  <th>Verdict</th>
                  <th>Source IP</th>
                  <th>Port</th>
                  <th>
                    <button
                      type="button"
                      className="btn btn-secondary btn-small"
                      onClick={() => toggleSort("confidence")}
                      aria-label="Sort by confidence"
                    >
                      Confidence {sortIcon("confidence")}
                    </button>
                  </th>
                  <th className="mono">Flow ID</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((flow) => (
                  <tr
                    key={flow.id}
                    className={onSelect ? "row-clickable" : undefined}
                    tabIndex={onSelect ? 0 : undefined}
                    onClick={onSelect ? () => onSelect(flow) : undefined}
                    onKeyDown={
                      onSelect
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelect(flow);
                            }
                          }
                        : undefined
                    }
                  >
                    <td className="mono">{formatDateTime(flow.captured_at)}</td>
                    <td className="mono">{flow.predicted_class}</td>
                    <td>
                      <span
                        className={`badge ${flow.verdict === "attack" ? "badge-attack" : "badge-benign"}`}
                      >
                        {flow.verdict}
                      </span>
                    </td>
                    <td className="mono">{flow.src_ip ?? "—"}</td>
                    <td className="mono">{flow.dst_port}</td>
                    <td className="mono">
                      {formatConfidence(flow.confidence)}
                    </td>
                    <td className="mono">{flow.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
              flows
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
