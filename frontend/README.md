# Frontend — NeuroShield AI

## Browser Cyber Lab

`/lab` is the primary no-key browser workspace. It loads the bundled MLP weights and synthetic replay samples into a Web Worker, and it saves sessions locally in IndexedDB. The Attack theater tab groups the path, distinct graphics for PortScan, SYNFlood, BruteForce, PacketInjection and BENIGN, nine measured flow factors and local model inference time, model probabilities, a virtual target profile, and an illustrated outcome. Twelve named attack variants choose different stored examples of the four trained attack classes. Eight virtual service profiles are available; selecting one changes the educational target context without changing model input. The browser sends no attack traffic. `/docs` describes import and evaluation limits.

The `/dashboard` routes described below are the optional backend-connected SOC implementation.

Next.js 16, React 19, TypeScript and Recharts 3. The application contains 15
public and authenticated SOC routes. Shared API communication lives in
`src/services/api.ts`; authentication and live feed state live in
`src/store/`.

## Run

```bash
npm ci
npm run dev
```

The frontend uses `NEXT_PUBLIC_API_URL` when set. With it unset, API requests
use same-origin `/api` routes, as configured for the Vercel serverless
deployment. See `../docs/vercel-deployment.md` for deployment setup.

## Verification

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
npm audit --audit-level=high
```

Local results for the extracted source ZIP are tracked in
[`../DEVELOPMENT_STATUS.md`](../DEVELOPMENT_STATUS.md). The current suite has
109 passing frontend tests. The Next.js build prerenders the application
routes.

## Runtime behavior

- Dashboard metrics come from backend flows and alerts; the app displays
  loading, empty, offline and error states rather than inventing live data.
- The live feed uses WebSockets where supported and REST polling otherwise.
- Model metrics identify their data source. Current recorded metrics are
  synthetic-only and are not CICIDS2017 results.
- Charts and components use the dark-navy design tokens in
  `src/styles/tokens.css`.
