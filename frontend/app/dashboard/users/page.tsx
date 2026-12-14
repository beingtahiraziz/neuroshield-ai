// Users — admin-only user management.
// Lists users from GET /api/v1/auth/users, creates users via
// POST /api/v1/auth/register, and deletes via DELETE
// /api/v1/auth/users/{id}. The list only changes after the API confirms
// a create or delete — nothing updates optimistically. Non-admins never
// see the list: the sidebar hides the link and this page blocks them.

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError, deleteUser, listUsers, registerUser } from "@/services/api";
import type { Role, User } from "@/types";
import { useAuth } from "@/store/auth";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Reveal } from "@/components/ui/Reveal";

function formatCreatedAt(value: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function UsersPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("trainee");
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await listUsers());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAdmin) void load();
  }, [authLoading, isAdmin, load]);

  if (authLoading) {
    return (
      <div className="dash-page-head">
        <div>
          <h1>Users</h1>
          <p>Checking your account…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="dash-page-head">
          <div>
            <h1>Users</h1>
            <p>Manage the accounts that can sign in.</p>
          </div>
        </div>
        <EmptyState message="Sign in to manage users." />
        <p>
          <Link href="/login">Sign in →</Link>
        </p>
      </>
    );
  }

  if (!isAdmin) {
    return (
      <>
        <div className="dash-page-head">
          <div>
            <h1>Users</h1>
            <p>Manage the accounts that can sign in.</p>
          </div>
        </div>
        <EmptyState message="Only admins can manage users. Your role is trainee or instructor — ask an admin to add or remove accounts." />
      </>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (email.trim().length === 0) {
      setFormError("Enter an email address.");
      return;
    }
    if (password.length < 8) {
      setFormError("Password must be at least 8 characters.");
      return;
    }
    setCreating(true);
    try {
      const created = await registerUser({
        email: email.trim(),
        username: username.trim() ? username.trim() : undefined,
        password,
        role,
      });
      setUsers((prev) => [created, ...prev]);
      setEmail("");
      setUsername("");
      setPassword("");
      setRole("trainee");
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Could not create the user.",
      );
    } finally {
      setCreating(false);
    }
  };

  const remove = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not delete the user.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <div className="dash-page-head">
        <div>
          <h1>Users</h1>
          <p>Manage the accounts that can sign in.</p>
        </div>
      </div>

      <div className="users-layout">
        <Reveal>
          <Card
            title="Add a user"
            subtitle="Admins only. The new user signs in with their email or username."
          >
            <form className="form users-form" onSubmit={(e) => void submit(e)}>
              <div className="form-row">
                <label>
                  Email
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  Username (optional)
                  <input
                    type="text"
                    autoComplete="off"
                    placeholder="@handle"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Password (min. 8 characters)
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <label>
                  Role
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as Role)}
                  >
                    <option value="admin">Admin</option>
                    <option value="instructor">Instructor</option>
                    <option value="trainee">Trainee</option>
                  </select>
                </label>
              </div>
              {formError ? (
                <p className="error-text" role="alert">
                  {formError}
                </p>
              ) : null}
              <div>
                <Button type="submit" disabled={creating}>
                  {creating ? "Adding…" : "Add user"}
                </Button>
              </div>
            </form>
          </Card>
        </Reveal>

        <Reveal delay={80}>
          <Card
            title="Users"
            subtitle="Everyone with an account"
            action={`${users.length} total`}
          >
            {error ? (
              <div className="banner" role="alert">
                {error}{" "}
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => void load()}
                  disabled={loading}
                >
                  Try again
                </Button>
              </div>
            ) : null}
            {loading ? (
              <span className="skeleton" aria-label="Loading users" />
            ) : users.length === 0 ? (
              <EmptyState message="No users yet — add the first one above." />
            ) : (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Username</th>
                      <th>Role</th>
                      <th>Created</th>
                      <th>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((listed) => {
                      const isSelf = listed.id === user.id;
                      const confirming = confirmDeleteId === listed.id;
                      return (
                        <tr key={listed.id}>
                          <td className="mono">{listed.email}</td>
                          <td className="mono">{listed.username ?? "—"}</td>
                          <td>{listed.role}</td>
                          <td>{formatCreatedAt(listed.created_at)}</td>
                          <td>
                            {isSelf ? (
                              <span className="muted">You</span>
                            ) : confirming ? (
                              <span className="alert-row">
                                <span className="confirm-text">
                                  Delete {listed.email}?
                                </span>
                                <Button
                                  variant="danger"
                                  size="small"
                                  onClick={() => void remove(listed.id)}
                                  disabled={deletingId === listed.id}
                                >
                                  {deletingId === listed.id
                                    ? "Deleting…"
                                    : "Yes, delete"}
                                </Button>
                                <Button
                                  variant="secondary"
                                  size="small"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={deletingId === listed.id}
                                >
                                  Cancel
                                </Button>
                              </span>
                            ) : (
                              <Button
                                variant="danger"
                                size="small"
                                onClick={() => setConfirmDeleteId(listed.id)}
                              >
                                Delete
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </Reveal>
      </div>
    </>
  );
}
