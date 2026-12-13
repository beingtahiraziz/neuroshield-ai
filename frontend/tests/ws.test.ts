// WebSocket reconnect backoff: 1s, 2s, 4s … capped at 30s.

import { describe, expect, it } from "vitest";
import { reconnectDelayMs } from "@/services/ws";

describe("reconnectDelayMs", () => {
  it("doubles each attempt and caps at 30s", () => {
    expect(reconnectDelayMs(0)).toBe(1000);
    expect(reconnectDelayMs(1)).toBe(2000);
    expect(reconnectDelayMs(2)).toBe(4000);
    expect(reconnectDelayMs(4)).toBe(16000);
    expect(reconnectDelayMs(5)).toBe(30000);
    expect(reconnectDelayMs(20)).toBe(30000);
  });
});
