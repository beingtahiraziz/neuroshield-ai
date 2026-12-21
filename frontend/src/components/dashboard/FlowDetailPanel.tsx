// Event detail panel — the full record for one flow, opened from the
// network-intel table. Loads the real model evidence (GET
// /api/v1/flows/{id} → contributions) when the backend exposes it; a
// flow without evidence shows that plainly instead of a made-up
// explanation. Closes on backdrop click, the close button, or Escape.

"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { getFlow } from "@/services/api";
import type { Flow, FlowDetail } from "@/types";
import { formatConfidence, formatDateTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

export function FlowDetailPanel({
  flow,
  onClose,
}: {
  flow: Flow;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<FlowDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setFailed(false);
    void getFlow(flow.id)
      .then((d) => {
        if (!cancelled) setDetail(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [flow.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const contributions = detail?.contributions
    ? Object.entries(detail.contributions)
        .map(([name, contribution]) => ({ name, contribution }))
        .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
        .slice(0, 5)
    : [];

  return (
    <>
      <button
        type="button"
        className="detail-backdrop"
        aria-label="Close event detail"
        onClick={onClose}
      />
      <aside
        className="detail-panel"
        role="dialog"
        aria-label={`Event detail for flow ${flow.id}`}
      >
        <div className="detail-head">
          <h2>Event detail</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close event detail"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <ul className="detail-rows">
          <li>
            <span className="detail-key">Flow ID</span>
            <span className="detail-value">{flow.id}</span>
          </li>
          <li>
            <span className="detail-key">Captured at</span>
            <span className="detail-value">
              {formatDateTime(flow.captured_at)}
            </span>
          </li>
          <li>
            <span className="detail-key">Source IP</span>
            <span className="detail-value">{flow.src_ip ?? "—"}</span>
          </li>
          <li>
            <span className="detail-key">Destination IP</span>
            <span className="detail-value">{flow.dst_ip ?? "—"}</span>
          </li>
          <li>
            <span className="detail-key">Destination port</span>
            <span className="detail-value">{flow.dst_port}</span>
          </li>
          <li>
            <span className="detail-key">Attack category</span>
            <span className="detail-value">{flow.predicted_class}</span>
          </li>
          <li>
            <span className="detail-key">Confidence</span>
            <span className="detail-value">
              {formatConfidence(flow.confidence)}
            </span>
          </li>
          <li>
            <span className="detail-key">Verdict</span>
            <span className="detail-value">{flow.verdict}</span>
          </li>
          <li>
            <span className="detail-key">Model version</span>
            <span className="detail-value">
              {flow.model_version_id ?? "—"}
            </span>
          </li>
        </ul>

        <h3 style={{ fontSize: "0.95rem" }}>Model evidence</h3>
        {failed ? (
          <EmptyState message="Could not load the full flow detail — the values above are the ones already loaded from the flow list." />
        ) : detail === null ? (
          <span className="skeleton" aria-label="Loading model evidence" />
        ) : contributions.length === 0 ? (
          <EmptyState message="The backend returned no feature evidence for this flow — the verdict stands, but there is no explanation to show." />
        ) : (
          <ul className="insight-list">
            {contributions.map((feature) => (
              <li key={feature.name}>
                <span className="insight-name mono">{feature.name}</span>
                <span className="insight-value mono">
                  {feature.contribution.toFixed(3)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted insight-note">
          Top contributing flow features for this verdict, as returned by
          the model explanation — not a score of the whole system.
        </p>
      </aside>
    </>
  );
}
