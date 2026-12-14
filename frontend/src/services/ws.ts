// WebSocket client for the live verdict feed (WS /ws/live).
//
// - Connects to the FastAPI /ws/live endpoint (derived from
//   NEXT_PUBLIC_API_URL via getWsBaseUrl()).
// - Reconnects with exponential backoff after a drop (max 3 attempts,
//   then reports "unavailable" instead of spinning forever). The cap is
//   deliberately small: /ws/live cannot work on Vercel serverless, so a
//   dead socket must hand over to the REST polling fallback in
//   src/store/live.tsx quickly instead of retrying for a minute.
// - Parses typed LiveMessage values; malformed frames are ignored, never
//   thrown — one bad frame must not kill the feed.
// - No connection is opened automatically: call connect() explicitly
//   (the live-feed store does this only when a user is signed in).

import { getWsBaseUrl } from "@/services/api";
import type { LiveConnectionStatus, LiveMessage } from "@/types";

export interface LiveFeedHandlers {
  onMessage: (message: LiveMessage) => void;
  onStatus?: (status: LiveConnectionStatus) => void;
}

const MAX_RECONNECT_ATTEMPTS = 3;
const BASE_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 30000;

/** Backoff delay for attempt n (0-based): 1s, 2s, 4s … capped at 30s. */
export function reconnectDelayMs(attempt: number): number {
  return Math.min(
    BASE_RECONNECT_DELAY_MS * 2 ** attempt,
    MAX_RECONNECT_DELAY_MS,
  );
}

export class LiveFeedClient {
  private ws: WebSocket | null = null;
  private handlers: LiveFeedHandlers | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByClient = false;
  private status: LiveConnectionStatus = "idle";

  get connectionStatus(): LiveConnectionStatus {
    return this.status;
  }

  get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  private setStatus(next: LiveConnectionStatus): void {
    this.status = next;
    this.handlers?.onStatus?.(next);
  }

  connect(handlers: LiveFeedHandlers, url?: string): void {
    this.close();
    this.handlers = handlers;
    this.closedByClient = false;
    this.reconnectAttempts = 0;
    this.openSocket(url ?? `${getWsBaseUrl()}/ws/live`);
  }

  private openSocket(url: string): void {
    this.setStatus(this.reconnectAttempts > 0 ? "reconnecting" : "connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.scheduleReconnect(url);
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus("connected");
    };

    ws.onmessage = (event: MessageEvent) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(event.data as string) as unknown;
      } catch {
        return; // Ignore one malformed frame; keep the feed alive.
      }
      if (parsed !== null && typeof parsed === "object" && "type" in parsed) {
        this.handlers?.onMessage(parsed as LiveMessage);
      }
    };

    ws.onerror = () => {
      // onclose follows and drives the reconnect; nothing to do here.
    };

    ws.onclose = () => {
      if (this.closedByClient) {
        this.setStatus("closed");
        return;
      }
      this.ws = null;
      this.scheduleReconnect(url);
    };
  }

  private scheduleReconnect(url: string): void {
    if (this.closedByClient) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.setStatus("unavailable");
      return;
    }
    this.setStatus("reconnecting");
    const delay = reconnectDelayMs(this.reconnectAttempts);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => this.openSocket(url), delay);
  }

  /** Send a JSON message to the server (no-op when not connected). */
  send(message: unknown): void {
    if (this.isConnected) {
      this.ws?.send(JSON.stringify(message));
    }
  }

  close(): void {
    this.closedByClient = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      // Detach handlers so close() does not trigger a reconnect.
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    this.setStatus("closed");
  }
}
