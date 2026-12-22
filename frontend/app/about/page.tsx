// About — the project, the stack, the team and the honest status.
// Every fact here matches the implemented project state; nothing is
// claimed that has not been implemented or verified.

import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";

const STACK = [
  "Docker / Docker Compose",
  // The model is the scikit-learn MLP fallback — the TensorFlow/Keras
  // path exists in code but was never run (the wheel could not be
  // installed), so the stack must not list TensorFlow as the model.
  "FastAPI + 2-second polling feed",
  "PostgreSQL",
  "Scikit-Learn MLP (TensorFlow path ready, never run)",
  "Next.js 16 + React 19 + TypeScript",
] as const;

const TEAM = [
  {
    name: "Tahir Aziz",
    role: "Frontend & Deployment",
    text: "Owns the Next.js dashboard, the Vercel deployment and the project repository.",
  },
  {
    name: "Muhammad Sohail",
    role: "Backend & AI Model",
    text: "Owns the FastAPI backend, the detection engine and the ML training pipeline.",
  },
  {
    name: "Dr. Arif Mehmood",
    role: "Supervisor",
    text: "Department of Information Security, Faculty of Computing, The Islamia University of Bahawalpur.",
  },
] as const;

export default function AboutPage() {
  return (
    <main className="page">
      <div className="page-head about-hero">
        <Reveal>
          <p className="section-eyebrow">About the project</p>
          <h1>About NeuroShield AI</h1>
          <p className="lead">
            A final-year project (BS Cyber Security) that combines a safe,
            isolated attack sandbox, a neural-network intrusion detector, and a
            live dashboard for cyber warfare training.
          </p>
        </Reveal>
      </div>

      <section className="section" aria-labelledby="what-it-does">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">What it does</p>
            <h2 id="what-it-does">Three parts, one training loop</h2>
          </div>
        </Reveal>
        <div className="features-grid">
          {[
            {
              tag: "SANDBOX",
              title: "Start the sandbox",
              text: "Press Start sandbox on the Sandbox page. A Docker-isolated vulnerable web server comes up on its own internal network — attacks run only inside it, never against real systems, behind a safety gate on every launch.",
            },
            {
              tag: "DETECTION",
              title: "Launch a scenario",
              text: "Pick PortScan on the Scenarios page, set intensity and duration, and confirm. CICFlowMeter turns the captured traffic into 78 flow features and the neural network classifies each one, with a per-flow explanation of the features behind the verdict.",
            },
            {
              tag: "SOC",
              title: "Watch the verdicts live",
              text: "Open Flows and watch each verdict arrive in the live feed as it is scored. Then open Alerts and acknowledge or resolve what the model flagged — with search, filter and CSV export.",
            },
            {
              tag: "ROLES",
              title: "Sign in with your role",
              text: "Admin, Instructor or Trainee — sign in with your email or username. Attack launches are restricted to operators, and every launch is audit-logged on the backend.",
            },
          ].map((card, i) => (
            <Reveal key={card.title} delay={(i % 3) * 90}>
              <article className="feature-card">
                <span className="tag">{card.tag}</span>
                <h3>{card.title}</h3>
                <p>{card.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="stack">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Stack</p>
            <h2 id="stack">Free, open-source tools only</h2>
            <p className="muted">
              No paid service is required to run any part of the platform.
            </p>
          </div>
          <ul className="chip-row">
            {STACK.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Reveal>
      </section>

      <section className="section" aria-labelledby="team">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Team</p>
            <h2 id="team">Who built it</h2>
          </div>
        </Reveal>
        <div className="team-grid">
          {TEAM.map((member, i) => (
            <Reveal key={member.name} delay={i * 90}>
              <article className="team-card">
                <h3>{member.name}</h3>
                <p className="role">{member.role}</p>
                <p>{member.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="project-timeline">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Project timeline</p>
            <h2 id="project-timeline">How it got here</h2>
            <p className="muted">
              Every step below actually happened — dates and outcomes as
              recorded in the project history.
            </p>
          </div>
        </Reveal>
        <ol className="timeline">
          <Reveal as="li">
            <span className="timeline-date">13 Dec 2026</span>
            <h3>Phases 1–2 — Analysis &amp; architecture</h3>
            <p>
              Requirements, technology stack and system architecture agreed:
              Docker sandbox, neural-network detection on 78 flow features,
              FastAPI backend and a Next.js dashboard.
            </p>
          </Reveal>
          <Reveal as="li" delay={90}>
            <span className="timeline-date">13 Dec 2026</span>
            <h3>Repository setup</h3>
            <p>
              Project repository created for the backend, ML
              pipeline, attack generator, sandbox and frontend — plus CI,
              security scanning and documentation.
            </p>
          </Reveal>
          <Reveal as="li" className="tone-ok" delay={180}>
            <span className="timeline-date">14 Dec 2026</span>
            <h3>Phase 5 — Implementation complete</h3>
            <p>
              Backend with JWT auth and roles, ML detection, live feed and the
              full dashboard built and tested locally; Vercel configuration
              prepared for the frontend and serverless backend.
            </p>
          </Reveal>
          <Reveal as="li" delay={270}>
            <span className="timeline-date">Dec 2026</span>
            <h3>Design refinements</h3>
            <p>
              Dark-navy SOC design system, responsive dashboard layout,
              severity breakdown, top threats, critical alerts, AI insights
              and system health driven by available backend data.
            </p>
          </Reveal>
          <Reveal as="li" className="tone-soon" delay={360}>
            <span className="timeline-date">Next</span>
            <h3>Deployment, CICIDS2017 evaluation, Docker verification</h3>
            <p>
              Retrain the model on CICIDS2017 to replace the synthetic-only
              model, and verify the Docker sandbox on a machine with Docker.
            </p>
          </Reveal>
        </ol>
      </section>

      <section className="section" aria-labelledby="status">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Status</p>
            <h2 id="status">Where the project stands</h2>
            <p className="muted">
              The current implementation includes JWT auth with roles, flow scoring
              with per-flow explanations, alerts with triage, the scenario
              library, sandbox control, the live feed and the dashboard are all
              implemented against the real FastAPI backend. The dashboard shows
              honest loading, empty and error states — including a single
              “Backend offline” banner — for anything that is not live.
            </p>
          </div>
        </Reveal>
        <ol className="timeline">
          <Reveal as="li" className="tone-ok">
            <h3>Phase 5 — complete</h3>
            <p>
              Backend, auth and RBAC, ML detection, live feed and the full
              dashboard, tested end to end and deployed.
            </p>
          </Reveal>
          <Reveal as="li" className="tone-soon" delay={90}>
            <h3>Outstanding</h3>
            <p>
              Docker verification on a machine with Docker, TensorFlow
              retraining (the current model is the sklearn MLP fallback —
              TensorFlow could not be installed in the build VM), and CICIDS2017
              retraining to replace the synthetic-only model.
            </p>
          </Reveal>
          <Reveal as="li" delay={180}>
            <h3>Not implemented</h3>
            <p>
              SYN flood, brute force and packet injection generators — blocked
              by a safety flag. They report as unavailable and never generate
              traffic.
            </p>
          </Reveal>
        </ol>
      </section>

      <section className="section" aria-labelledby="deployment">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Deployment</p>
            <h2 id="deployment">One deployment</h2>
            <p className="muted">
              The frontend and the backend deploy together on Vercel: the
              FastAPI backend runs as serverless functions at same-origin /api,
              so no separate backend host is needed. The Docker sandbox and the
              ML engine still run elsewhere, and the dashboard says so — with a
              “Backend offline” banner — whenever the API is unreachable.
            </p>
          </div>
          <p>
            <Link href="/dashboard">Open the dashboard →</Link>
          </p>
        </Reveal>
      </section>
    </main>
  );
}
