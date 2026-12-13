// CSV export: header, row values, and escaping of commas/quotes.

import { describe, expect, it } from "vitest";
import { buildFlowCsv } from "@/lib/csv";
import type { Flow } from "@/types";

describe("buildFlowCsv", () => {
  it("emits only the header for zero flows", () => {
    expect(buildFlowCsv([])).toBe(
      "id,captured_at,src_ip,dst_ip,dst_port,predicted_class,confidence,verdict\r\n",
    );
  });

  it("emits one row per flow with the documented columns", () => {
    const flows: Flow[] = [
      {
        id: "f1",
        captured_at: "2026-12-13T10:00:00Z",
        src_ip: "10.0.0.2",
        dst_ip: "10.0.0.5",
        dst_port: 22,
        predicted_class: "BruteForce",
        confidence: 0.91,
        verdict: "attack",
      },
    ];
    expect(buildFlowCsv(flows)).toBe(
      "id,captured_at,src_ip,dst_ip,dst_port,predicted_class,confidence,verdict\r\n" +
        "f1,2026-12-13T10:00:00Z,10.0.0.2,10.0.0.5,22,BruteForce,0.91,attack\r\n",
    );
  });

  it("quotes cells containing commas or quotes", () => {
    const flows: Flow[] = [
      {
        id: 'f,1"x',
        captured_at: "2026-12-13T10:00:00Z",
        dst_port: 80,
        predicted_class: "BENIGN",
        confidence: 0.5,
        verdict: "benign",
      },
    ];
    expect(buildFlowCsv(flows)).toContain('"f,1""x"');
  });
});
