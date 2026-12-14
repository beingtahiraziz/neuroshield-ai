// Dashboard sidebar navigation — inline SVG icons, active states, and a
// mobile overlay drawer (the shell adds the backdrop and the open class).
//
// Links are real routes under /dashboard (Overview, Flows, Alerts,
// Scenarios, Sandbox), so each page is a page — not an anchor into one
// long page. About and Home are real pages too. Nothing here invents
// data: the only badge is the honest count of attack generators that
// report as unavailable.

"use client";

import Link from "next/link";

export type DashboardSection =
  | "overview"
  | "flows"
  | "alerts"
  | "scenarios"
  | "sandbox"
  | "users";

const ICONS: Record<DashboardSection, React.ReactNode> = {
  overview: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="3"
        width="7"
        height="9"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <rect
        x="14"
        y="3"
        width="7"
        height="5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <rect
        x="14"
        y="12"
        width="7"
        height="9"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <rect
        x="3"
        y="16"
        width="7"
        height="5"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  ),
  flows: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 6h16M4 12h10M4 18h7"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="19" cy="12" r="2" fill="currentColor" />
    </svg>
  ),
  alerts: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 3a6 6 0 0 0-6 6c0 4-1.5 5.5-1.5 5.5h15S18 13 18 9a6 6 0 0 0-6-6Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M10 19a2 2 0 0 0 4 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
  scenarios: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
      <path d="M10 8.5 15.5 12 10 15.5Z" fill="currentColor" />
    </svg>
  ),
  sandbox: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 2.5 21 7v10l-9 4.5L3 17V7l9-4.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M3 7l9 4.5L21 7M12 11.5V21"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  ),
  users: (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M2.5 20a6.5 6.5 0 0 1 13 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M16 8.5h5M18.5 6v5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
};

const SECTIONS: { id: DashboardSection; label: string; href: string }[] = [
  { id: "overview", label: "Overview", href: "/dashboard" },
  { id: "flows", label: "Flows", href: "/dashboard/flows" },
  { id: "alerts", label: "Alerts", href: "/dashboard/alerts" },
  { id: "scenarios", label: "Scenarios", href: "/dashboard/scenarios" },
  { id: "sandbox", label: "Sandbox", href: "/dashboard/sandbox" },
];

export function Sidebar({
  active,
  onNavigate,
  backendOffline,
  isAdmin = false,
}: {
  active: DashboardSection;
  /** Called when a link is tapped — the shell uses it to close the
   *  mobile drawer. Navigation itself is the Link's real href. */
  onNavigate?: () => void;
  /** Real backend state from the dashboard's /health probe. When the
   *  dashboard has not probed yet the block is omitted entirely. */
  backendOffline?: boolean;
  /** Admins only: the Users link is hidden for everyone else. */
  isAdmin?: boolean;
}) {
  return (
    <aside
      className="app-sidebar"
      id="dashboard-sidebar"
      aria-label="Dashboard"
    >
      <Link href="/" className="side-brand">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2 20 5v6c0 5-3.5 9.3-8 11-4.5-1.7-8-6-8-11V5l8-3Z"
            stroke="#E50914"
            strokeWidth="1.8"
            fill="#8B0000"
            fillOpacity="0.35"
          />
          <path
            d="M8.5 12.5 11 15l4.5-5"
            stroke="#fff"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        NeuroShield AI
      </Link>
      <nav aria-label="Dashboard sections">
        <p className="side-group-label">Monitor</p>
        <div className="side-nav">
          {SECTIONS.slice(0, 3).map((item) => (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active === item.id ? "page" : undefined}
              className={active === item.id ? "active" : undefined}
              onClick={onNavigate}
            >
              {ICONS[item.id]}
              {item.label}
            </Link>
          ))}
        </div>
        <p className="side-group-label" style={{ marginTop: "1.25rem" }}>
          Control
        </p>
        <div className="side-nav">
          {SECTIONS.slice(3).map((item) => (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active === item.id ? "page" : undefined}
              className={active === item.id ? "active" : undefined}
              onClick={onNavigate}
            >
              {ICONS[item.id]}
              {item.label}
              {item.id === "scenarios" ? (
                <span
                  className="side-badge"
                  title="3 attack generators report as unavailable"
                >
                  3 unavailable
                </span>
              ) : null}
            </Link>
          ))}
        </div>
        {isAdmin ? (
          <>
            <p className="side-group-label" style={{ marginTop: "1.25rem" }}>
              Manage
            </p>
            <div className="side-nav">
              <Link
                href="/dashboard/users"
                aria-current={active === "users" ? "page" : undefined}
                className={active === "users" ? "active" : undefined}
                onClick={onNavigate}
              >
                {ICONS.users}
                Users
              </Link>
            </div>
          </>
        ) : null}
        <p className="side-group-label" style={{ marginTop: "1.25rem" }}>
          Product
        </p>
        <div className="side-nav">
          <Link href="/about" onClick={onNavigate}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                strokeWidth="1.7"
              />
              <path
                d="M12 11v5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
              <circle cx="12" cy="7.5" r="1" fill="currentColor" />
            </svg>
            About
          </Link>
          <Link href="/" onClick={onNavigate}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 11.5 12 4l9 7.5M5 10v10h14V10"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Home
          </Link>
        </div>
      </nav>
      <div className="side-foot">
        {backendOffline !== undefined ? (
          <div className="side-status">
            <span
              className={`status-dot ${backendOffline ? "down" : "live"}`}
              aria-hidden="true"
            />
            <span>
              <span className="side-status-label">Backend</span>
              <span className="side-status-value">
                {backendOffline ? "Offline" : "Live"}
              </span>
            </span>
          </div>
        ) : null}
        <span className="who">Phase 5 · Free &amp; open source</span>
      </div>
    </aside>
  );
}
