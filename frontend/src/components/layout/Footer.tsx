import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <h3>NeuroShield AI</h3>
          <p className="muted">
            Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training.
          </p>
          <p className="muted">Built with free, open-source tools only.</p>
        </div>
        <div>
          <h3>TEAM</h3>
          <p>Tahir Aziz &amp; Muhammad Sohail</p>
          <p className="muted">Supervisor: Dr. Arif Mehmood</p>
          <p className="muted">
            BS Cyber Security, Islamia University of Bahawalpur
          </p>
        </div>
        <div>
          <h3>PRODUCT</h3>
          <nav aria-label="Footer">
            <Link href="/">Home</Link>
            <Link href="/about">About</Link>
            <Link href="/dashboard">Dashboard</Link>
            <Link href="/login">Sign in</Link>
          </nav>
        </div>
      </div>
      <div className="footer-bottom">
        <span>Security Operations Center · Free &amp; open source</span>
        <span>No demo data — the dashboard says when the backend is down</span>
      </div>
    </footer>
  );
}
