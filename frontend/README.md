# Frontend — NeuroShield AI (Next.js 14 + React + TypeScript)

Run: `npm install && npm run dev` — http://localhost:3000
Backend API base URL: `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).

## Phase 5, module D — SOC dashboard (implemented)

- **API layer** (`src/services/api.ts`): typed client for the FastAPI backend —
  login/me, flows, alerts, scenarios, sandbox start/stop/reset, score — with
  JWT handling (localStorage). Every failure throws `ApiError` with the HTTP
  status, so the UI can tell “backend unavailable” apart from “endpoint not
  implemented yet (501)”.
- **Live feed** (`src/services/ws.ts`, `src/store/live.tsx`): WebSocket client
  for `/ws/live` with exponential-backoff reconnect (max 10 attempts), wired
  into a React context that keeps the newest 200 verdicts.
- **Auth** (`src/store/auth.tsx`): login/logout, token validation via
  `GET /api/v1/auth/me` on load.
- **Dashboard** (`app/dashboard/page.tsx`): metric cards computed from real
  flows only, Recharts traffic-over-time + class-distribution charts,
  scrolling verdict feed, flow table with search/filter + CSV export of the
  loaded flows, alert triage (state changes only after the API confirms),
  and an attack control panel (scenario + intensity + duration, two-step
  confirm, stop via sandbox stop).
- **No demo data**: zero flows shows empty states; an unreachable or
  unhosted backend shows ONE “Backend offline” banner at the top of the
  dashboard naming the API target, and no per-section error banners — a
  404 with no API URL configured means “no backend is hosted”, not “this
  resource is missing” (see `src/lib/backendStatus.ts`). A 501 means the
  backend really does not implement that endpoint.

## Backend status (as of Phase 5)

The Phase 5 backend implements auth (JWT + roles), flows, alerts,
scenarios, sandbox and the `/ws/live` feed; only `/health` was live in
Phase 4. The frontend calls the endpoints documented in `docs/api.md`
and handles failures honestly. Endpoint assumptions (snake_case wire
format, login token shape, paginated flows envelope, `GET
/api/v1/scenarios`, `GET /api/v1/sandbox/status`, `GET /api/v1/score`)
are documented in
`src/types/index.ts` and `src/services/api.ts`.

## Tests

`npm test` — Vitest (`tests/`): API client URL/error handling, dashboard
stats helpers, CSV export, WebSocket backoff.

Design tokens in `src/styles/tokens.css`: #080808 / #141414 / #E50914 /
#8B0000, JetBrains Mono / IBM Plex Mono.
