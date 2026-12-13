// About — the project, the stack, the team and the honest status.
// Every fact here matches the Phase 5 state of the project; nothing is
// claimed that has not been implemented or verified.

import Link from "next/link";
import { Reveal } from "@/components/ui/Reveal";

const STACK = [
  "Docker / Docker Compose",
  "FastAPI + WebSocket",
  "PostgreSQL",
  "TensorFlow / Scikit-Learn",
  "Next.js 14 + React + TypeScript",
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
            live SOC dashboard for cyber warfare training.
          </p>
        </Reveal>
      </div>

      <section className="section" aria-labelledby="what-it-does">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">What it does</p>
            <h2 id="what-it-does">THREE PARTS, ONE TRAINING LOOP</h2>
          </div>
        </Reveal>
        <div className="features-grid">
          {[
            {
              tag: "SANDBOX",
              title: "Generate red-team traffic, safely",
              text: "Nmap, Scapy and tcpreplay traffic is generated inside a Docker sandbox only — an isolated internal network, behind a safety gate on every attack launch.",
            },
            {
              tag: "DETECTION",
              title: "Classify every flow",
              text: "CICFlowMeter extracts 78 flow features and a neural network classifies each one, with a per-flow explanation of the features behind the verdict.",
            },
            {
              tag: "SOC",
              title: "Watch it live",
              text: "Verdicts, alerts and detection metrics stream to the SOC dashboard over FastAPI and WebSocket, with alert triage, search/filter and CSV export.",
            },
            {
              tag: "ROLES",
              title: "Control who can do what",
              text: "Admin, Instructor and Trainee roles with JWT authentication — attack launches are restricted, and every launch is audit-logged.",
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
            <h2 id="stack">FREE, OPEN-SOURCE TOOLS ONLY</h2>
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
            <h2 id="team">WHO BUILT IT</h2>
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

      <section className="section" aria-labelledby="status">
        <Reveal>
          <div className="section-head">
            <p className="section-eyebrow">Status</p>
            <h2 id="status">WHERE THE PROJECT STANDS</h2>
            <p className="muted">
              Phase 5 integration is complete: JWT auth with roles, flow scoring
              with per-flow explanations, alerts with triage, the scenario
              library, sandbox control, the live WebSocket feed and the
              dashboard are all implemented against the real FastAPI backend.
              The dashboard shows honest loading, empty and error states —
              including a single “Backend offline” banner — for anything that is
              not live.
            </p>
          </div>
        </Reveal>
        <ol className="timeline">
          <Reveal as="li" className="tone-ok">
            <h3>Phase 5 — complete</h3>
            <p>
              Backend, auth and RBAC, ML detection, WebSocket live feed and the
              full dashboard, tested end to end and deployed.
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
            <h2 id="deployment">FRONTEND ON VERCEL, BACKEND ELSEWHERE</h2>
            <p className="muted">
              This frontend is deployed on Vercel (see
              docs/vercel-deployment.md). Vercel hosts only the frontend: the
              FastAPI backend, the Docker sandbox and the ML engine run
              elsewhere, and the dashboard says so — with a “Backend offline”
              banner — whenever the API is unreachable.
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
