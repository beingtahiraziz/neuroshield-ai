export default function AboutPage() {
  return (
    <main className="page">
      <h1>About NeuroShield AI</h1>
      <p>
        NeuroShield AI is a final-year project (BS Cyber Security) that combines
        a safe, isolated attack sandbox, a neural-network intrusion detector,
        and a live SOC dashboard for cyber warfare training.
      </p>
      <h2>What it does</h2>
      <ul>
        <li>
          Generates red-team traffic (Nmap, Scapy, tcpreplay) inside a Docker
          sandbox only.
        </li>
        <li>
          Extracts flow features with CICFlowMeter and classifies them with a
          neural network. The current model trains on labelled synthetic flows
          (the sklearn MLP fallback — TensorFlow could not be installed in the
          build VM); retraining on CICIDS2017 is planned.
        </li>
        <li>
          Streams verdicts, alerts, and detection metrics to the SOC dashboard
          over FastAPI and WebSocket.
        </li>
        <li>
          Enforces roles — Admin, Instructor, Trainee — with a safety gate on
          every attack launch.
        </li>
      </ul>
      <h2>Stack</h2>
      <p className="muted">
        Docker / Docker Compose · FastAPI + WebSocket · PostgreSQL · TensorFlow
        / Scikit-Learn · Next.js 14 + React + TypeScript. Free, open-source
        tools only.
      </p>
      <h2>Team</h2>
      <p>
        Tahir Aziz and Muhammad Sohail, supervised by Dr. Arif Mehmood, Islamia
        University of Bahawalpur.
      </p>
      <h2>Status</h2>
      <p className="muted">
        Phase 5 integration is complete: JWT auth with roles, flow scoring with
        per-flow explanations, alerts with triage, the scenario library, sandbox
        control, the live WebSocket feed and this dashboard are all implemented
        against the real FastAPI backend. The dashboard shows honest loading,
        empty, and error states — including a “Backend offline” banner — for
        anything that is not live. Outstanding: Docker verification on a machine
        with Docker, TensorFlow retraining, CICIDS2017 retraining, and the three
        blocked attack generators (SYN flood, brute force, packet injection),
        which report as unavailable and never generate traffic.
      </p>
      <h2>Deployment</h2>
      <p className="muted">
        This frontend is deployed on Vercel (see docs/vercel-deployment.md).
        Vercel hosts only the frontend: the FastAPI backend, the Docker sandbox
        and the ML engine run elsewhere, and the dashboard says so — with a
        “Backend offline” banner — whenever the API is unreachable.
      </p>
    </main>
  );
}
