// Live verdict feed — React context over the WebSocket client, with a
// REST polling fallback.
//
// Tries WS /ws/live first, only while a user is signed in (the feed is
// an authenticated endpoint). /ws/live cannot work on Vercel serverless,
// so when the socket fails or closes and gives up (status "unavailable")
// the feed polls GET /api/v1/flows — and GET /api/v1/alerts — every 2
// seconds instead, merging new rows into the feed the same way. While
// the API is unreachable the status stays "unavailable" and the UI says
// so — no simulated verdicts are ever generated. Keeps the most recent
// 200 verdict flows, newest first.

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
import { listAlerts, listFlows, normalizeFlow } from "@/services/api";
import {
  MAX_VERDICTS,
  POLL_INTERVAL_MS,
  mergeAlerts,
  mergeVerdicts,
} from "@/lib/livePoll";
import type { Alert, Flow, LiveConnectionStatus, LiveMessage } from "@/types";
import { useAuth } from "@/store/auth";

interface LiveFeedContextValue {
  status: LiveConnectionStatus;
  /** Live verdict flows, newest first (max 200). */
  verdicts: Flow[];
  /** Alerts from the polling fallback (empty while on WebSocket). */
  polledAlerts: Alert[];
  connected: boolean;
}

const LiveFeedContext = createContext<LiveFeedContextValue | null>(null);

export function LiveFeedProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const [status, setStatus] = useState<LiveConnectionStatus>("idle");
  const [verdicts, setVerdicts] = useState<Flow[]>([]);
  const [polledAlerts, setPolledAlerts] = useState<Alert[]>([]);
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

  // Polling fallback: once the WebSocket has given up, poll the REST API
  // every 2 seconds. A successful poll flips the status to "polling"; a
  // failed poll leaves it "unavailable", so the UI keeps showing the
  // honest offline state instead of pretending the feed is live.
  useEffect(() => {
    if (loading || !user) return;
    if (status !== "unavailable" && status !== "polling") return;
    let cancelled = false;
    const poll = async () => {
      try {
        const [flows, alerts] = await Promise.all([
          listFlows({ limit: 50 }),
          listAlerts(),
        ]);
        if (cancelled) return;
        setVerdicts((prev) => mergeVerdicts(prev, flows.items));
        setPolledAlerts((prev) => mergeAlerts(prev, alerts));
        setStatus("polling");
      } catch {
        if (!cancelled) setStatus("unavailable");
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [status, user, loading]);

  const value = useMemo<LiveFeedContextValue>(
    () => ({
      status,
      verdicts,
      polledAlerts,
      connected: status === "connected" || status === "polling",
    }),
    [status, verdicts, polledAlerts],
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
