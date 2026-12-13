export default function LandingPage() {
  return (
    <main className="page">
      <h1>NeuroShield AI</h1>
      <p>
        Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training — a
        safe, isolated environment where red-team traffic is generated,
        classified by a neural network, and watched live on a SOC dashboard.
      </p>
      <h2>How it works</h2>
      <ul>
        <li>
          <strong>Sandbox:</strong> a Docker-isolated vulnerable web server;
          attacks (port scans, brute force, SYN floods) run only inside it.
        </li>
        <li>
          <strong>Detection:</strong> CICFlowMeter extracts flow features and a
          neural network trained on CICIDS2017 classifies each flow as benign or
          attack.
        </li>
        <li>
          <strong>SOC dashboard:</strong> FastAPI + WebSocket streams live
          verdicts, alerts, and metrics to this dashboard.
        </li>
      </ul>
      <p className="muted">
        Built with free, open-source tools only. No demo data: when the backend
        is unavailable the dashboard says so instead of showing invented
        numbers.
      </p>
      <p>
        <a href="/dashboard">Open dashboard</a> · <a href="/about">About</a> ·{" "}
        <a href="/login">Sign in</a>
      </p>
    </main>
  );
}
