// Animated SOC-terminal illustration for the hero.
//
// This is a DESIGN ILLUSTRATION, not live data: the rows are abstract
// flow lines (class names + bar lengths only — no counts, no confidence
// scores, no timestamps, no invented metrics). A sweeping scan line and a
// blinking caret give it motion; the caption says plainly that it is an
// illustration. Decorative rows are aria-hidden; the caption is real text.

const ROWS = [
  { label: "BENIGN", tone: "fill-ok", width: "72%" },
  { label: "PortScan", tone: "fill", width: "54%" },
  { label: "BENIGN", tone: "fill-ok", width: "64%" },
  { label: "SYNFlood", tone: "fill", width: "88%" },
  { label: "BENIGN", tone: "fill-ok", width: "46%" },
  { label: "BruteForce", tone: "fill-warn", width: "61%" },
  { label: "PacketInjection", tone: "fill", width: "79%" },
  { label: "BENIGN", tone: "fill-ok", width: "58%" },
] as const;

export function TerminalPanel() {
  return (
    <div
      className="terminal"
      role="img"
      aria-label="Illustration of a SOC live-feed terminal"
    >
      <div className="terminal-bar" aria-hidden="true">
        <span className="dot" />
        <span className="dot" />
        <span className="dot" />
        <span className="terminal-tab active">live-feed</span>
        <span className="terminal-tab">alerts</span>
        <span className="title">soc — live feed</span>
      </div>
      <div className="terminal-body" aria-hidden="true">
        <span className="terminal-scan" />
        {ROWS.map((row, i) => (
          <div
            key={`${row.label}-${i}`}
            className="term-row"
            style={{ animationDelay: `${200 + i * 110}ms` }}
          >
            <span
              className={`badge ${row.label === "BENIGN" ? "badge-benign" : "badge-attack"}`}
            >
              {row.label}
            </span>
            <span className="term-track">
              <span
                className={`term-bar ${row.tone}`}
                style={{ width: row.width }}
              />
            </span>
          </div>
        ))}
        <div className="term-prompt">
          <span className="prompt-sign">$</span>
          <span>neuroshield watch --live</span>
          <span className="term-caret">▊</span>
        </div>
      </div>
      <p className="terminal-caption">
        Illustration — abstract traffic shapes, not live data.
      </p>
    </div>
  );
}
