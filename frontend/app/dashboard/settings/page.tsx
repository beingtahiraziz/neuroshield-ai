// Settings — read-only display of how this dashboard is configured.
// Nothing here is persisted anywhere: there is no settings store, no
// saved preferences, and this page changes nothing. The "re-check
// backend" button re-probes /health through the dashboard provider.
//
// NOTE on section highlighting: the shell (DashboardShell, owned by the
// parallel worker) derives the active sidebar section from the pathname
// and its DashboardSection type does not yet include "settings", so this
// page highlights as Overview until the shell is extended.

"use client";

import { useState } from "react";
import { RefreshCw, Settings as SettingsIcon } from "lucide-react";
import { getApiBaseUrl } from "@/services/api";
import { backendTargetDescription } from "@/lib/backendStatus";
import {
  EXTERNAL_SERVICES,
  hasExternalServices,
} from "@/lib/externalServices";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";

export default function SettingsPage() {
  const { health, backendOffline, loading, loadAll, updatedAt } =
    useDashboard();
  const [checking, setChecking] = useState(false);

  const apiBase = getApiBaseUrl();
  const apiDisplay =
    apiBase.length > 0 ? apiBase : "same-origin /api";

  const recheck = async () => {
    setChecking(true);
    try {
      await loadAll();
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Settings</h1>
          <p>
            How this dashboard is configured — read-only. Nothing on this
            page is saved or persisted anywhere.
          </p>
        </div>
      </div>

      <div className="dash-stack">
        <Reveal>
          <Card
            title="Backend connection"
            subtitle="Where the dashboard reaches the API, and whether it answers"
            action={
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <SettingsIcon size={14} aria-hidden="true" /> Read-only
              </span>
            }
          >
            <div className="table-wrap">
              <table className="data">
                <tbody>
                  <tr>
                    <td>API base URL</td>
                    <td className="mono">{apiDisplay}</td>
                  </tr>
                  <tr>
                    <td>Target</td>
                    <td>{backendTargetDescription(apiBase)}</td>
                  </tr>
                  <tr>
                    <td>Backend status</td>
                    <td>
                      <span
                        className={`status-dot ${backendOffline ? "down" : "live"}`}
                        aria-hidden="true"
                      />{" "}
                      {loading
                        ? "Checking…"
                        : backendOffline
                          ? "Offline — not reachable"
                          : (health?.status ?? "Live")}
                    </td>
                  </tr>
                  <tr>
                    <td>Database</td>
                    <td className="mono">
                      {health?.db
                        ? `${health.db.status ?? "unknown"} (${health.db.scheme ?? "unknown scheme"})`
                        : "Not reported — backend offline or no health document"}
                    </td>
                  </tr>
                  <tr>
                    <td>Uptime</td>
                    <td className="mono">
                      {health?.uptime_seconds === undefined
                        ? "Not reported"
                        : `${Math.floor(health.uptime_seconds / 60)} min ${Math.floor(health.uptime_seconds % 60)} s`}
                    </td>
                  </tr>
                  <tr>
                    <td>Last data refresh</td>
                    <td className="mono">{updatedAt ?? "—"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="panel-row" style={{ marginTop: "0.75rem" }}>
              <Button
                variant="secondary"
                size="small"
                onClick={() => void recheck()}
                disabled={checking || loading}
              >
                <RefreshCw
                  size={13}
                  aria-hidden="true"
                  style={{ marginRight: "0.35rem", verticalAlign: "-2px" }}
                />
                {checking ? "Re-checking…" : "Re-check backend"}
              </Button>
              <span className="muted">
                Re-probes /health and reloads flows, alerts, scenarios and
                sandbox status.
              </span>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Live feed"
            subtitle="How verdicts reach the dashboard"
          >
            <div className="table-wrap">
              <table className="data">
                <tbody>
                  <tr>
                    <td>Feed mechanism</td>
                    <td>
                      2-second polling of the REST API —{" "}
                      <strong>not WebSocket streaming</strong>. WebSockets do
                      not work on Vercel serverless, so the live feed polls
                      instead.
                    </td>
                  </tr>
                  <tr>
                    <td>Polling interval</td>
                    <td className="mono">2 seconds</td>
                  </tr>
                  <tr>
                    <td>Demo mode</td>
                    <td>
                      There is no demo mode in this build: every number on
                      the dashboard comes from flows actually loaded, and a
                      section with no data shows an honest empty state
                      instead of demo content.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="External services & API keys"
            subtitle="Third-party services this app calls — rendered from the inventory, not typed prose"
          >
            {hasExternalServices() ? (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Service</th>
                      <th>Purpose</th>
                      <th>API key</th>
                      <th>Free tier</th>
                      <th>Sign up</th>
                    </tr>
                  </thead>
                  <tbody>
                    {EXTERNAL_SERVICES.map((service) => (
                      <tr key={service.id}>
                        <td>{service.name}</td>
                        <td>{service.purpose}</td>
                        <td>
                          {service.keyRequired
                            ? "Required — entered in this browser, stored in localStorage only"
                            : "Not required"}
                        </td>
                        <td>{service.freeTier}</td>
                        <td className="mono">{service.signupUrl}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted" style={{ marginBottom: 0 }}>
                <strong>No external services are configured.</strong> No API
                key is required: the dashboard, polling live feed, model
                scoring, flows, alerts, users and simulation all run on the
                project&apos;s own backend API (same-origin{" "}
                <span className="mono">/api</span>, or{" "}
                <span className="mono">NEXT_PUBLIC_API_URL</span>), and
                fonts, charts and the map are bundled or drawn locally.
                No geolocation service is used — recorded flows carry no
                public IPs, so the map shows the sandbox topology instead
                of invented attack origins. If a future integration ever
                needs a key, it will be added here, entered in this
                browser, and stored in localStorage only — never in the
                backend, the repo, or env files.
              </p>
            )}
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card
            title="Admin account"
            subtitle="How the admin login is seeded"
          >
            <p className="muted">
              The admin account is seeded from environment variables (
              <span className="mono">ADMIN_USERNAME</span> /{" "}
              <span className="mono">ADMIN_PASSWORD</span>) on backend
              startup. The password is never shown anywhere in this
              dashboard — change it in the hosting settings, never in the
              UI.
            </p>
            <p className="muted" style={{ marginBottom: 0 }}>
              No settings on this page are persisted anywhere: there is no
              settings store. Configuration lives in environment variables
              and the deployment, not in this UI.
            </p>
          </Card>
        </Reveal>
      </div>
    </>
  );
}
