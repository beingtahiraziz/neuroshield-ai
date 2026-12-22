"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/store/auth";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/#platform", label: "Platform" },
  { href: "/#capabilities", label: "Capabilities" },
  { href: "/lab", label: "Cyber Lab" },
  { href: "/docs", label: "Docs" },
  { href: "/about", label: "About" },
] as const;

export function Header() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className={`header${menuOpen ? " nav-open" : ""}`}>
      <Link href="/" className="brand" onClick={() => setMenuOpen(false)}>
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
      <button
        type="button"
        className="nav-toggle"
        aria-expanded={menuOpen}
        aria-controls="main-nav"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span className="bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      <nav id="main-nav" className="main-nav" aria-label="Main">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? "page" : undefined}
            className={pathname === link.href ? "active" : undefined}
            onClick={() => setMenuOpen(false)}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <span className="spacer" />
      <Link href="/lab" className="header-launch">Launch platform</Link>
      {loading ? null : user ? (
        <>
          <span className="who">
            {user.email} ({user.role})
          </span>
          <button
            className="btn btn-secondary btn-small"
            onClick={logout}
            type="button"
          >
            Sign out
          </button>
        </>
      ) : (
        <nav aria-label="Account">
          <Link href="/login">Sign in</Link>
        </nav>
      )}
    </header>
  );
}
