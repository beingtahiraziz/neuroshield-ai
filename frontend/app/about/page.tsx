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
          neural network trained on CICIDS2017.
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
        Phase 5 — the SOC dashboard frontend is implemented against the FastAPI
        backend. Backend endpoints are being implemented module by module; the
        dashboard shows honest loading, empty, and error states for any endpoint
        that is not live yet.
      </p>
    </main>
  );
}
