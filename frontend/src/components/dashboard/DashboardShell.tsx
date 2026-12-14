// Dashboard shell — shared by every /dashboard route: the sidebar,
// the topbar (with the 390px overflow guard: the "Phase 5" tag and the
// long live-feed line hide at <=720px and the feed state survives as a
// single dot), the single consolidated "Backend offline" banner, and the
// footer. Pages render only their own content inside <main>.

"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getApiBaseUrl } from "@/services/api";
import { backendTargetDescription } from "@/lib/backendStatus";
import { useLiveFeed } from "@/store/live";
import { useAuth } from "@/store/auth";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { Sidebar, type DashboardSection } from "@/components/dashboard/Sidebar";
import { Button } from "@/components/ui/Button";
import { ErrorBanner } from "@/components/ui/ErrorBanner";

function sectionFromPathname(pathname: string): DashboardSection {
  if (pathname.startsWith("/dashboard/flows")) return "flows";
  if (pathname.startsWith("/dashboard/alerts")) return "alerts";
  if (pathname.startsWith("/dashboard/scenarios")) return "scenarios";
  if (pathname.startsWith("/dashboard/sandbox")) return "sandbox";
  if (pathname.startsWith("/dashboard/users")) return "users";
  return "overview";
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
    updatedAt,
    loadAll,
  } = useDashboard();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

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
          <span className="topbar-live">
            <span className={`status-dot ${liveOn ? "live" : "down"}`} />
            {liveLabel}
            {` · ${flows.length} flows loaded`}
            {updatedAt ? ` · updated ${updatedAt}` : ""}
          </span>
          <div className="topbar-actions">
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
                <span className="user-chip" title={user.email}>
                  {user.email} <span className="role">{user.role}</span>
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
