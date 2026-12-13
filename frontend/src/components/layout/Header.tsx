"use client";

import Link from "next/link";
import { useAuth } from "@/store/auth";

export function Header() {
  const { user, loading, logout } = useAuth();
  return (
    <header className="header">
      <Link href="/" className="brand">
        NEUROSHIELD AI
      </Link>
      <nav>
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
