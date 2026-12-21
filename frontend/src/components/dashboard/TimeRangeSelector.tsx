// Time-range selector for the overview header. Every option actually
// filters the flows shown: the provider passes from/to to the flows
// API (see DashboardProvider) and reloads on change. "All time" is the
// default — no filter — so the other dashboard pages keep their
// previous behaviour until a range is picked.

"use client";

import { useDashboard } from "@/components/dashboard/DashboardProvider";
import type { TimeRangeMode } from "@/lib/stats";

const OPTIONS: { mode: TimeRangeMode; label: string }[] = [
  { mode: "all", label: "All time" },
  { mode: "today", label: "Today" },
  { mode: "last24h", label: "Last 24 Hours" },
  { mode: "custom", label: "Custom" },
];

export function TimeRangeSelector() {
  const { timeRange, customFrom, customTo, setTimeRange } = useDashboard();

  return (
    <div className="time-range" role="group" aria-label="Time range">
      {OPTIONS.map((option) => (
        <button
          key={option.mode}
          type="button"
          className={`range-btn${timeRange === option.mode ? " active" : ""}`}
          aria-pressed={timeRange === option.mode}
          onClick={() => setTimeRange(option.mode, customFrom, customTo)}
        >
          {option.label}
        </button>
      ))}
      {timeRange === "custom" ? (
        <>
          <label>
            From
            <input
              type="date"
              value={customFrom}
              aria-label="Custom range start date"
              onChange={(e) =>
                setTimeRange("custom", e.target.value, customTo)
              }
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={customTo}
              aria-label="Custom range end date"
              onChange={(e) =>
                setTimeRange("custom", customFrom, e.target.value)
              }
            />
          </label>
        </>
      ) : null}
    </div>
  );
}
