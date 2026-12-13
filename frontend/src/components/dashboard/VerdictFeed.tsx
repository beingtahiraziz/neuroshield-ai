// Scrolling live verdict feed — newest first, capped by the store at 200.
// Shows an honest empty state when no verdicts have arrived yet.

"use client";

import type { Flow } from "@/types";
import { formatConfidence, shortTime } from "@/lib/format";
import { EmptyState } from "@/components/ui/EmptyState";

export function VerdictFeed({ verdicts }: { verdicts: Flow[] }) {
  if (verdicts.length === 0) {
    return (
      <EmptyState message="No live verdicts yet — the feed starts when traffic is classified." />
    );
  }
  return (
    <div className="feed" aria-live="polite">
      {verdicts.map((flow) => (
        <div
          className={`feed-row feed-row-enter${
            flow.verdict === "attack" ? " feed-row-attack" : ""
          }`}
          key={`${flow.id}-${flow.captured_at}`}
        >
          <span className="time">{shortTime(flow.captured_at)}</span>
          <span
            className={`badge ${flow.verdict === "attack" ? "badge-attack" : "badge-benign"}`}
          >
            {flow.predicted_class}
          </span>
          <span>port {flow.dst_port}</span>
          <span className="conf">
            {formatConfidence(flow.confidence)} confidence
          </span>
        </div>
      ))}
    </div>
  );
}
