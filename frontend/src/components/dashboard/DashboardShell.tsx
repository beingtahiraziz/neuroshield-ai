// Dashboard shell — shared by every /dashboard route: the sidebar,
// the topbar (search, notification bell with real alerts, profile
// chip, refresh), the single consolidated "Backend offline" banner, and
// the footer. Pages render only their own content inside <main>.
//
// The topbar search filters the overview's network-intel table (IPs,
// class, port) via the provider's tableSearch state — it filters
// nothing else, and on small screens it hides rather than breaking the
// 390px layout. The bell lists real alerts from the provider, newest
// first; with no alerts it says so instead of inventing any.

"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Search } from "lucide-react";
import { getApiBaseUrl } from "@/services/api";
import { backendTargetDescription } from "@/lib/backendStatus";
import { useLiveFeed } from "@/store/live";
import { useAuth } from "@/store/auth";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Sidebar, type DashboardSection } from "@/components/dashboard/Sidebar";
import { Button } from "@/components/ui/Button";
import { ErrorBanner } from "@/components/ui/ErrorBanner";
import { shortTime } from "@/lib/format";

function sectionFromPathname(pathname: string): DashboardSection {
  if (pathname.startsWith("/dashboard/threats")) return "threats";
  if (pathname.startsWith("/dashboard/flows")) return "flows";
  if (pathname.startsWith("/dashboard/alerts")) return "alerts";
  if (pathname.startsWith("/dashboard/analytics")) return "analytics";
  if (pathname.startsWith("/dashboard/scenarios")) return "scenarios";
  if (pathname.startsWith("/dashboard/sandbox")) return "sandbox";
  if (pathname.startsWith("/dashboard/model")) return "model";
  if (pathname.startsWith("/dashboard/dataset")) return "dataset";
  if (pathname.startsWith("/dashboard/users")) return "users";
  if (pathname.startsWith("/dashboard/reports")) return "reports";
  if (pathname.startsWith("/dashboard/settings")) return "settings";
  return "overview";
}

function timeOfAlert(createdAt?: string): number {
  if (!createdAt) return 0;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { status: liveStatus } = useLiveFeed();
  const { user, logout } = useAuth();
  const {
    backendOffline,
    flowsError,
    alertsError,
    scenariosError,
    sandboxError,
    loading,
    flows,
    alerts,
    updatedAt,
    loadAll,
    tableSearch,
    setTableSearch,
  } = useDashboard();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const liveLabel =
    liveStatus === "connected"
      ? "Live feed: connected"
      : liveStatus === "polling"
        ? "Live feed: polling every 2 seconds"
        : liveStatus === "reconnecting"
          ? "Live feed: reconnecting…"
          : liveStatus === "unavailable"
            ? "Live feed: unavailable (backend down)"
            : liveStatus === "idle"
              ? "Live feed: sign in to connect"
              : `Live feed: ${liveStatus}`;

  const liveOn = liveStatus === "connected" || liveStatus === "polling";

  const newAlerts = alerts.filter((a) => a.status === "new");
  const recentAlerts = [...alerts]
    .sort((a, b) => timeOfAlert(b.created_at) - timeOfAlert(a.created_at))
    .slice(0, 8);

  return (
    <div className={`app-shell${sidebarOpen ? " sidebar-open" : ""}`}>
      <Sidebar
        active={sectionFromPathname(pathname)}
        onNavigate={() => setSidebarOpen(false)}
        backendOffline={backendOffline}
        isAdmin={user?.role === "admin"}
      />
      <div
        className="app-backdrop"
        aria-hidden="true"
        onClick={() => setSidebarOpen(false)}
      />
      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="sidebar-toggle"
            aria-expanded={sidebarOpen}
            aria-controls="dashboard-sidebar"
            aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <span className="bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </button>
          <span
            className="topbar-dot"
            role="status"
            aria-label={liveOn ? "Live feed connected" : "Live feed offline"}
            title={liveLabel}
          >
            <span
              className={`status-dot ${liveOn ? "live" : "down"}`}
              aria-hidden="true"
            />
          </span>
          <span className="topbar-title">Dashboard</span>
          <span className="topbar-tag">Phase 5</span>
          <label className="nav-search">
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Search network-intel table</span>
            <input
              type="search"
              placeholder="Search IPs, class, port…"
              aria-label="Search network-intel table"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
            />
          </label>
          <span className="topbar-live">
            <span className={`status-dot ${liveOn ? "live" : "down"}`} />
            {liveLabel}
            {` · ${flows.length} flows loaded`}
            {updatedAt ? ` · updated ${updatedAt}` : ""}
          </span>
          <div className="topbar-actions">
            <div className="notif-wrap">
              <button
                type="button"
                className="icon-btn"
                aria-label={
                  newAlerts.length > 0
                    ? `Notifications, ${newAlerts.length} new alerts`
                    : "Notifications, no new alerts"
                }
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((open) => !open)}
              >
                <Bell size={17} aria-hidden="true" />
                {newAlerts.length > 0 ? (
                  <span className="icon-badge" aria-hidden="true">
                    {newAlerts.length > 9 ? "9+" : newAlerts.length}
                  </span>
                ) : null}
              </button>
              {notifOpen ? (
                <>
                  <button
                    type="button"
                    className="notif-backdrop"
                    aria-label="Close notifications"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="notif-panel" role="dialog" aria-label="Notifications">
                    <h2>Notifications</h2>
                    {recentAlerts.length === 0 ? (
                      <p className="empty" style={{ padding: "0.25rem 0" }}>
                        No alerts — nothing has been raised.
                      </p>
                    ) : (
                      <ul className="notif-list">
                        {recentAlerts.map((alert) => (
                          <li key={alert.id} className="rail-item">
                            <span
                              className="sev-dot"
                              style={{
                                background:
                                  alert.severity === "critical"
                                    ? "#EF4444"
                                    : alert.severity === "high"
                                      ? "#F97316"
                                      : alert.severity === "medium"
                                        ? "#F5B942"
                                        : "#525A75",
                              }}
                              aria-hidden="true"
                            />
                            <span className="rail-main">
                              <Link
                                href="/dashboard/alerts"
                                className="rail-title mono"
                                onClick={() => setNotifOpen(false)}
                              >
                                {alert.flow_id
                                  ? `Flow ${alert.flow_id}`
                                  : `Alert ${alert.id}`}
                              </Link>
                              <span className="rail-sub">
                                {alert.severity} · {alert.status}
                              </span>
                            </span>
                            <span className="rail-time mono">
                              {alert.created_at
                                ? shortTime(alert.created_at)
                                : "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              ) : null}
            </div>
            <Button
              variant="secondary"
              size="small"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              {loading ? "Refreshing…" : "Refresh"}
            </Button>
            {user ? (
              <>
                <span
                  className="user-chip"
                  title={user.username ?? user.email}
                >
                  {user.username ?? user.email}{" "}
                  <span className="role">{user.role}</span>
                </span>
                <Button variant="secondary" size="small" onClick={logout}>
                  Sign out
                </Button>
              </>
            ) : (
              <Link href="/login" className="btn btn-secondary btn-small">
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="app-content">
          {backendOffline ? (
            <div className="banner offline-banner" role="alert">
              <strong>Backend offline</strong> —{" "}
              {backendTargetDescription(getApiBaseUrl())} is not reachable.
              Flows, alerts, scenarios and the sandbox are all unavailable until
              it answers — none of them is individually missing, which is why
              there is only this one banner instead of an error per section.
              Check the deployment, then press Refresh.
            </div>
          ) : null}

          {flowsError ? <ErrorBanner message={`Flows: ${flowsError}`} /> : null}
          {alertsError ? (
            <ErrorBanner message={`Alerts: ${alertsError}`} />
          ) : null}
          {scenariosError ? (
            <ErrorBanner message={`Scenarios: ${scenariosError}`} />
          ) : null}
          {sandboxError ? (
            <ErrorBanner message={`Sandbox: ${sandboxError}`} />
          ) : null}

          {children}

          <p className="app-foot">
            <span>NeuroShield AI · Phase 5</span>
            <span>Free &amp; open source · No demo data</span>
          </p>
        </main>
      </div>
    </div>
  );
}
