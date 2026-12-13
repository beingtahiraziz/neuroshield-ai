"use client";

import Link from "next/link";
import { useAuth } from "@/store/auth";

export function Header() {
  const { user, loading, logout } = useAuth();
  return (
    <header className="header">
      <Link href="/" className="brand">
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
        NEUROSHIELD AI
      </Link>
      <nav>
        <Link href="/">Home</Link>
        <Link href="/dashboard">Dashboard</Link>
        <Link href="/about">About</Link>
      </nav>
      <span className="spacer" />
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
        <nav>
          <Link href="/login">Sign in</Link>
        </nav>
      )}
    </header>
  );
}
