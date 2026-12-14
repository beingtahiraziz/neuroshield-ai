// Sign-in — wired to POST /api/v1/auth/login via the auth store.
// The backend implements JWT auth (Phase 5); failures here are wrong
// credentials or an unreachable backend, shown as an error state on this
// page — nothing is faked.
//
// The identifier is an email OR a username (e.g. @Tahir123): the backend
// looks the user up by either, so the field carries no email-format
// validation and the value is posted as-is in { identifier, password }.
// No credentials are prefilled, hardcoded or stored anywhere here.

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/Button";

export default function LoginPage() {
  const { user, loading, error, login, clearError } = useAuth();
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [user, loading, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await login(identifier.trim(), password);
    setSubmitting(false);
    if (ok) router.replace("/dashboard");
  };

  return (
    <main className="page auth-split">
      <div className="auth-side">
        <span className="brand-mark" aria-hidden="true">
          <svg
            width="44"
            height="44"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 2 20 5v6c0 5-3.5 9.3-8 11-4.5-1.7-8-6-8-11V5l8-3Z"
              stroke="#E50914"
              strokeWidth="1.6"
              fill="#8B0000"
              fillOpacity="0.35"
            />
            <path
              d="M8.5 12.5 11 15l4.5-5"
              stroke="#fff"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <p className="hero-eyebrow">NeuroShield AI · Operator sign-in</p>
        <h1>
          Sign in to run the
          <br />
          <span className="accent">live SOC dashboard.</span>
        </h1>
        <p className="lead">
          Operators sign in with a role — Admin, Instructor or Trainee — to
          launch scenarios, triage alerts and control the sandbox.
        </p>
        <ul className="auth-points">
          <li>
            Role-based access — attack launches are restricted to operators.
          </li>
          <li>Every launch is audit-logged on the backend.</li>
          <li>Viewing the dashboard needs no sign-in; controlling it does.</li>
        </ul>
      </div>
      <div className="auth-wrap">
        <div className="auth-card">
          <h1>Sign in</h1>
          <p className="muted">
            Sign in with your NeuroShield account (Admin, Instructor, or
            Trainee).
          </p>
          {error ? (
            <div className="banner" role="alert">
              {error}
            </div>
          ) : null}
          <form className="form" onSubmit={(e) => void submit(e)}>
            <label>
              Email or username
              <input
                type="text"
                autoComplete="username"
                placeholder="@Tahir123 or you@example.com"
                required
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  clearError();
                }}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError();
                }}
              />
            </label>
            <Button type="submit" disabled={submitting || loading}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <p className="muted">
            Sign in with your email address or your username — either works.
            Sign-in works only when the FastAPI backend is hosted and reachable
            — the JWT auth endpoint is implemented in the backend. Right now the
            backend is not hosted, so sign-in will fail with a connection error,
            not because the endpoint is missing. No account is created here;
            accounts are created by an admin on the backend.
          </p>
        </div>
      </div>
    </main>
  );
}
