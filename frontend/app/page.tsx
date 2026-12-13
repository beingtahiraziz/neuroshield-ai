// Landing page — premium product page for NeuroShield AI.
//
// Everything stated here is verifiable from the project itself:
// no accuracy numbers, no demo data, no invented results. The live
// backend status is probed at runtime (see BackendStatus) and the
// dashboard states plainly when the backend is not hosted. The hero
// terminal panel is a labelled design illustration, not live data.

import Link from "next/link";
import { Fragment } from "react";
import { BackendStatus } from "@/components/landing/BackendStatus";
import { TerminalPanel } from "@/components/landing/TerminalPanel";
import { Reveal } from "@/components/ui/Reveal";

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

const PIPELINE = [
  {
    num: "STEP 01",
    title: "Sandbox",
    text: "A Docker-isolated vulnerable web server. Port scan is available now; SYN flood, brute force and packet injection report as unavailable — their generators were never implemented and generate no traffic.",
  },
  {
    num: "STEP 02",
    title: "Detection",
    text: "CICFlowMeter extracts 78 flow features and the neural network classifies each flow. The current model trains on labelled synthetic flows; retraining on CICIDS2017 is planned.",
  },
  {
    num: "STEP 03",
    title: "SOC dashboard",
    text: "FastAPI and WebSocket stream live verdicts, alerts and metrics to this dashboard, where analysts triage what the model found.",
  },
] as const;

export default function LandingPage() {
  return (
    <main>
      <div className="page page-wide">
        <section className="hero hero-grid">
          <div className="hero-copy">
            <Reveal>
              <p className="hero-eyebrow">
                Final-year project · BS Cyber Security
              </p>
              <h1>
                See the attack.
                <br />
                <span className="accent">Stop it in the sandbox.</span>
              </h1>
            </Reveal>
            <Reveal delay={90}>
              <p className="lead">
                NeuroShield AI is a neural-net intrusion detection sandbox for
                cyber warfare training: launch a real attack inside an isolated
                Docker network, watch a neural network classify the traffic, and
                triage the alerts on a live SOC dashboard.
              </p>
            </Reveal>
            <Reveal delay={180}>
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
                No demo data — when the backend is not hosted, the dashboard
                says so instead of showing invented traffic.
              </p>
              <ul className="hero-meta">
                <li>Docker sandbox</li>
                <li>78 flow features</li>
                <li>Live WebSocket feed</li>
              </ul>
            </Reveal>
          </div>
          <TerminalPanel />
        </section>

        <section className="section" aria-labelledby="how-it-works">
          <Reveal>
            <div className="section-head">
              <p className="section-eyebrow">How it works</p>
              <h2 id="how-it-works">THREE STEPS, END TO END</h2>
              <p className="muted">
                Attack, detect, respond — every step runs against the real
                backend, never a recording.
              </p>
            </div>
          </Reveal>
          <div className="pipeline">
            {PIPELINE.map((step, i) => (
              <Fragment key={step.num}>
                <Reveal delay={i * 120}>
                  <div className="pipeline-step">
                    <span className="step-num">{step.num}</span>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </Reveal>
                {i < PIPELINE.length - 1 ? (
                  <div className="pipeline-flow" aria-hidden="true">
                    <span className="flow-dot" />
                  </div>
                ) : null}
              </Fragment>
            ))}
          </div>
        </section>

        <section className="section" aria-labelledby="features">
          <Reveal>
            <div className="section-head">
              <p className="section-eyebrow">What you get</p>
              <h2 id="features">A TRAINING PLATFORM, NOT A SLIDE DECK</h2>
              <p className="muted">
                Every feature below is implemented against the real backend.
              </p>
            </div>
          </Reveal>
          <div className="features-grid">
            {FEATURES.map((feature, i) => (
              <Reveal key={feature.title} delay={(i % 3) * 90}>
                <article className="feature-card">
                  <span className="tag">{feature.tag}</span>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section" aria-labelledby="honest-status">
          <Reveal>
            <div className="section-head">
              <p className="section-eyebrow">Honest status</p>
              <h2 id="honest-status">WHAT IS DONE — AND WHAT IS NOT</h2>
              <p className="muted">
                Stated plainly, with nothing glossed over.
              </p>
            </div>
          </Reveal>
          <div className="status-cards">
            <Reveal delay={0}>
              <article className="status-card">
                <span className="mark ok" aria-hidden="true">
                  ✓
                </span>
                <h3>Implemented</h3>
                <p>
                  JWT auth with roles, flow scoring with explanations, alert
                  triage, scenario library, sandbox control, live WebSocket
                  feed, search/filter and CSV export, model registry, rate
                  limiting.
                </p>
              </article>
            </Reveal>
            <Reveal delay={90}>
              <article className="status-card">
                <span className="mark soon" aria-hidden="true">
                  ○
                </span>
                <h3>Outstanding</h3>
                <p>
                  Docker verification on a machine with Docker, TensorFlow
                  retraining, and CICIDS2017 retraining to replace the
                  synthetic-only model.
                </p>
              </article>
            </Reveal>
            <Reveal delay={180}>
              <article className="status-card">
                <span className="mark no" aria-hidden="true">
                  ✕
                </span>
                <h3>Not implemented</h3>
                <p>
                  SYN flood, brute force and packet injection generators —
                  blocked by a safety flag. They report as unavailable and never
                  generate traffic.
                </p>
              </article>
            </Reveal>
          </div>
        </section>

        <Reveal>
          <section className="cta-band" aria-labelledby="cta">
            <div>
              <h2 id="cta">See the SOC dashboard for yourself</h2>
              <p>
                Open the dashboard to check the live backend status, or read the
                full project status first. When the backend is down, the
                dashboard says so — it never fakes a feed.
              </p>
            </div>
            <div className="hero-actions" style={{ margin: 0 }}>
              <Link href="/dashboard" className="btn">
                Open dashboard
              </Link>
              <Link href="/about" className="btn btn-secondary">
                Read the full status
              </Link>
            </div>
          </section>
        </Reveal>
      </div>
    </main>
  );
}
