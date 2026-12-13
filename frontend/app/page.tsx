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
          attacks run only inside it — port scan is available now, while SYN
          flood, brute force and packet injection are blocked (the generators
          were never implemented) and report as unavailable.
        </li>
        <li>
          <strong>Detection:</strong> CICFlowMeter extracts flow features and a
          neural network classifies each flow as benign or attack. The current
          model trains on labelled synthetic flows; retraining on CICIDS2017 is
          planned.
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
