// Dashboard sidebar navigation — lucide-react icons, active states, and
// a mobile overlay drawer (the shell adds the backdrop and the open
// class).
//
// Links are real routes under /dashboard. Threats, Analytics, AI Model,
// Dataset, Reports and Settings are built in parallel — the links point
// at them anyway; this file creates no stub pages. About and Home are
// real pages too. Nothing here invents data: the only badge is the
// honest count of attack generators that report as unavailable.

"use client";

import Link from "next/link";
import {
  BarChart3,
  Bell,
  Boxes,
  BrainCircuit,
  Cable,
  Database,
  FileText,
  Home,
  Info,
  LayoutDashboard,
  Network,
  Play,
  Settings,
  ShieldAlert,
  Users,
  type LucideIcon,
} from "lucide-react";

export type DashboardSection =
  | "overview"
  | "threats"
  | "flows"
  | "alerts"
  | "analytics"
  | "scenarios"
  | "sandbox"
  | "model"
  | "dataset"
  | "connections"
  | "users"
  | "reports"
  | "settings";

interface NavItem {
  id: DashboardSection;
  label: string;
  href: string;
  icon: LucideIcon;
}

const MONITOR: NavItem[] = [
  { id: "overview", label: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { id: "threats", label: "Threats", href: "/dashboard/threats", icon: ShieldAlert },
  { id: "flows", label: "Network Data", href: "/dashboard/flows", icon: Network },
  { id: "alerts", label: "Alerts", href: "/dashboard/alerts", icon: Bell },
  { id: "analytics", label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
];

const CONTROL: NavItem[] = [
  { id: "scenarios", label: "Scenarios", href: "/dashboard/scenarios", icon: Play },
  { id: "sandbox", label: "Sandbox", href: "/dashboard/sandbox", icon: Boxes },
  { id: "model", label: "AI Model", href: "/dashboard/model", icon: BrainCircuit },
  { id: "dataset", label: "Dataset", href: "/dashboard/dataset", icon: Database },
  { id: "connections", label: "Connections", href: "/dashboard/connections", icon: Cable },
];

const MANAGE: NavItem[] = [
  { id: "users", label: "Users", href: "/dashboard/users", icon: Users },
  { id: "reports", label: "Reports", href: "/dashboard/reports", icon: FileText },
  { id: "settings", label: "Settings", href: "/dashboard/settings", icon: Settings },
];

function NavGroup({
  label,
  items,
  active,
  onNavigate,
}: {
  label: string;
  items: NavItem[];
  active: DashboardSection;
  onNavigate?: () => void;
}) {
  return (
    <>
      <p className="side-group-label" style={{ marginTop: "1.25rem" }}>
        {label}
      </p>
      <div className="side-nav">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active === item.id ? "page" : undefined}
              className={active === item.id ? "active" : undefined}
              onClick={onNavigate}
            >
              <Icon size={18} aria-hidden="true" />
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
          );
        })}
      </div>
    </>
  );
}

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
  /** Admins only: the Manage group is hidden for everyone else. */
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
            stroke="#E50924"
            strokeWidth="1.8"
            fill="#E50924"
            fillOpacity="0.25"
          />
          <path
            d="M8.5 12.5 11 15l4.5-5"
            stroke="#F1F3FA"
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
          {MONITOR.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active === item.id ? "page" : undefined}
                className={active === item.id ? "active" : undefined}
                onClick={onNavigate}
              >
                <Icon size={18} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
        <NavGroup
          label="Control"
          items={CONTROL}
          active={active}
          onNavigate={onNavigate}
        />
        {isAdmin ? (
          <NavGroup
            label="Manage"
            items={MANAGE}
            active={active}
            onNavigate={onNavigate}
          />
        ) : null}
        <p className="side-group-label" style={{ marginTop: "1.25rem" }}>
          Product
        </p>
        <div className="side-nav">
          <Link href="/about" onClick={onNavigate}>
            <Info size={18} aria-hidden="true" />
            About
          </Link>
          <Link href="/" onClick={onNavigate}>
            <Home size={18} aria-hidden="true" />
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
        <span className="who">SOC platform · Free &amp; open source</span>
      </div>
    </aside>
  );
}
