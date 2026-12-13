// Live verdict feed — React context over the WebSocket client.
//
// Connects to WS /ws/live only while a user is signed in (the feed is an
// authenticated endpoint). Keeps the most recent 200 verdict flows, newest
// first. When the backend is down the status is "unavailable" and the UI
// says so — no simulated verdicts are ever generated.

"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LiveFeedClient } from "@/services/ws";
import { normalizeFlow } from "@/services/api";
import type { Flow, LiveConnectionStatus, LiveMessage } from "@/types";
import { useAuth } from "@/store/auth";

const MAX_VERDICTS = 200;

interface LiveFeedContextValue {
  status: LiveConnectionStatus;
  /** Live verdict flows, newest first (max 200). */
  verdicts: Flow[];
  connected: boolean;
}

const LiveFeedContext = createContext<LiveFeedContextValue | null>(null);

export function LiveFeedProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState<LiveConnectionStatus>("idle");
  const [verdicts, setVerdicts] = useState<Flow[]>([]);
  const clientRef = useRef<LiveFeedClient | null>(null);

  useEffect(() => {
    if (loading || !user) return; // Wait for auth; connect only when signed in.
    const client = new LiveFeedClient();
    clientRef.current = client;
    client.connect({
      onMessage: (message: LiveMessage) => {
        if (message.type !== "verdict") return;
        // The backend broadcasts both a `flow` object and the flat
        // verdict fields (flow_id / scored_at / verdict); accept either.
        const raw =
          "flow" in message && message.flow
            ? (message.flow as Record<string, unknown>)
            : (message as unknown as Record<string, unknown>);
        const flow = normalizeFlow(raw);
        if (flow.id)
          setVerdicts((prev) => [flow, ...prev].slice(0, MAX_VERDICTS));
      },
      onStatus: setStatus,
    });
    return () => {
      client.close();
      clientRef.current = null;
      setStatus("idle");
    };
  }, [user, loading]);

  const value = useMemo<LiveFeedContextValue>(
    () => ({ status, verdicts, connected: status === "connected" }),
    [status, verdicts],
  );

  return (
    <LiveFeedContext.Provider value={value}>
      {children}
    </LiveFeedContext.Provider>
  );
}

export function useLiveFeed(): LiveFeedContextValue {
  const ctx = useContext(LiveFeedContext);
  if (!ctx)
    throw new Error("useLiveFeed must be used inside <LiveFeedProvider>");
  return ctx;
}
