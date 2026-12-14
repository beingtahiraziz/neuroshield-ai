// Simulation walkthrough — the five real steps of one training run,
// as DO steps (what to click, what you will see), not theory.
//
// Each step's status is computed from real dashboard state, so the
// walkthrough never pretends a step ran when it did not:
//  - "done" — the state proves the step already happened (sandbox
//    running, attack flows captured, an alert triaged).
//  - "ready" — the backend is up and the step can be done now.
//  - "waiting" — nothing to do yet (e.g. no alerts exist to triage).
//  - "blocked" — the backend is offline, so no step can run; the steps
//    still say what to do once it is hosted.
//
// Honest limits, stated on every step: the SYN flood, brute force and
// packet injection generators are NOT implemented and are labelled
// unavailable; the port scan (and benign traffic) are the ones that run.

import type { Alert, Flow, SandboxStatus, Scenario } from "@/types";

export type SimulationStepStatus = "done" | "ready" | "waiting" | "blocked";

export interface SimulationStep {
  id: number;
  title: string;
  /** Exactly what to click. */
  action: string;
  /** Exactly what you will see when it works. */
  see: string;
  status: SimulationStepStatus;
  statusLabel: string;
  /** Where the step happens. */
  href: string;
  hrefLabel: string;
}

export interface SimulationInput {
  backendOffline: boolean;
  sandbox: SandboxStatus | null;
  scenarios: Scenario[];
  flows: Flow[];
  alerts: Alert[];
}

const STATUS_LABELS: Record<SimulationStepStatus, string> = {
  done: "Done",
  ready: "Ready — do this now",
  waiting: "Waiting — nothing to do yet",
  blocked: "Blocked — backend offline",
};

/** Attack types whose generators were never implemented. Kept as a
 *  project fact (see the homepage honest-status section), used only to
 *  name them when the scenario list itself cannot. */
export const BLOCKED_ATTACK_TYPES = [
  "SYNFlood",
  "BruteForce",
  "PacketInjection",
] as const;

export function availableScenarios(scenarios: Scenario[]): Scenario[] {
  return scenarios.filter((s) => s.available !== false);
}

export function unavailableScenarios(scenarios: Scenario[]): Scenario[] {
  return scenarios.filter((s) => s.available === false);
}

export function getSimulationSteps(input: SimulationInput): SimulationStep[] {
  const { backendOffline, sandbox, scenarios, flows, alerts } = input;
  const available = availableScenarios(scenarios);
  const hasAttackFlows = flows.some((f) => f.verdict === "attack");
  const hasTriagedAlert = alerts.some(
    (a) =>
      a.status === "triaged" ||
      a.status === "resolved" ||
      a.status === "false_positive",
  );

  const step1: SimulationStep = {
    id: 1,
    title: "Start the sandbox",
    action:
      "Open the Sandbox page and press Start sandbox (sign in first — sandbox control needs an operator account).",
    see:
      sandbox?.status === "running"
        ? "The status reads “Sandbox: running” — the isolated range is up."
        : "The status changes to “Sandbox: running” and the detail line names the range.",
    status: backendOffline
      ? "blocked"
      : sandbox?.status === "running"
        ? "done"
        : "ready",
    statusLabel: backendOffline
      ? STATUS_LABELS.blocked
      : sandbox?.status === "running"
        ? STATUS_LABELS.done
        : STATUS_LABELS.ready,
    href: "/dashboard/sandbox",
    hrefLabel: "Go to Sandbox",
  };

  const availableNames =
    available.length > 0 ? available.map((s) => s.name).join(", ") : "PortScan";
  const step2: SimulationStep = {
    id: 2,
    title: "Pick an attack scenario and launch it",
    action:
      `Open the Scenarios page, pick ${availableNames} from the Attack scenario list, ` +
      "set intensity and duration, press Start attack, then press the Confirm button. " +
      "SYN flood, brute force and packet injection are labelled unavailable — their " +
      "generators were never implemented, so they cannot be launched.",
    see: hasAttackFlows
      ? "Attack flows are already arriving — the run worked."
      : "The panel shows “Running: <run id>” and the sandbox starts generating traffic.",
    status: backendOffline
      ? "blocked"
      : hasAttackFlows
        ? "done"
        : scenarios.length === 0 || available.length === 0
          ? "waiting"
          : "ready",
    statusLabel: backendOffline
      ? STATUS_LABELS.blocked
      : hasAttackFlows
        ? STATUS_LABELS.done
        : scenarios.length === 0
          ? "Waiting — no scenarios loaded yet"
          : available.length === 0
            ? "No scenario can run yet"
            : STATUS_LABELS.ready,
    href: "/dashboard/scenarios",
    hrefLabel: "Go to Scenarios",
  };

  const step3: SimulationStep = {
    id: 3,
    title: "Traffic is captured and turned into flow features",
    action:
      "Open the Flows page — no click needed, capture is automatic while the sandbox runs.",
    see:
      flows.length > 0
        ? `${flows.length} flow${flows.length === 1 ? "" : "s"} loaded — each row is one flow with its class, verdict, port and confidence.`
        : "Rows appear one by one: each is one flow CICFlowMeter turned into 78 features.",
    status: backendOffline ? "blocked" : flows.length > 0 ? "done" : "waiting",
    statusLabel: backendOffline
      ? STATUS_LABELS.blocked
      : flows.length > 0
        ? STATUS_LABELS.done
        : STATUS_LABELS.waiting,
    href: "/dashboard/flows",
    hrefLabel: "Go to Flows",
  };

  const step4: SimulationStep = {
    id: 4,
    title: "The neural network scores each flow — watch it live",
    action:
      "Stay on the Flows page and watch the Live verdict feed (sign in to connect it — if the WebSocket is unavailable, the feed polls the API every 2 seconds).",
    see:
      flows.length > 0
        ? "Verdicts are already in — each flow shows attack or benign with a confidence score."
        : "Each new flow appears in the feed with its verdict and confidence the moment it is scored.",
    status: backendOffline ? "blocked" : flows.length > 0 ? "done" : "waiting",
    statusLabel: backendOffline
      ? STATUS_LABELS.blocked
      : flows.length > 0
        ? STATUS_LABELS.done
        : STATUS_LABELS.waiting,
    href: "/dashboard/flows",
    hrefLabel: "Go to Flows",
  };

  const step5: SimulationStep = {
    id: 5,
    title: "Triage the alert",
    action:
      "Open the Alerts page and press Acknowledge or Resolve on an alert. The button stays busy until the API confirms the change — the list only updates after that confirmation.",
    see: hasTriagedAlert
      ? "At least one alert is already acknowledged or resolved."
      : alerts.length > 0
        ? "The alert's status changes to triaged or resolved."
        : "Once the model flags an attack flow, an alert appears here to triage.",
    status: backendOffline
      ? "blocked"
      : hasTriagedAlert
        ? "done"
        : alerts.length > 0
          ? "ready"
          : "waiting",
    statusLabel: backendOffline
      ? STATUS_LABELS.blocked
      : hasTriagedAlert
        ? STATUS_LABELS.done
        : alerts.length > 0
          ? STATUS_LABELS.ready
          : STATUS_LABELS.waiting,
    href: "/dashboard/alerts",
    hrefLabel: "Go to Alerts",
  };

  return [step1, step2, step3, step4, step5];
}
