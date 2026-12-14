// Alerts — the triage list. Triage only changes an alert after the
// API confirms it (see AlertList); nothing here updates optimistically.

"use client";

import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { AlertList } from "@/features/alerts/AlertList";

export default function AlertsPage() {
  const { alerts, loading, onAlertUpdated } = useDashboard();

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Alerts</h1>
          <p>
            What the model flagged. Acknowledge or resolve an alert — the change
            applies only after the API confirms it.
          </p>
        </div>
      </div>

      <Reveal>
        <Card
          title="Alerts"
          subtitle="Triage only changes an alert after the API confirms it"
          action={`${alerts.length} total`}
        >
          <AlertList
            alerts={alerts}
            loading={loading}
            onAlertUpdated={onAlertUpdated}
          />
        </Card>
      </Reveal>
    </>
  );
}
