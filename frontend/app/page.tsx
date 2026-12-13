// Landing page — premium product page for NeuroShield AI.
//
// Everything stated here is verifiable from the project itself:
// no accuracy numbers, no demo data, no invented results. The live
// backend status is probed at runtime (see BackendStatus) and the
// dashboard states plainly when the backend is not hosted.

import Link from "next/link";
import { BackendStatus } from "@/components/landing/BackendStatus";

const FEATURES = [
  {
    tag: "SANDBOX",
    title: "Isolated attack range",
    text: "A Docker-isolated vulnerable web server on its own internal network. Attacks run only inside it — never against real systems — behind a safety gate that requires the operator to confirm they own the sandbox.",
  },
  {
    tag: "DETECTION",
    title: "Neural-network classification",
    text: "Traffic is turned into 78 CICFlowMeter flow features and classified as BENIGN, PortScan, SYNFlood, BruteForce or PacketInjection. Every verdict ships with a per-flow explanation of the features behind it.",
  },
  {
    tag: "LIVE SOC",
    title: "Live verdicts, not replays",
    text: "FastAPI and WebSocket stream verdicts, alerts and metrics to the SOC dashboard as traffic is classified. When the backend is down, the dashboard says so — it never shows invented numbers.",
  },
  {
    tag: "ROLES",
    title: "Admin, Instructor, Trainee",
    text: "JWT authentication with role-based access control. Attack launches and alert triage are restricted; trainees watch and learn, instructors run the scenarios.",
  },
  {
    tag: "TRIAGE",
    title: "Alert triage built in",
    text: "Alerts can be acknowledged and resolved with notes, searched and filtered, and exported as CSV — the workflow a real SOC analyst expects.",
  },
  {
    tag: "OPEN",
    title: "Free and open-source only",
    text: "Docker, FastAPI, PostgreSQL, Scikit-Learn, Next.js — the whole stack is free and open-source. No paid service is required to run it.",
  },
] as const;

export default function LandingPage() {
  return (
    <main>
      <div className="page">
        <section className="hero">
          <p className="hero-eyebrow">Final-year project · BS Cyber Security</p>
          <h1>
            See the attack.
            <br />
            <span className="accent">Stop it in the sandbox.</span>
          </h1>
          <p className="lead">
            NeuroShield AI is a neural-net intrusion detection sandbox for cyber
            warfare training: launch a real attack inside an isolated Docker
            network, watch a neural network classify the traffic, and triage the
            alerts on a live SOC dashboard.
          </p>
          <div className="hero-actions">
            <Link href="/dashboard" className="btn">
              Open dashboard
            </Link>
            <Link href="/about" className="btn btn-secondary">
              About the project
            </Link>
          </div>
          <BackendStatus />
          <p className="muted hero-note">
            No demo data — when the backend is not hosted, the dashboard says so
            instead of showing invented traffic.
          </p>
        </section>

        <section className="section" aria-labelledby="how-it-works">
          <h2 id="how-it-works">HOW IT WORKS</h2>
          <p className="muted">
            Three steps, end to end — attack, detect, respond.
          </p>
          <div className="pipeline">
            <div className="pipeline-step">
              <span className="step-num">STEP 01</span>
              <h3>Sandbox</h3>
              <p>
                A Docker-isolated vulnerable web server. Port scan is available
                now; SYN flood, brute force and packet injection report as
                unavailable — their generators were never implemented and
                generate no traffic.
              </p>
            </div>
            <div className="pipeline-arrow" aria-hidden="true">
              →
            </div>
            <div className="pipeline-step">
              <span className="step-num">STEP 02</span>
              <h3>Detection</h3>
              <p>
                CICFlowMeter extracts 78 flow features and the neural network
                classifies each flow. The current model trains on labelled
                synthetic flows; retraining on CICIDS2017 is planned.
              </p>
            </div>
            <div className="pipeline-arrow" aria-hidden="true">
              →
            </div>
            <div className="pipeline-step">
              <span className="step-num">STEP 03</span>
              <h3>SOC dashboard</h3>
              <p>
                FastAPI and WebSocket stream live verdicts, alerts and metrics
                to this dashboard, where analysts triage what the model found.
              </p>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="features">
          <h2 id="features">WHAT YOU GET</h2>
          <p className="muted">
            A training platform, not a slide deck — every feature below is
            implemented against the real backend.
          </p>
          <div className="features-grid">
            {FEATURES.map((feature) => (
              <article className="feature-card" key={feature.title}>
                <span className="tag">{feature.tag}</span>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section" aria-labelledby="honest-status">
          <h2 id="honest-status">HONEST STATUS</h2>
          <p className="muted">
            What is done, and what is still outstanding — stated plainly.
          </p>
          <ul className="status-list">
            <li>
              <span className="mark ok" aria-hidden="true">
                ✓
              </span>
              <span>
                <strong>Implemented:</strong> JWT auth with roles, flow scoring
                with explanations, alert triage, scenario library, sandbox
                control, live WebSocket feed, search/filter and CSV export,
                model registry, rate limiting.
              </span>
            </li>
            <li>
              <span className="mark soon" aria-hidden="true">
                ○
              </span>
              <span>
                <strong>Outstanding:</strong> Docker verification on a machine
                with Docker, TensorFlow retraining, and CICIDS2017 retraining to
                replace the synthetic-only model.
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
          <p>
            <Link href="/about">Read the full project status →</Link>
          </p>
        </section>
      </div>
    </main>
  );
}
