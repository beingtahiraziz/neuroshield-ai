// Client-side CSV export of the flows currently loaded in the browser.
// Labelled in the UI as "Export loaded flows (CSV)" — it exports only what
// the page has fetched, never the full backend dataset.

import type { Flow } from "@/types";

const HEADERS = [
  "id",
  "captured_at",
  "src_ip",
  "dst_ip",
  "dst_port",
  "predicted_class",
  "confidence",
  "verdict",
];

function escapeCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function buildFlowCsv(flows: Flow[]): string {
  const lines = [HEADERS.join(",")];
  for (const f of flows) {
    lines.push(
      [
        f.id,
        f.captured_at,
        f.src_ip ?? "",
        f.dst_ip ?? "",
        String(f.dst_port),
        f.predicted_class,
        String(f.confidence),
        f.verdict,
      ]
        .map(escapeCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

/** Trigger a browser download of the given CSV text. */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
