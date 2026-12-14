// Users API tests: list / create / delete against the exact contract
// the backend exposes (GET /api/v1/auth/users, POST
// /api/v1/auth/register, DELETE /api/v1/auth/users/{id}). Fetch is
// stubbed — no backend is needed. User ids arrive numeric from the
// backend and are normalized to strings.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  deleteUser,
  listUsers,
  normalizeUser,
  registerUser,
} from "@/services/api";

function mockFetch(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response);
}

const TEST_API_URL = "https://api.neuroshield.test";

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_URL = TEST_API_URL;
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_API_URL;
});

describe("normalizeUser", () => {
  it("normalizes a numeric id, username and role", () => {
    expect(
      normalizeUser({
        id: 3,
        email: "a@example.com",
        username: "@Tahir123",
        role: "admin",
        created_at: "2026-12-14T10:00:00Z",
      }),
    ).toEqual({
      id: "3",
      email: "a@example.com",
      username: "@Tahir123",
      role: "admin",
      created_at: "2026-12-14T10:00:00Z",
    });
  });

  it("falls back to a null username, trainee role and empty created_at", () => {
    expect(
      normalizeUser({ id: 1, email: "b@example.com", role: "weird" }),
    ).toEqual({
      id: "1",
      email: "b@example.com",
      username: null,
      role: "trainee",
      created_at: "",
    });
  });
});

describe("listUsers", () => {
  it("GETs /api/v1/auth/users and normalizes a bare array", async () => {
    const fetchMock = mockFetch(200, [
      {
        id: 1,
        email: "a@example.com",
        username: null,
        role: "admin",
        created_at: "2026-12-14T10:00:00Z",
      },
    ]);
    vi.stubGlobal("fetch", fetchMock);
    await expect(listUsers()).resolves.toEqual([
      {
        id: "1",
        email: "a@example.com",
        username: null,
        role: "admin",
        created_at: "2026-12-14T10:00:00Z",
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/auth/users`,
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("accepts an {items} envelope", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(200, {
        items: [
          {
            id: 2,
            email: "b@example.com",
            username: "@bee",
            role: "trainee",
            created_at: "",
          },
        ],
      }),
    );
    await expect(listUsers()).resolves.toEqual([
      {
        id: "2",
        email: "b@example.com",
        username: "@bee",
        role: "trainee",
        created_at: "",
      },
    ]);
  });
});

describe("registerUser", () => {
  it("POSTs the create payload to /api/v1/auth/register", async () => {
    const fetchMock = mockFetch(201, {
      id: 4,
      email: "c@example.com",
      username: "@cee",
      role: "instructor",
      created_at: "2026-12-14T11:00:00Z",
    });
    vi.stubGlobal("fetch", fetchMock);
    const created = await registerUser({
      email: "c@example.com",
      username: "@cee",
      password: "secret12",
      role: "instructor",
    });
    expect(created).toEqual({
      id: "4",
      email: "c@example.com",
      username: "@cee",
      role: "instructor",
      created_at: "2026-12-14T11:00:00Z",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/auth/register`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "c@example.com",
          username: "@cee",
          password: "secret12",
          role: "instructor",
        }),
      }),
    );
  });
});

describe("deleteUser", () => {
  it("DELETEs /api/v1/auth/users/{id}", async () => {
    const fetchMock = mockFetch(204, "");
    vi.stubGlobal("fetch", fetchMock);
    await expect(deleteUser("7")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      `${TEST_API_URL}/api/v1/auth/users/7`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
