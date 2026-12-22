"use client";

import { Pause, Play, RotateCcw, Square } from "lucide-react";
import { CLASSES, type LabFlow, type TrafficClass } from "@/lib/browserEngine";
import { SCENARIO_BY_NAME } from "@/lib/trainingScenarios";
import { VIRTUAL_TARGET_BY_NAME } from "@/lib/virtualTargets";

const VISUALS: Record<TrafficClass, { title: string; subtitle: string; stage: string; signal: string; detail: string }> = {
  BENIGN: { title: "Normal service request", subtitle: "A permitted client request reaches the service.", stage: "REQUEST SERVED", signal: "Service load", detail: "The virtual firewall allows a routine flow. The service remains available." },
  PortScan: { title: "Service discovery", subtitle: "A client looks for reachable service ports.", stage: "PORT PROBES", signal: "Probed services", detail: "The virtual sensor identifies the probing pattern before exposing the target." },
  SYNFlood: { title: "Connection flood", subtitle: "A burst of connection requests presses on capacity.", stage: "QUEUE PRESSURE", signal: "Connection queue", detail: "The virtual sensor flags the flood while the target remains protected." },
  BruteForce: { title: "Account access attempts", subtitle: "Repeated logins target an account.", stage: "LOGIN ATTEMPTS", signal: "Failed attempts", detail: "The virtual sensor recognizes the repeated access pattern and flags it." },
  PacketInjection: { title: "Altered packet", subtitle: "Unexpected packet content heads toward a service.", stage: "PAYLOAD ANOMALY", signal: "Integrity signal", detail: "The virtual sensor flags altered traffic before it reaches the target." },
};
const FACTOR_GUIDES: Record<TrafficClass, string> = {
  BENIGN: "These values describe one normal training flow. No single value proves a service is safe.",
  PortScan: "The destination port identifies one service in this flow. The scan decision uses all 78 features, not this port alone.",
  SYNFlood: "SYN flags and packet rate describe connection pressure in the flow. The model uses the full feature vector.",
  BruteForce: "Packet counts and duration describe the flow pattern. Passwords and account logs are not inspected here.",
  PacketInjection: "Packet size and byte counts describe the flow. This replay does not inspect or alter payload bytes.",
};

type Props = {
  classification: TrafficClass;
  flow: LabFlow | null;
  scenario: string;
  scenarios: readonly string[];
  target: string;
  targets: readonly string[];
  runState: "stopped" | "running" | "paused";
  modelReady: boolean;
  flowCount: number;
  speed: number;
  eventLimit: number;
  onSpeed: (value: number) => void;
  onEventLimit: (value: number) => void;
  onScenario: (value: string) => void;
  onTarget: (value: string) => void;
  onStart: () => void;
  onPause: () => void;
  onStop: () => void;
  onReset: () => void;
};

export default function AttackTheater({ classification, flow, scenario, scenarios, target, targets, runState, modelReady, flowCount, speed, eventLimit, onSpeed, onEventLimit, onScenario, onTarget, onStart, onPause, onStop, onReset }: Props) {
  const variant = SCENARIO_BY_NAME[scenario];
  const chosen = variant?.className === classification ? variant : null;
  const visual = { ...VISUALS[classification], ...(chosen ? { title: chosen.title, subtitle: chosen.description, stage: chosen.stage, signal: chosen.signal } : {}) };
  const variantIndex = chosen ? chosen.sampleOffset / 8 : 0;
  const threat = classification !== "BENIGN";
  const profile = VIRTUAL_TARGET_BY_NAME[flow?.destination ?? target] ?? VIRTUAL_TARGET_BY_NAME[targets[0]];
  const evidence = flow ? [
    { label: "Destination port", value: Math.round(flow.features[0]).toLocaleString() },
    { label: "Flow duration", value: `${(flow.features[1] / 1_000_000).toFixed(3)} s` },
    { label: "Forward packets", value: Math.round(flow.features[2]).toLocaleString() },
    { label: "SYN flags", value: Math.round(flow.features[44]).toLocaleString() },
    { label: "Packets / second", value: flow.features[15].toFixed(1) },
    { label: "Average packet size", value: `${flow.features[52].toFixed(0)} B` },
    { label: "Backward packets", value: Math.round(flow.features[3]).toLocaleString() },
    { label: "ACK flags", value: Math.round(flow.features[47]).toLocaleString() },
    { label: "Forward bytes", value: `${Math.round(flow.features[4]).toLocaleString()} B` },
    { label: "Local model inference", value: flow.inferenceMs === undefined ? "—" : `${flow.inferenceMs.toFixed(2)} ms` },
  ] : [];
  return <div className="theater">
    <div className="theater-heading"><div><p className="lab-kicker">INTERACTIVE TRAINING / LOCAL MODEL</p><h2>Watch the attack unfold.</h2><p>Follow a synthetic flow from the virtual client to the sensor and see the modeled effect on a training service.</p></div><span className="theater-badge">NO LIVE NETWORK TRAFFIC</span></div>
    <section className="theater-workspace" aria-label="Attack theater workspace"><div className="theater-console" aria-label="Attack theater controls">
      <label>Scenario<select value={scenario} disabled={runState === "running"} onChange={(event) => onScenario(event.target.value)}>{scenarios.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Virtual target<select value={target} disabled={runState === "running"} onChange={(event) => onTarget(event.target.value)}>{targets.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Replay speed <strong>{speed}×</strong><input type="range" min="1" max="5" value={speed} onChange={(event) => onSpeed(Number(event.target.value))} /></label>
      <label>Flow count <strong>{eventLimit}</strong><input type="range" min="5" max="100" step="5" value={eventLimit} onChange={(event) => onEventLimit(Number(event.target.value))} /></label>
      <div className="theater-actions"><button className="lab-button" disabled={!modelReady || runState === "running"} onClick={onStart}><Play size={15} /> {runState === "paused" ? "Resume" : "Play simulation"}</button><button className="lab-button lab-button-quiet" disabled={runState !== "running"} onClick={onPause}><Pause size={15} /> Pause</button><button className="lab-button lab-button-quiet" disabled={runState === "stopped"} onClick={onStop}><Square size={14} /> Stop</button><button className="lab-button lab-button-quiet" onClick={onReset}><RotateCcw size={15} /> Reset</button></div>
    </div>
    <section className={`theater-stage ${threat ? "is-threat" : "is-benign"}`} aria-label="Virtual attack sequence">
      <div className="theater-stage-top"><span>{visual.stage}</span><span>{flowCount} ANALYZED FLOWS</span><span className={runState === "running" ? "theater-running" : ""}>{runState.toUpperCase()}</span></div>
      <div className="theater-scene">
        <div className="theater-entity attacker"><small>01 / SOURCE</small><div className="theater-entity-icon">A</div><strong>{flow?.source ?? "Virtual client"}</strong><span>Initiates a synthetic flow</span></div>
        <div className="theater-link"><span>FLOW FEATURES</span><i key={`${flow?.id}-first`} className={flow ? "theater-signal moving" : "theater-signal"} style={{ animationDuration: `${Math.max(.5, 1.8 / speed)}s` }} /></div>
        <div className="theater-entity sensor"><small>02 / DETECTION</small><div className="theater-entity-icon">S</div><strong>Model + virtual sensor</strong><span>{flow ? `${classification} · ${(flow.confidence * 100).toFixed(1)}%` : "Awaiting model decision"}</span></div>
        <div className="theater-link defended"><span>{flow ? threat ? "FLAG + PROTECT" : "ALLOW" : "DECISION"}</span><i className={flow ? "theater-shield active" : "theater-shield"} /></div>
        <div className="theater-entity victim"><small>03 / TRAINING TARGET</small><div className="theater-entity-icon">T</div><strong>{flow?.destination ?? target}</strong><span>{profile.role}</span><span className="theater-target-status">{flow ? threat ? "Protected by virtual response" : "Request served" : "Standing by"}</span></div>
      </div>
      <div className={`theater-board class-${classification.toLowerCase()}`}>
      <div className="theater-visual"><div className="theater-visual-copy"><small>{threat ? "WHAT THE ATTACKER TRIES" : "NORMAL TRAFFIC"}</small><h3>{visual.title}</h3><p>{visual.subtitle}</p><p>{visual.detail}</p></div><div className={`theater-pattern pattern-${classification.toLowerCase()} variant-${variantIndex}`} aria-label={`${visual.signal} illustration`}>
        {classification === "PortScan" ? <div className="theater-ports">{[flow ? Math.round(flow.features[0]) : "TARGET",21,22,53,80,443,8080,8443,9000].map((port, index) => <span key={index} className={flow && (index === 0 || (index + variantIndex) % 4 === 0) ? "lit" : ""}>{port}</span>)}</div> : null}
        {classification === "SYNFlood" ? <div className="theater-queue">{Array.from({ length: 12 }, (_, index) => <span key={index} className={flow && index < Math.min(12, Math.max(1, Math.ceil(Math.log10(Math.max(1, flow.features[44])) * 4))) ? "lit" : ""} />)}</div> : null}
        {classification === "BruteForce" ? <div className="theater-logins">{["ACCOUNT", "PASSWORD", "ACCESS"].map((item, index) => <span key={item}><b>{item}</b><i>{flow ? index === 2 ? "DENIED" : "••••••••" : "WAITING"}</i></span>)}</div> : null}
        {classification === "PacketInjection" ? <div className="theater-packets">{["HEADER", "PAYLOAD", "CHECKSUM"].map((item, index) => <span key={item} className={flow && index === 1 ? "lit" : ""}>{item}<b>{flow && index === 1 ? "ALTERED" : "VALID"}</b></span>)}</div> : null}
        {classification === "BENIGN" ? <div className="theater-health"><span>● SERVICE AVAILABLE</span><div><i /></div><strong>Normal request path</strong></div> : null}
        <small>{visual.signal.toUpperCase()} · ILLUSTRATIVE</small>
      </div></div>
      <div className="theater-evidence"><div><small>MEASURED FLOW FACTORS</small><strong>{flow ? `${classification} · ${(flow.confidence * 100).toFixed(1)}% confidence` : "Run a scenario to inspect the feature vector"}</strong><p>{FACTOR_GUIDES[classification]}</p><p>Values come from the replayed synthetic flow. The pressure graphic and defensive response are illustrative.</p></div><div className="theater-evidence-grid">{evidence.map((item) => <div key={item.label}><small>{item.label}</small><strong>{item.value}</strong></div>)}</div></div>
      <div className="theater-outcome"><div><small>VIRTUAL TARGET PROFILE</small><strong>{profile.name}</strong><p>{profile.role} · {profile.exposure}</p></div><div><small>MODEL OUTPUT</small><strong>{flow ? `${classification} · ${(flow.confidence * 100).toFixed(1)}%` : "Awaiting flow"}</strong><p>{flow ? threat ? "Threat pattern flagged" : "Normal traffic allowed" : "Start the replay to analyze a flow."}</p></div><div><small>VIRTUAL OUTCOME</small><strong>{flow ? threat ? "Target protected" : "Request served" : "Standing by"}</strong><p>{flow ? threat ? profile.virtualResponse : "The virtual service remains available." : "No real server is connected."}</p></div></div>
      {flow ? <div className="theater-scores" aria-label="Model class probabilities">{CLASSES.map((item, index) => <div key={item}><span>{item}</span><div><i style={{ width: `${flow.probabilities[index] * 100}%` }} /></div><strong>{(flow.probabilities[index] * 100).toFixed(1)}%</strong></div>)}</div> : null}
      </div>
      <div className="theater-timeline"><div><small>01</small><strong>Select</strong><span>{flow ? "Stored synthetic example" : "Waiting for replay"}</span></div><div><small>02</small><strong>Virtual capture</strong><span>{flow ? "Flow record loaded locally" : "No record yet"}</span></div><div><small>03</small><strong>Extract</strong><span>{flow ? "78 supplied flow features" : "Awaiting flow"}</span></div><div><small>04</small><strong>Classify</strong><span>{flow ? `${classification} · ${flow.inferenceMs?.toFixed(2) ?? "—"} ms` : "Model ready"}</span></div><div><small>05</small><strong>Respond</strong><span>{flow ? threat ? "Virtual target protected" : "Request allowed" : "No decision yet"}</span></div></div>
    </section></section>
    <p className="theater-disclaimer">Educational visualization of stored synthetic flow features. The target, pressure indicators and defensive action are simulated; no server is attacked and no firewall rule is applied.</p>
  </div>;
}
