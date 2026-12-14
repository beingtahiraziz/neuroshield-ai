// Hero preview panel — a plain card showing what the dashboard lists.
//
// This is a DESIGN ILLUSTRATION, not live data: the rows name the five
// traffic classes and say in one line what each one means. No counts,
// no confidence scores, no timestamps, no invented metrics — and no
// terminal chrome. The caption says plainly that it is an illustration.

import { Card } from "@/components/ui/Card";

const ROWS = [
  { label: "BENIGN", text: "Normal traffic, let through." },
  { label: "PortScan", text: "A scan of the sandbox ports." },
  { label: "SYNFlood", text: "Blocked — generator not implemented." },
  { label: "BruteForce", text: "Blocked — generator not implemented." },
  { label: "PacketInjection", text: "Blocked — generator not implemented." },
] as const;

export function PreviewPanel() {
  return (
    <Card
      title="What the dashboard shows"
      subtitle="One row per classified flow — class, verdict, port, confidence"
    >
      <ul className="preview-list">
        {ROWS.map((row) => (
          <li key={row.label} className="preview-row">
            <span
              className={`badge ${row.label === "BENIGN" ? "badge-benign" : "badge-attack"}`}
            >
              {row.label}
            </span>
            <span className="grow">{row.text}</span>
          </li>
        ))}
      </ul>
      <p className="preview-note">Illustration — the classes, not live data.</p>
    </Card>
  );
}
