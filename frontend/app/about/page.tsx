// About — the project, the stack, the team and the honest status.
// Every fact here matches the Phase 5 state of the project; nothing is
// claimed that has not been implemented or verified.

import Link from "next/link";

export default function AboutPage() {
  return (
    <main className="page">
      <div className="page-head">
        <h1>About NeuroShield AI</h1>
        <p className="lead">
          A final-year project (BS Cyber Security) that combines a safe,
          isolated attack sandbox, a neural-network intrusion detector, and a
          live SOC dashboard for cyber warfare training.
        </p>
      </div>

      <section className="section" aria-labelledby="what-it-does">
        <h2 id="what-it-does">WHAT IT DOES</h2>
        <div className="features-grid">
          <article className="feature-card">
            <span className="tag">SANDBOX</span>
            <h3>Generate red-team traffic, safely</h3>
            <p>
              Nmap, Scapy and tcpreplay traffic is generated inside a Docker
              sandbox only — an isolated internal network, behind a safety gate
              on every attack launch.
            </p>
          </article>
          <article className="feature-card">
            <span className="tag">DETECTION</span>
            <h3>Classify every flow</h3>
            <p>
              CICFlowMeter extracts 78 flow features and a neural network
              classifies each one, with a per-flow explanation of the features
              behind the verdict.
            </p>
          </article>
          <article className="feature-card">
            <span className="tag">SOC</span>
            <h3>Watch it live</h3>
            <p>
              Verdicts, alerts and detection metrics stream to the SOC dashboard
              over FastAPI and WebSocket, with alert triage, search/filter and
              CSV export.
            </p>
          </article>
          <article className="feature-card">
            <span className="tag">ROLES</span>
            <h3>Control who can do what</h3>
            <p>
              Admin, Instructor and Trainee roles with JWT authentication —
              attack launches are restricted, and every launch is audit-logged.
            </p>
          </article>
        </div>
      </section>

      <section className="section" aria-labelledby="stack">
        <h2 id="stack">STACK</h2>
        <p className="muted">
          Docker / Docker Compose · FastAPI + WebSocket · PostgreSQL ·
          TensorFlow / Scikit-Learn · Next.js 14 + React + TypeScript. Free,
          open-source tools only.
        </p>
      </section>

      <section className="section" aria-labelledby="team">
        <h2 id="team">TEAM</h2>
        <p>
          Tahir Aziz and Muhammad Sohail, supervised by Dr. Arif Mehmood,
          Islamia University of Bahawalpur.
        </p>
      </section>

      <section className="section" aria-labelledby="status">
        <h2 id="status">STATUS</h2>
        <p className="muted">
          Phase 5 integration is complete: JWT auth with roles, flow scoring
          with per-flow explanations, alerts with triage, the scenario library,
          sandbox control, the live WebSocket feed and the dashboard are all
          implemented against the real FastAPI backend. The dashboard shows
          honest loading, empty and error states — including a single “Backend
          offline” banner — for anything that is not live.
        </p>
        <ul className="status-list">
          <li>
            <span className="mark soon" aria-hidden="true">
              ○
            </span>
            <span>
              <strong>Outstanding:</strong> Docker verification on a machine
              with Docker, TensorFlow retraining (the current model is the
              sklearn MLP fallback — TensorFlow could not be installed in the
              build VM), and CICIDS2017 retraining to replace the synthetic-only
              model.
            </span>
          </li>
          <li>
            <span className="mark no" aria-hidden="true">
              ✕
            </span>
            <span>
              <strong>Not implemented:</strong> SYN flood, brute force and
              packet injection generators — blocked by a safety flag. They
              report as unavailable and never generate traffic.
            </span>
          </li>
        </ul>
      </section>

      <section className="section" aria-labelledby="deployment">
        <h2 id="deployment">DEPLOYMENT</h2>
        <p className="muted">
          This frontend is deployed on Vercel (see docs/vercel-deployment.md).
          Vercel hosts only the frontend: the FastAPI backend, the Docker
          sandbox and the ML engine run elsewhere, and the dashboard says so —
          with a “Backend offline” banner — whenever the API is unreachable.
        </p>
        <p>
          <Link href="/dashboard">Open the dashboard →</Link>
        </p>
      </section>
    </main>
  );
}
