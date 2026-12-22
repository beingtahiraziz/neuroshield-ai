"use client";

import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Cable, Database, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Reveal } from "@/components/ui/Reveal";
import { Button } from "@/components/ui/Button";
import { useDashboard } from "@/components/dashboard/DashboardProvider";
import { checkPublicIp, getApiBaseUrl, getHealth, getIntegrationStatus, type HealthDoc, type ReputationResult } from "@/services/api";
import { useAuth } from "@/store/auth";
import { EXTERNAL_SERVICES } from "@/lib/externalServices";

const ROUTES = [
  { path: "/api/v1/health", purpose: "Service and model health", access: "Public" },
  { path: "/api/v1/flows", purpose: "Classified network flows", access: "Public" },
  { path: "/api/v1/alerts", purpose: "Incident queue", access: "Public read" },
  { path: "/api/v1/score", purpose: "Recorded model metrics", access: "Public" },
  { path: "/api/v1/scenarios", purpose: "Training scenarios", access: "Sign in" },
  { path: "/api/v1/sandbox/status", purpose: "Isolated range state", access: "Sign in" },
] as const;

export default function ConnectionsPage() {
  const { health, backendOffline, loading } = useDashboard();
  const { user } = useAuth();
  const [checking, setChecking] = useState(false);
  const [checkedHealth, setCheckedHealth] = useState<HealthDoc | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [ipAddress, setIpAddress] = useState("");
  const [result, setResult] = useState<ReputationResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const currentHealth = checkedHealth ?? health;
  const apiBase = getApiBaseUrl();
  const target = apiBase || "Same origin · /api";
  const connected = !backendOffline && currentHealth?.status === "ok";

  useEffect(() => {
    getIntegrationStatus().then((data) => setProviderConfigured(data.abuseipdb.configured)).catch(() => setProviderConfigured(false));
  }, []);

  async function lookupIp() {
    setLookingUp(true);
    setLookupError(null);
    setResult(null);
    try {
      setResult(await checkPublicIp(ipAddress.trim()));
    } catch (error) {
      setLookupError(error instanceof Error ? error.message : "Lookup failed.");
    } finally {
      setLookingUp(false);
    }
  }

  async function checkConnection() {
    setChecking(true);
    setCheckError(null);
    try {
      setCheckedHealth(await getHealth());
    } catch (error) {
      setCheckedHealth(null);
      setCheckError(error instanceof Error ? error.message : "Connection check failed.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <div className="connections-hero">
        <div>
          <span className="scenario-eyebrow"><Cable size={14} aria-hidden="true" /> PLATFORM / INTEGRATIONS</span>
          <h1>Connections</h1>
          <p>See how NeuroShield reaches its own API, verify the live service, and manage supported external integrations from one place.</p>
        </div>
        <span className={`connections-state ${connected ? "is-connected" : ""}`}>
          <span className={`status-dot ${connected ? "live" : backendOffline ? "down" : ""}`} aria-hidden="true" />
          {loading && !checkedHealth ? "Checking platform" : connected ? "Platform connected" : "Platform unavailable"}
        </span>
      </div>

      <div className="connections-grid">
        <Reveal>
          <Card title="Platform API" subtitle="The backend used by every dashboard module" action={<Activity size={18} aria-hidden="true" />}>
            <div className="connection-target"><span>Active target</span><strong className="mono">{target}</strong></div>
            <div className="connection-facts">
              <div><ShieldCheck size={17} aria-hidden="true" /><span>Service</span><strong>{currentHealth?.service ?? "Not reported"}</strong></div>
              <div><Database size={17} aria-hidden="true" /><span>Database</span><strong>{currentHealth?.db?.status ?? "Not reported"}</strong></div>
              <div><Activity size={17} aria-hidden="true" /><span>Model</span><strong>{currentHealth?.model?.artefacts_present ? "Artefact ready" : "Not reported"}</strong></div>
            </div>
            {checkError ? <p className="error-text" role="alert">{checkError}</p> : null}
            <div className="connection-actions">
              <Button variant="secondary" onClick={() => void checkConnection()} disabled={checking}>
                <RefreshCw size={15} aria-hidden="true" /> {checking ? "Checking…" : "Test connection"}
              </Button>
              <span>Checks <code>/api/v1/health</code> without changing configuration.</span>
            </div>
          </Card>
        </Reveal>

        <Reveal delay={60}>
          <Card title="Connection setup" subtitle="Where the active endpoint is configured" action={<KeyRound size={18} aria-hidden="true" />}>
            <div className="connection-setup">
              <div><span>01</span><p><strong>Vercel deployment</strong>Same-origin <code>/api</code> is the default. The Python function and dashboard deploy together.</p></div>
              <div><span>02</span><p><strong>Separate backend</strong>Set <code>NEXT_PUBLIC_API_URL</code> in the deployment environment and rebuild. The backend must allow the dashboard origin.</p></div>
              <div><span>03</span><p><strong>Credentials</strong>Signing keys and admin credentials stay in server environment variables. Do not enter them in a browser form.</p></div>
            </div>
          </Card>
        </Reveal>
      </div>

      <Reveal delay={100}>
        <Card title="API routes" subtitle="Routes implemented by the NeuroShield backend; access varies by role" action={`${ROUTES.length} routes`}>
          <div className="connection-routes">
            {ROUTES.map((route) => (
              <div key={route.path} className="connection-route">
                <code>{route.path}</code><span>{route.purpose}</span><em>{route.access}</em>
              </div>
            ))}
          </div>
        </Card>
      </Reveal>

      <Reveal delay={140}>
        <Card title="Threat intelligence" subtitle="Optional, user initiated public IP reputation" action={providerConfigured ? "Ready" : "Setup required"}>
            <div className="connection-routes">
              {EXTERNAL_SERVICES.map((service) => <div key={service.id} className="connection-route"><strong>{service.name}</strong><span>{service.purpose}</span><a href={service.signupUrl} target="_blank" rel="noreferrer">Provider <ArrowUpRight size={14} aria-hidden="true" /></a></div>)}
            </div>
            <p className="muted">{providerConfigured ? "Server key configured. Each lookup sends the entered public IP to AbuseIPDB." : "Set ABUSEIPDB_API_KEY in the backend environment to enable checks. The key is never sent to the browser."}</p>
            <div className="connection-lookup">
              <label htmlFor="reputation-ip">Public IP address</label>
              <div><input id="reputation-ip" value={ipAddress} onChange={(event) => setIpAddress(event.target.value)} placeholder="8.8.8.8" inputMode="decimal" disabled={!providerConfigured || !user || user.role === "trainee"} /><Button onClick={() => void lookupIp()} disabled={!providerConfigured || !ipAddress.trim() || lookingUp || !user || user.role === "trainee"}>{lookingUp ? "Checking…" : "Check reputation"}</Button></div>
              <small>Staff access only. Private, local, and sandbox IPs are rejected by the backend. A score is context, not a verdict.</small>
            </div>
            {!user || user.role === "trainee" ? <p className="muted">Sign in as an instructor or admin to run a lookup.</p> : null}
            {lookupError ? <p className="error-text" role="alert">{lookupError}</p> : null}
            {result ? <div className="connection-result" aria-live="polite"><strong>{result.ip_address}</strong><span>Abuse confidence: {result.abuse_confidence_score ?? "Not reported"}/100</span><span>Reports (90 days): {result.total_reports ?? "Not reported"}</span><span>Last reported: {result.last_reported_at ?? "Not reported"}</span><span>Country: {result.country_code ?? "Not reported"}</span></div> : null}
        </Card>
      </Reveal>
    </>
  );
}
