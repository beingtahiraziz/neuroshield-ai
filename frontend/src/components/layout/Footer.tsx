import Link from "next/link";

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div>
          <h3>NeuroShield AI</h3>
          <p className="muted">
            Browser-native neural intrusion detection and cybersecurity training.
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
            <Link href="/lab">Cyber Lab</Link>
            <Link href="/docs">Documentation</Link>
            <Link href="/dashboard">Legacy dashboard</Link>
            <Link href="https://github.com/beingtahiraziz/neuroshield-ai">GitHub</Link>
          </nav>
        </div>
      </div>
      <div className="footer-bottom">
        <span>Security Operations Center · Free &amp; open source</span>
        <span>Local analysis · Synthetic scenarios clearly labeled</span>
      </div>
    </footer>
  );
}
