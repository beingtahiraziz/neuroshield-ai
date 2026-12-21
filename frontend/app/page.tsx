// Landing page — dark-navy SOC product page for NeuroShield AI.
//
// Everything stated here is verifiable from the project itself:
// no accuracy numbers, no demo data, no invented results. The live
// backend status is probed at runtime (see BackendStatus) and the
// dashboard states plainly when the backend is not hosted. The hero
// preview panel is a labelled design illustration, not live data.

import Link from "next/link";
import { Fragment } from "react";
import { BackendStatus } from "@/components/landing/BackendStatus";
import { PreviewPanel } from "@/components/landing/PreviewPanel";
import { Reveal } from "@/components/ui/Reveal";

// Every number in the stats strip below is verifiable from the project
// itself: 78 flow features (ml/features/schema_78.json), 5 traffic
// classes (src/constants CLASSES), 1 of 4 attack generators implemented
// (only the port-scan generator exists — the other three are documented
// skeletons behind a safety flag), and synthetic-only model metrics
// (no model metric has been measured on real CICIDS2017 data). Nothing
// here is invented.
const STATS = [
  {
    value: "78",
    label: "Flow features",
    sub: "CICFlowMeter schema — every flow is 78 features.",
  },
  {
    value: "5",
    label: "Traffic classes",
    sub: "BENIGN, PortScan, SYNFlood, BruteForce, PacketInjection.",
  },
  {
    value: "1 of 4",
    label: "Attack generators implemented",
    sub: "Only the port-scan generator is implemented — the other three are not.",
  },
  {
    value: "Synthetic",
    label: "Model metrics",
    sub: "All model metrics are synthetic-only — not measured on real CICIDS2017 data.",
  },
] as const;

const FEATURE_ICONS: Record<string, React.ReactNode> = {
  SANDBOX: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M12 2.5 21 7v10l-9 4.5L3 17V7l9-4.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M3 7l9 4.5L21 7M12 11.5V21"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  ),
  DETECTION: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M16.5 16.5 21 21"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8.5 11h5M11 8.5v5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
  LIVE: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 12h4l3-7 4 14 3-7h4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
  ROLES: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M2.5 20a6.5 6.5 0 0 1 13 0"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M16 8.5h5M18.5 6v5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
  TRIAGE: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M9 11l3 3 8-8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ),
  OPEN: (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 9.5 3.5 12 8 14.5M16 9.5 20.5 12 16 14.5M13.5 6l-3 12"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ),
};

const FEATURES = [
  {
    tag: "SANDBOX",
    tone: "red",
    title: "Isolated attack range",
    text: "A Docker-isolated vulnerable web server on its own internal network. Attacks run only inside it — never against real systems — behind a safety gate that requires the operator to confirm they own the sandbox.",
  },
  {
    tag: "DETECTION",
    tone: "neutral",
    title: "Neural-network classification",
    text: "A scikit-learn MLP — not TensorFlow — turns traffic into 78 CICFlowMeter flow features and classifies each flow as BENIGN, PortScan, SYNFlood, BruteForce or PacketInjection. Every verdict ships with a per-flow explanation of the features behind it.",
  },
  {
    tag: "LIVE",
    tone: "ok",
    title: "Live verdicts, not replays",
    text: "The dashboard polls the API every 2 seconds for new verdicts — WebSocket streaming does not work on this serverless hosting. When the backend is down, the dashboard says so — it never shows invented numbers.",
  },
  {
    tag: "ROLES",
    tone: "neutral",
    title: "Admin, Instructor, Trainee",
    text: "JWT authentication with role-based access control. Attack launches and alert triage are restricted; trainees watch and learn, instructors run the scenarios.",
  },
  {
    tag: "TRIAGE",
    tone: "warn",
    title: "Alert triage built in",
    text: "Alerts can be acknowledged and resolved with notes, searched and filtered, and exported as CSV — the workflow a SOC analyst expects.",
  },
  {
    tag: "OPEN",
    tone: "ok",
    title: "Free and open-source only",
    text: "Docker, FastAPI, PostgreSQL, Scikit-Learn, Next.js — the whole stack is free and open-source. No paid service is required to run it.",
  },
] as const;

const PIPELINE = [
  {
    num: "STEP 01",
    title: "Start the sandbox",
    text: "Open the dashboard, go to Sandbox and press Start sandbox. You will see “Sandbox: running”. The port scan is the scenario that runs; SYN flood, brute force and packet injection are labelled unavailable — their generators were never implemented and generate no traffic.",
  },
  {
    num: "STEP 02",
    title: "Launch the attack",
    text: "Go to Scenarios, pick PortScan, set intensity and duration, press Start attack and confirm. CICFlowMeter turns the captured traffic into 78 flow features and the neural network classifies each flow. The current model trains on labelled synthetic flows; retraining on CICIDS2017 is planned.",
  },
  {
    num: "STEP 03",
    title: "Watch and triage",
    text: "Open Flows and watch verdicts arrive in the feed, then open Alerts and press Acknowledge or Resolve on what the model flagged. Every triage applies only after the API confirms it.",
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
                triage the alerts on the live dashboard.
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
                <li>Polling feed · 2s</li>
              </ul>
            </Reveal>
          </div>
          <PreviewPanel />
        </section>

        <Reveal>
          <div
            className="stat-strip"
            aria-label="Project facts"
            style={{ marginTop: "2rem" }}
          >
            {STATS.map((stat) => (
              <div className="stat-cell" key={stat.label}>
                <strong>{stat.value}</strong>
                <span className="stat-label">{stat.label}</span>
                <span className="stat-sub">{stat.sub}</span>
              </div>
            ))}
          </div>
        </Reveal>

        <section className="section" aria-labelledby="how-it-works">
          <Reveal>
            <div className="section-head">
              <p className="section-eyebrow">How it works</p>
              <h2 id="how-it-works">Three steps, end to end</h2>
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
              <h2 id="features">A training platform, not a slide deck</h2>
              <p className="muted">
                Every feature below is implemented against the real backend.
              </p>
            </div>
          </Reveal>
          <div className="features-grid home-features">
            {FEATURES.map((feature, i) => (
              <Reveal key={feature.title} delay={(i % 3) * 90}>
                <article className="feature-card">
                  <span
                    className={
                      feature.tone === "red"
                        ? "feature-icon"
                        : `feature-icon tone-${feature.tone}`
                    }
                    aria-hidden="true"
                  >
                    {FEATURE_ICONS[feature.tag]}
                  </span>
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
              <h2 id="honest-status">What is done — and what is not</h2>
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
                  triage, scenario library, sandbox control, 2-second polling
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
                  Docker verification on a machine with Docker, and
                  CICIDS2017 retraining to replace the synthetic-only model.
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
              <h2 id="cta">See the dashboard for yourself</h2>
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
