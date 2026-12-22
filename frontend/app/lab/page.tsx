"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, AlertTriangle, ArrowDownToLine, Database, FileUp, Pause, Play, RotateCcw, Shield, Square, Trash2 } from "lucide-react";
import { CLASSES, severityFor, type LabFlow, type TrafficClass } from "@/lib/browserEngine";
import { clearSessions, deleteSession, listSessions, saveSession, type LabAlert, type LabSession } from "@/lib/labStorage";
import { evaluateLabeled } from "@/lib/evaluation";
import AttackTheater from "@/components/lab/AttackTheater";
import { SCENARIO_BY_NAME, TRAINING_SCENARIOS } from "@/lib/trainingScenarios";
import { VIRTUAL_TARGETS } from "@/lib/virtualTargets";

type View = "lab" | "theater" | "traffic" | "analysis" | "alerts" | "history";
type EngineMessage = { type: string; requestId?: number; result?: { features: number[]; classification: TrafficClass; confidence: number; probabilities: number[]; inferenceMs?: number }; results?: Array<{ features: number[]; classification: TrafficClass; confidence: number; probabilities: number[]; inferenceMs?: number; source: string; destination: string; protocol: string; suppliedLabel: string }>; duplicates?: number; message?: string; modelVersion?: string; dataSource?: string };
const SCENARIOS = TRAINING_SCENARIOS.map((item) => item.name);
const TARGETS = VIRTUAL_TARGETS.map((item) => item.name);
const ATTACK_STORIES: Record<TrafficClass, { variants: string[]; attempt: string; response: string }> = {
  BENIGN: { variants: ["Routine page request", "Routine service check"], attempt: "Client requests a permitted service.", response: "Virtual firewall allows the flow to reach the target." },
  PortScan: { variants: ["Service discovery", "Repeated port probing", "Broad port sweep"], attempt: "Client probes the target for reachable services.", response: "Virtual sensor flags reconnaissance and protects the target." },
  SYNFlood: { variants: ["Connection burst", "Sustained SYN pressure", "Distributed pattern"], attempt: "Client attempts to exhaust the target's connection capacity.", response: "Virtual sensor flags the flood before the target." },
  BruteForce: { variants: ["Password guessing", "Repeated login attempts", "Credential stuffing pattern"], attempt: "Client attempts repeated access to the target account.", response: "Virtual sensor flags the login pattern before the target." },
  PacketInjection: { variants: ["Malformed packet", "Unexpected payload", "Protocol anomaly"], attempt: "Client sends altered traffic toward the target service.", response: "Virtual sensor flags the packet anomaly before the target." },
};
const TARGET_SIGNALS: Record<TrafficClass, { label: string; pressure: number; effect: string }> = {
  BENIGN: { label: "Service load", pressure: 18, effect: "Request served normally" },
  PortScan: { label: "Service probes", pressure: 66, effect: "Exposure discovery attempted" },
  SYNFlood: { label: "Connection queue", pressure: 94, effect: "Availability pressure attempted" },
  BruteForce: { label: "Login attempts", pressure: 82, effect: "Account access attempted" },
  PacketInjection: { label: "Packet integrity", pressure: 76, effect: "Altered payload attempted" },
};
const RECOMMENDATIONS: Record<TrafficClass, string> = {
  BENIGN: "No response required. Continue observing.",
  PortScan: "Review exposed services and investigate repeated destination ports.",
  SYNFlood: "Inspect connection rates and apply rate controls in the real network if verified.",
  BruteForce: "Review authentication logs and require stronger account protection.",
  PacketInjection: "Inspect payload integrity and affected application endpoints.",
};

function newSession(source: LabSession["source"], title: string, version: string): LabSession {
  return { id: crypto.randomUUID(), title, createdAt: new Date().toISOString(), source, modelVersion: version, flows: [], alerts: [] };
}

function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildAlert(flow: LabFlow): LabAlert | null {
  if (flow.classification === "BENIGN") return null;
  return { id: crypto.randomUUID(), flowId: flow.id, classification: flow.classification, severity: severityFor(flow.classification), confidence: flow.confidence, status: "new", note: "", timestamp: flow.timestamp };
}

function createFlow(result: NonNullable<EngineMessage["result"]>, sourceKind: LabFlow["sourceKind"], index: number, extras?: { source: string; destination: string; protocol: string; suppliedLabel?: string }): LabFlow {
  return { id: crypto.randomUUID(), timestamp: new Date().toISOString(), source: extras?.source ?? `Virtual client ${index % 3 + 1}`, destination: extras?.destination ?? "Virtual server", protocol: extras?.protocol ?? "Synthetic flow", features: result.features, classification: result.classification, confidence: result.confidence, probabilities: result.probabilities, inferenceMs: result.inferenceMs, sourceKind, suppliedLabel: extras?.suppliedLabel || undefined };
}

export default function LabPage() {
  const router = useRouter();
  const workerRef = useRef<Worker | null>(null);
  const sequenceRef = useRef(0);
  const requestRef = useRef(0);
  const importInput = useRef<HTMLInputElement | null>(null);
  const restoreInput = useRef<HTMLInputElement | null>(null);
  const [view, setView] = useState<View>("lab");
  const [model, setModel] = useState<{ status: "loading" | "ready" | "error"; version: string; source: string }>({ status: "loading", version: "", source: "" });
  const [session, setSession] = useState<LabSession | null>(null);
  const [history, setHistory] = useState<LabSession[]>([]);
  const [scenario, setScenario] = useState("Port scan");
  const [target, setTarget] = useState<(typeof TARGETS)[number]>(TARGETS[0]);
  const targetRef = useRef<(typeof TARGETS)[number]>(TARGETS[0]);
  const [runState, setRunState] = useState<"stopped" | "running" | "paused">("stopped");
  const [speed, setSpeed] = useState(1);
  const [eventLimit, setEventLimit] = useState(20);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [selectedFlow, setSelectedFlow] = useState<string | null>(null);
  const [visualFlow, setVisualFlow] = useState<LabFlow | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("../../src/lib/engine.worker.ts", import.meta.url));
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<EngineMessage>) => {
      const data = event.data;
      if (data.type === "ready") setModel({ status: "ready", version: data.modelVersion ?? "unknown", source: data.dataSource ?? "unknown" });
      if (data.type === "error") { setMessage(data.message ?? "Analysis failed."); setImporting(false); setRunState("stopped"); setModel((old) => old.status === "loading" ? { ...old, status: "error" } : old); }
      if (data.type === "sample" && data.result) {
        const index = sequenceRef.current++;
        const flow = createFlow(data.result, "synthetic replay", index, { source: `Virtual client ${index % 3 + 1}`, destination: targetRef.current, protocol: "Synthetic flow" });
        setVisualFlow(flow);
        const alert = buildAlert(flow);
        setSession((current) => current ? { ...current, flows: [...current.flows, flow], alerts: alert ? [...current.alerts, alert] : current.alerts } : current);
      }
      if (data.type === "imported" && data.results) {
        const flows = data.results.map((result, index) => createFlow(result, "imported", index, result));
        setVisualFlow(flows.at(-1) ?? null);
        setSession((current) => current ? { ...current, flows, alerts: flows.flatMap((flow) => { const alert = buildAlert(flow); return alert ? [alert] : []; }) } : current);
        setImporting(false); setView("analysis"); setMessage(`${flows.length} flows analyzed locally${data.duplicates ? `; ${data.duplicates} duplicate rows skipped` : ""}.`);
      }
    };
    worker.postMessage({ type: "init" });
    setSession(newSession("synthetic replay", "Cyber Lab session", "loading"));
    listSessions().then(setHistory).catch(() => setMessage("Local session storage is unavailable in this browser."));
    try {
      const saved = JSON.parse(localStorage.getItem("neuroshield-lab-preferences") ?? "null");
      if (saved && Number.isInteger(saved.speed) && saved.speed >= 1 && saved.speed <= 5) setSpeed(saved.speed);
      if (saved && Number.isInteger(saved.eventLimit) && saved.eventLimit >= 5 && saved.eventLimit <= 100) setEventLimit(saved.eventLimit);
    } catch { /* keep defaults when storage is unavailable */ }
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    try { localStorage.setItem("neuroshield-lab-preferences", JSON.stringify({ speed, eventLimit })); } catch { /* preferences are optional */ }
  }, [speed, eventLimit]);

  useEffect(() => {
    if (!session || !session.flows.length) return;
    const timer = setTimeout(() => saveSession(session).then(() => listSessions().then(setHistory)).catch(() => setMessage("Could not save the session. Check browser storage space.")), 700);
    return () => clearTimeout(timer);
  }, [session]);

  const tick = useCallback(() => {
    const index = sequenceRef.current;
    if (index >= eventLimit) { setRunState("stopped"); return; }
    const selected = SCENARIO_BY_NAME[scenario] ?? TRAINING_SCENARIOS[0];
    const className = selected.className === "mixed" ? CLASSES[index % CLASSES.length] : selected.className;
    workerRef.current?.postMessage({ type: "sample", scenario: className, index: index + selected.sampleOffset, requestId: ++requestRef.current });
  }, [eventLimit, scenario]);

  useEffect(() => {
    if (runState !== "running" || model.status !== "ready") return;
    const timer = setInterval(tick, 1000 / speed);
    return () => clearInterval(timer);
  }, [runState, model.status, speed, tick]);

  const flows = useMemo(() => session?.flows ?? [], [session]);
  const alerts = useMemo(() => session?.alerts ?? [], [session]);
  const threatCount = flows.filter((flow) => flow.classification !== "BENIGN").length;
  const counts = useMemo(() => Object.fromEntries(CLASSES.map((kind) => [kind, flows.filter((flow) => flow.classification === kind).length])) as Record<TrafficClass, number>, [flows]);
  const visibleFlows = useMemo(() => flows.filter((flow) => (filter === "all" || flow.classification === filter) && [flow.source, flow.destination, flow.classification].some((value) => value.toLowerCase().includes(search.toLowerCase()))).slice(-100).reverse(), [flows, filter, search]);
  const chosenFlow = flows.find((flow) => flow.id === selectedFlow);
  const labeled = flows.filter((flow) => flow.suppliedLabel && CLASSES.includes(flow.suppliedLabel as TrafficClass));
  const correct = labeled.filter((flow) => flow.suppliedLabel === flow.classification).length;
  const evaluation = useMemo(() => evaluateLabeled(flows), [flows]);

  function start(reset = false) {
    if (model.status !== "ready") return;
    if (reset || runState === "stopped") { sequenceRef.current = 0; setVisualFlow(null); setSession(newSession("synthetic replay", `${scenario} replay`, model.version)); }
    setMessage("Synthetic educational replay. No network traffic is sent.");
    setRunState("running");
  }

  async function importFile(file: File) {
    setMessage("");
    if (!/\.(csv|json)$/i.test(file.name)) { setMessage("Choose a CSV or JSON flow file. PCAP parsing is not supported in this browser build."); return; }
    if (file.size > 8_000_000) { setMessage("File limit is 8 MB. Split larger datasets before importing."); return; }
    setRunState("stopped"); setImporting(true);
    try {
      const text = await file.text();
      setSession(newSession("imported", file.name, model.version));
      workerRef.current?.postMessage({ type: "import", text, format: file.name.toLowerCase().endsWith(".json") ? "json" : "csv", requestId: ++requestRef.current });
    } catch { setImporting(false); setMessage("Could not read this file."); }
  }

  function updateAlert(id: string, change: Partial<LabAlert>) {
    setSession((current) => current ? { ...current, alerts: current.alerts.map((alert) => alert.id === id ? { ...alert, ...change } : alert) } : current);
  }

  function exportJson() { if (session) download(`neuroshield-${session.id}.json`, JSON.stringify(session, null, 2), "application/json"); }
  function backupHistory() { download("neuroshield-sessions-backup.json", JSON.stringify({ format: "neuroshield-sessions-v1", sessions: history }, null, 2), "application/json"); }
  async function restoreHistory(file: File) {
    try {
      if (file.size > 10_000_000) throw new Error("Backup exceeds the 10 MB limit.");
      const data: unknown = JSON.parse(await file.text());
      if (!data || typeof data !== "object" || !("format" in data) || data.format !== "neuroshield-sessions-v1" || !("sessions" in data) || !Array.isArray(data.sessions)) throw new Error("This is not a NeuroShield session backup.");
      for (const item of data.sessions) {
        if (!item || typeof item.id !== "string" || !Array.isArray(item.flows) || !Array.isArray(item.alerts) || typeof item.createdAt !== "string" || typeof item.title !== "string") throw new Error("Backup contains an invalid session.");
      }
      for (const item of data.sessions as LabSession[]) await saveSession(item);
      setHistory(await listSessions());
      setMessage(`${data.sessions.length} sessions restored locally.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not restore backup."); }
  }
  function exportCsv() {
    const lines = ["timestamp,source,destination,protocol,classification,confidence,source_kind", ...flows.map((flow) => [flow.timestamp, flow.source, flow.destination, flow.protocol, flow.classification, flow.confidence.toFixed(4), flow.sourceKind].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","))];
    download("neuroshield-analysis.csv", lines.join("\n"), "text/csv");
  }
  async function exportPdf() {
    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF();
    pdf.setFillColor(10, 10, 12); pdf.rect(0, 0, 210, 42, "F");
    pdf.setTextColor(245, 245, 245); pdf.setFontSize(22); pdf.text("NEUROSHIELD AI", 16, 22);
    pdf.setFontSize(10); pdf.text("LOCAL SECURITY ANALYSIS REPORT", 16, 32);
    pdf.setTextColor(35, 35, 38); pdf.setFontSize(14); pdf.text(session?.title ?? "Analysis", 16, 57);
    pdf.setFontSize(10); pdf.text(`Source: ${session?.source ?? "unknown"}  |  Model: ${model.version}`, 16, 66);
    pdf.text(`Flows: ${flows.length}  |  Threat indicators: ${threatCount}  |  Alerts: ${alerts.length}`, 16, 75);
    let y = 90;
    for (const kind of CLASSES) { pdf.text(`${kind}: ${counts[kind]}`, 16, y); y += 8; }
    y += 8; pdf.setFontSize(13); pdf.text("Findings", 16, y); y += 9; pdf.setFontSize(9);
    for (const alert of alerts.slice(0, 35)) {
      if (y > 270) { pdf.addPage(); y = 20; }
      pdf.text(`${alert.classification}  |  ${alert.severity.toUpperCase()}  |  ${(alert.confidence * 100).toFixed(1)}%`, 16, y);
      y += 5; pdf.text(RECOMMENDATIONS[alert.classification as TrafficClass], 16, y, { maxWidth: 175 }); y += 11;
    }
    if (y > 265) { pdf.addPage(); y = 20; }
    pdf.setFontSize(8); pdf.text("Method: 78-feature sklearn MLP exported for local browser inference. Synthetic replay is not real traffic or independent evaluation.", 16, y + 8, { maxWidth: 175 });
    pdf.save("neuroshield-report.pdf");
  }

  const selectedScenario = SCENARIO_BY_NAME[scenario] ?? TRAINING_SCENARIOS[0];
  const theaterClass = visualFlow?.classification ?? (selectedScenario.className === "mixed" ? "BENIGN" : selectedScenario.className);

  return (
    <main className="lab-shell">
      <aside className="lab-sidebar" aria-label="Cyber Lab navigation">
        <div className="lab-wordmark"><Shield size={25} /> <span>NEUROSHIELD <b>AI</b></span></div>
        <p className="lab-side-label">WORKSPACE</p>
        {(["lab", "theater", "traffic", "analysis", "alerts", "history"] as View[]).map((item) => <button key={item} className={`lab-nav-item ${view === item ? "active" : ""}`} onClick={() => setView(item)}>{item === "lab" ? "Cyber Lab" : item === "theater" ? "Attack theater" : item === "traffic" ? "Traffic analysis" : item === "analysis" ? "Results" : item === "alerts" ? `Alerts ${alerts.length ? `(${alerts.length})` : ""}` : "History"}</button>)}
        <div className="lab-side-foot"><span className={`lab-indicator ${model.status}`} /> {model.status === "ready" ? "Local engine ready" : model.status === "loading" ? "Loading local model" : "Model unavailable"}<small>No backend required</small></div>
      </aside>

      <div className="lab-main">
        <header className="lab-topbar"><div><span className="lab-kicker">NEUROSHIELD / BROWSER WORKSPACE</span><h1>{view === "lab" ? "Cyber Lab" : view === "theater" ? "Attack theater" : view === "traffic" ? "Traffic analysis" : view === "analysis" ? "Analysis results" : view === "alerts" ? "Incident queue" : "Session history"}</h1></div><div className="lab-top-actions"><span className="lab-mode">{model.status === "ready" ? `MLP · ${model.source}` : model.status}</span><button className="lab-button lab-button-quiet" onClick={() => router.push("/")}>Website</button></div></header>
        {message ? <div className="lab-notice" role="status">{message}<button aria-label="Dismiss notice" onClick={() => setMessage("")}>×</button></div> : null}

        {view === "lab" ? <>
          <section className="lab-intro"><div><p className="lab-kicker">VIRTUAL NETWORK · LOCAL EXECUTION</p><h2>Explore threats without touching a real network.</h2><p>Replay labeled synthetic flow examples through the bundled neural model. Every device and defensive response here is virtual.</p></div><div className="lab-intro-mark"><Activity size={38} /><span>78 <small>model features</small></span></div></section>
          <div className="lab-layout"><section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">01 / CONTROL</p><h3>Scenario console</h3></div><span className={`lab-state ${runState}`}>{runState}</span></div>
            <label className="lab-field">Scenario<select value={scenario} onChange={(event) => setScenario(event.target.value as typeof scenario)} disabled={runState === "running"}>{SCENARIOS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label className="lab-field">Virtual target<select value={target} onChange={(event) => { const next = event.target.value as typeof target; setTarget(next); targetRef.current = next; }} disabled={runState === "running"}>{TARGETS.map((item) => <option key={item}>{item}</option>)}</select></label>
            <div className="lab-range-grid"><label className="lab-field">Speed <strong>{speed}×</strong><input type="range" min="1" max="5" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} /></label><label className="lab-field">Event volume <strong>{eventLimit}</strong><input type="range" min="5" max="100" step="5" value={eventLimit} onChange={(event) => setEventLimit(Number(event.target.value))} /></label></div>
            <div className="lab-controls"><button className="lab-button" onClick={() => start()} disabled={model.status !== "ready" || runState === "running"}><Play size={16} /> {runState === "paused" ? "Resume" : "Start replay"}</button><button className="lab-button lab-button-quiet" onClick={() => setRunState("paused")} disabled={runState !== "running"}><Pause size={16} /> Pause</button><button className="lab-button lab-button-quiet" onClick={() => setRunState("stopped")} disabled={runState === "stopped"}><Square size={15} /> Stop</button><button className="lab-button lab-button-quiet" onClick={() => { setRunState("stopped"); sequenceRef.current = 0; setVisualFlow(null); setSession(newSession("synthetic replay", `${scenario} replay`, model.version)); }}><RotateCcw size={15} /> Reset</button></div>
            <p className="lab-hint">The replay uses stored educational feature vectors. No packets, scans or login attempts leave this browser.</p>
          </section><section className="lab-panel lab-topology"><div className="lab-panel-head"><div><p className="lab-kicker">02 / TOPOLOGY</p><h3>Virtual environment</h3></div><span className="lab-live-count">{flows.length} flows</span></div><div className="lab-network"><div className="lab-flow-path"><div className="lab-path-track" /><div className="lab-path-nodes"><span>CLIENT</span><span>ROUTER</span><span className="lab-node-red">SENSOR + FIREWALL</span><span className={visualFlow?.classification !== "BENIGN" && visualFlow ? "lab-node-protected" : ""}>TARGET</span></div>{visualFlow ? <span key={visualFlow.id} className={`lab-packet ${visualFlow.classification === "BENIGN" ? "allowed" : "blocked"}`} style={{ animationDuration: `${Math.max(.45, 1.5 / speed)}s` }} aria-hidden="true" /> : null}</div><div className="lab-journey"><div><small>01 / SOURCE</small><strong>{visualFlow ? visualFlow.source : "Waiting for flow"}</strong></div><div><small>02 / MODEL</small><strong>{visualFlow ? `${visualFlow.classification} · ${(visualFlow.confidence * 100).toFixed(1)}%` : "No decision yet"}</strong></div><div><small>03 / VIRTUAL RESPONSE</small><strong>{visualFlow ? visualFlow.classification === "BENIGN" ? "Allowed to target" : "Flagged; target protected" : "Waiting for analysis"}</strong></div></div><div className="lab-story" aria-live="polite"><div><small>ATTACK PATTERN</small><strong>{visualFlow ? scenario === "Mixed activity" ? ATTACK_STORIES[visualFlow.classification].variants[(flows.length - 1) % ATTACK_STORIES[visualFlow.classification].variants.length] : selectedScenario.title : "Awaiting scenario"}</strong><p>{visualFlow ? ATTACK_STORIES[visualFlow.classification].attempt : "Select a scenario, then start the replay."}</p></div><div><small>INTENDED TARGET</small><strong>{visualFlow?.destination ?? target}</strong><p>{visualFlow ? ATTACK_STORIES[visualFlow.classification].response : "The selected target is a virtual training service."}</p></div></div><div className="lab-target-state"><div><small>VIRTUAL TARGET STATE</small><strong>{visualFlow ? TARGET_SIGNALS[visualFlow.classification].effect : "Standing by"}</strong><span>{visualFlow ? visualFlow.classification === "BENIGN" ? "Service available" : "Protected by virtual response" : "No flow analyzed"}</span></div><div className="lab-target-meter"><label>{visualFlow ? TARGET_SIGNALS[visualFlow.classification].label : "Illustrative signal"}</label><div><i style={{ width: `${visualFlow ? TARGET_SIGNALS[visualFlow.classification].pressure : 0}%` }} /></div><small>{visualFlow ? visualFlow.classification === "BENIGN" ? "Illustrative service load" : "Attempted pressure · illustrative" : "Waiting for replay"}</small></div></div></div><p className="lab-hint">Visual training simulation. Each variation replays stored synthetic model features. No real packets, login attempts or firewall actions occur.</p></section></div>
          <section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">03 / LIVE ANALYSIS</p><h3>Model decisions</h3></div><div className="lab-controls"><button className="lab-text-button" onClick={() => setView("theater")}>Watch attack theater →</button><button className="lab-text-button" onClick={() => setView("analysis")}>Open report →</button></div></div><div className="lab-metrics"><div><strong>{flows.length}</strong><span>Analyzed flows</span></div><div><strong>{threatCount}</strong><span>Threat indicators</span></div><div><strong>{alerts.length}</strong><span>Local alerts</span></div><div><strong>{model.status === "ready" ? "Ready" : "—"}</strong><span>Model</span></div></div><div className="lab-feed">{flows.length ? flows.slice(-5).reverse().map((flow) => <div key={flow.id}><span className="lab-mono">{new Date(flow.timestamp).toLocaleTimeString()}</span><strong className={flow.classification === "BENIGN" ? "lab-safe" : "lab-danger"}>{flow.classification}</strong><span>{(flow.confidence * 100).toFixed(1)}% confidence</span></div>) : <p className="lab-empty">Start a replay to see real local model predictions.</p>}</div></section>
          <section className="lab-panel lab-import" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void importFile(file); }}><div><FileUp size={23} /><h3>Analyze your own flow data</h3><p>Drop a CSV or JSON file with all 78 model features. Files stay in this browser.</p></div><input ref={importInput} type="file" accept=".csv,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.target.value = ""; }} /><button className="lab-button lab-button-quiet" disabled={model.status !== "ready" || importing} onClick={() => importInput.current?.click()}>{importing ? "Analyzing…" : "Choose file"}</button></section>
        </> : null}

        {view === "theater" ? <AttackTheater classification={theaterClass} flow={visualFlow} scenario={scenario} scenarios={SCENARIOS} target={target} targets={TARGETS} runState={runState} modelReady={model.status === "ready"} flowCount={flows.length} speed={speed} eventLimit={eventLimit} onSpeed={setSpeed} onEventLimit={setEventLimit} onScenario={(value) => { setScenario(value as typeof scenario); setVisualFlow(null); }} onTarget={(value) => { const next = value as typeof target; setTarget(next); targetRef.current = next; setVisualFlow(null); }} onStart={() => start()} onPause={() => setRunState("paused")} onStop={() => setRunState("stopped")} onReset={() => { setRunState("stopped"); sequenceRef.current = 0; setVisualFlow(null); setSession(newSession("synthetic replay", `${scenario} replay`, model.version)); }} /> : null}
        {view === "traffic" ? <section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">RECORDED IN THIS SESSION</p><h3>Flow explorer</h3></div><span className="lab-live-count">{flows.length} total</span></div><div className="lab-filters"><input aria-label="Search flows" placeholder="Search source, destination or class" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter classification" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All classes</option>{CLASSES.map((kind) => <option key={kind}>{kind}</option>)}</select></div>{flows.length ? <div className="lab-table-wrap"><table className="lab-table"><thead><tr><th>Time</th><th>Source</th><th>Destination</th><th>Class</th><th>Confidence</th><th></th></tr></thead><tbody>{visibleFlows.map((flow) => <tr key={flow.id}><td>{new Date(flow.timestamp).toLocaleTimeString()}</td><td>{flow.source}</td><td>{flow.destination}</td><td>{flow.classification}</td><td>{(flow.confidence * 100).toFixed(1)}%</td><td><button className="lab-text-button" onClick={() => setSelectedFlow(flow.id)}>Inspect</button></td></tr>)}</tbody></table></div> : <p className="lab-empty">No flows yet. Run a scenario or import a dataset.</p>}{flows.length > 100 ? <p className="lab-hint">Showing the newest 100 matching flows.</p> : null}{chosenFlow ? <div className="lab-detail"><button className="lab-text-button" onClick={() => setSelectedFlow(null)}>Close details ×</button><h4>{chosenFlow.classification} · {(chosenFlow.confidence * 100).toFixed(1)}%</h4><p>Source: {chosenFlow.source} → {chosenFlow.destination}</p><p>Evidence: 78 supplied model features; prediction probabilities are computed from the bundled MLP.</p><div className="lab-probabilities">{CLASSES.map((kind, index) => <div key={kind}><span>{kind}</span><div><i style={{ width: `${chosenFlow.probabilities[index] * 100}%` }} /></div><strong>{(chosenFlow.probabilities[index] * 100).toFixed(1)}%</strong></div>)}</div></div> : null}</section> : null}

        {view === "analysis" ? <><section className="lab-intro lab-result-intro"><div><p className="lab-kicker">SECURITY ANALYSIS / {session?.source.toUpperCase()}</p><h2>{flows.length ? (threatCount ? `${threatCount} threat indicators observed.` : "No threat indicators observed.") : "Ready for your first analysis."}</h2><p>{flows.length ? `${flows.length} flow records processed by the bundled ${model.version} MLP. Review the distribution and investigate individual findings below.` : "Run a synthetic scenario or import compatible flow records to generate an evidence-based report."}</p></div></section><section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">CLASSIFICATION</p><h3>Model output distribution</h3></div><span className="lab-live-count">{flows.length} flows</span></div>{flows.length ? <div className="lab-distribution">{CLASSES.map((kind) => <div key={kind}><span>{kind}</span><div><i style={{ width: `${counts[kind] / flows.length * 100}%` }} /></div><strong>{counts[kind]}</strong></div>)}</div> : <p className="lab-empty">No results to chart.</p>}</section><div className="lab-layout"><section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">FINDINGS</p><h3>Priority review</h3></div></div>{threatCount ? CLASSES.filter((kind) => kind !== "BENIGN" && counts[kind] > 0).map((kind) => <div key={kind} className="lab-finding"><AlertTriangle size={16} /><div><strong>{kind} · {severityFor(kind)}</strong><p>{RECOMMENDATIONS[kind]}</p></div><span>{counts[kind]} flows</span></div>) : <p className="lab-empty">No threat findings in this session.</p>}</section><section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">EVALUATION</p><h3>Labeled import check</h3></div></div>{labeled.length ? <><strong className="lab-big-number">{(correct / labeled.length * 100).toFixed(1)}%</strong><p>{correct} of {labeled.length} supplied labels matched the model output.</p><p className="lab-hint">This is an evaluation of the imported file only. Ensure these records were held out from training before interpreting accuracy.</p></> : <p className="lab-empty">Import a labeled dataset to compare predictions. Synthetic replay is not an independent evaluation.</p>}</section></div>{evaluation ? <section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">LABELED DATASET EVALUATION</p><h3>Per-class performance</h3></div><span className="lab-live-count">{evaluation.sampleCount} labeled</span></div><div className="lab-eval-metrics"><div><strong>{(evaluation.accuracy * 100).toFixed(1)}%</strong><span>Accuracy</span></div><div><strong>{(evaluation.macroPrecision * 100).toFixed(1)}%</strong><span>Macro precision</span></div><div><strong>{(evaluation.macroRecall * 100).toFixed(1)}%</strong><span>Macro recall</span></div><div><strong>{(evaluation.macroF1 * 100).toFixed(1)}%</strong><span>Macro F1</span></div></div><div className="lab-table-wrap"><table className="lab-table"><thead><tr><th>Class</th><th>Support</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>{evaluation.classes.filter((item) => item.support > 0).map((item) => <tr key={item.label}><td>{item.label}</td><td>{item.support}</td><td>{(item.precision * 100).toFixed(1)}%</td><td>{(item.recall * 100).toFixed(1)}%</td><td>{(item.f1 * 100).toFixed(1)}%</td></tr>)}</tbody></table></div><details className="lab-eval-details"><summary>Confusion matrix and methodology</summary><p>Rows are supplied labels; columns are model predictions. Metrics are calculated only from this imported dataset and do not establish real-world performance.</p><div className="lab-table-wrap"><table className="lab-table"><thead><tr><th>Actual / predicted</th>{CLASSES.map((kind) => <th key={kind}>{kind}</th>)}</tr></thead><tbody>{CLASSES.map((kind, row) => <tr key={kind}><th>{kind}</th>{evaluation.confusion[row].map((count, col) => <td key={col}>{count}</td>)}</tr>)}</tbody></table></div></details></section> : null}<section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">REPORT ACTIONS</p><h3>Take the analysis with you</h3></div></div><div className="lab-controls"><button className="lab-button" disabled={!flows.length} onClick={() => void exportPdf()}><ArrowDownToLine size={16} /> Export PDF</button><button className="lab-button lab-button-quiet" disabled={!flows.length} onClick={exportCsv}>Export CSV</button><button className="lab-button lab-button-quiet" disabled={!flows.length} onClick={exportJson}>Export JSON</button><button className="lab-button lab-button-quiet" disabled={!flows.length} onClick={() => window.print()}>Print</button></div><p className="lab-hint">Synthetic model training data is not a substitute for real-world validation. No uploaded data is sent to a server.</p></section></> : null}

        {view === "alerts" ? <section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">LOCAL INCIDENT WORKFLOW</p><h3>Investigations</h3></div><span className="lab-live-count">{alerts.length} alerts</span></div>{alerts.length ? alerts.slice().reverse().map((alert) => <article className="lab-alert" key={alert.id}><div><span className={`lab-severity ${alert.severity}`}>{alert.severity}</span><h4>{alert.classification}</h4><p>{RECOMMENDATIONS[alert.classification as TrafficClass]}</p><small>{new Date(alert.timestamp).toLocaleString()} · {(alert.confidence * 100).toFixed(1)}% confidence</small></div><div className="lab-alert-actions"><select aria-label={`Status for ${alert.classification}`} value={alert.status} onChange={(event) => updateAlert(alert.id, { status: event.target.value as LabAlert["status"] })}>{["new", "investigating", "acknowledged", "resolved", "dismissed"].map((value) => <option key={value}>{value}</option>)}</select><textarea aria-label={`Investigation note for ${alert.classification}`} placeholder="Investigation note" value={alert.note} onChange={(event) => updateAlert(alert.id, { note: event.target.value })} /></div></article>) : <p className="lab-empty">No alerts yet. Non-benign model classifications create local alerts automatically.</p>}</section> : null}

        {view === "history" ? <section className="lab-panel"><div className="lab-panel-head"><div><p className="lab-kicker">BROWSER STORAGE</p><h3>Saved sessions</h3></div><div className="lab-controls"><input ref={restoreInput} type="file" accept=".json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void restoreHistory(file); event.target.value = ""; }} /><button className="lab-text-button" onClick={() => restoreInput.current?.click()}>Restore backup</button><button className="lab-text-button" disabled={!history.length} onClick={backupHistory}>Backup JSON</button><button className="lab-text-button" disabled={!history.length} onClick={() => { if (confirm("Delete all locally saved NeuroShield sessions?")) void clearSessions().then(() => setHistory([])); }}><Trash2 size={14} /> Clear all</button></div></div>{history.length ? history.map((item) => <div className="lab-history-row" key={item.id}><Database size={20} /><div><strong>{item.title}</strong><small>{new Date(item.createdAt).toLocaleString()} · {item.flows.length} flows · {item.source}</small></div><button className="lab-text-button" onClick={() => { setRunState("stopped"); setSession(item); setView("analysis"); }}>Restore</button><button className="lab-text-button" aria-label={`Delete ${item.title}`} onClick={() => void deleteSession(item.id).then(() => listSessions().then(setHistory))}><Trash2 size={15} /></button></div>) : <p className="lab-empty">Sessions appear here after analysis. They are stored only in this browser.</p>}</section> : null}
      </div>
    </main>
  );
}
