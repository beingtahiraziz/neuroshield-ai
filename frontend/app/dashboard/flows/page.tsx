// Flows — the flows table (search/filter + CSV export over the loaded
// set) next to the live verdict feed. Both surfaces show exactly the
// flows the dashboard holds; nothing here is simulated.

"use client";

import { useMemo, useState } from "react";
import { recentActivity } from "@/lib/stats";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { useLiveFeed } from "@/store/live";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { FlowTable } from "@/features/flows/FlowTable";
import { FlowDetailPanel } from "@/components/dashboard/FlowDetailPanel";
import { VerdictFeed } from "@/components/dashboard/VerdictFeed";
import type { Flow } from "@/types";

const FLOW_LIMIT = 500;

export default function FlowsPage() {
  const { flows, loading } = useDashboard();
  const { status: liveStatus, verdicts: liveVerdicts } = useLiveFeed();
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null);
  // The flows table is the recent-activity surface: newest first, capped
  // at the same FLOW_LIMIT the API load uses, so search/export still
  // cover exactly the loaded set.
  const activity = useMemo(() => recentActivity(flows, FLOW_LIMIT), [flows]);

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Flows</h1>
          <p>
            Every classified flow the dashboard holds — search, filter and
            export apply to these loaded rows, and new verdicts arrive live in
            the feed.
          </p>
        </div>
      </div>

      <div className="dash-split">
        <Reveal>
          <Card
            title="Flows"
            subtitle="Recent activity — newest first; search and export apply to these rows"
            action={`${flows.length} loaded`}
          >
            <FlowTable
              flows={activity}
              loading={loading}
              onSelect={setSelectedFlow}
            />
          </Card>
        </Reveal>
        <Reveal delay={80}>
          <Card
            title="Live verdict feed"
            subtitle="Newest first, from the live feed"
            action={
              liveStatus === "connected" ? (
                <span className="live-pill">● Live</span>
              ) : (
                "Offline"
              )
            }
          >
            <VerdictFeed verdicts={liveVerdicts} />
          </Card>
        </Reveal>
      </div>
      {selectedFlow ? (
        <FlowDetailPanel
          flow={selectedFlow}
          onClose={() => setSelectedFlow(null)}
        />
      ) : null}
    </>
  );
}
