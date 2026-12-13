// Sign-in — wired to POST /api/v1/auth/login via the auth store.
// The backend implements JWT auth (Phase 5); failures here are wrong
// credentials or an unreachable backend, shown as an error state on this
// page — nothing is faked.

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/Button";

export default function LoginPage() {
  const { user, loading, error, login, clearError } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [user, loading, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const ok = await login(email.trim(), password);
    setSubmitting(false);
    if (ok) router.replace("/dashboard");
  };

  return (
    <main className="page">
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
              Email
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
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
