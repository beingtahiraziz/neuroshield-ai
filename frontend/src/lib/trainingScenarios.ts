import type { TrafficClass } from "./browserEngine";

export type TrainingScenario = {
  name: string;
  className: TrafficClass | "mixed";
  sampleOffset: number;
  title: string;
  stage: string;
  description: string;
  signal: string;
};

// The variants select different stored examples of an existing trained class.
// They are educational narratives, not additional model output classes.
export const TRAINING_SCENARIOS: readonly TrainingScenario[] = [
  { name: "Normal", className: "BENIGN", sampleOffset: 0, title: "Normal service request", stage: "REQUEST SERVED", description: "A permitted request reaches the training service.", signal: "Service load" },
  { name: "Port scan", className: "PortScan", sampleOffset: 0, title: "Port scan", stage: "SERVICE DISCOVERY", description: "The client probes reachable services on the target.", signal: "Destination port" },
  { name: "Focused service probe", className: "PortScan", sampleOffset: 8, title: "Focused service probe", stage: "TARGETED PROBING", description: "A focused sequence inspects a selected virtual service.", signal: "Destination port" },
  { name: "Port sweep", className: "PortScan", sampleOffset: 16, title: "Port sweep", stage: "BROAD DISCOVERY", description: "A broader reconnaissance pattern surveys the virtual target.", signal: "Destination port" },
  { name: "SYN flood", className: "SYNFlood", sampleOffset: 0, title: "SYN flood", stage: "CONNECTION PRESSURE", description: "A burst of connection attempts presses on service capacity.", signal: "SYN flags" },
  { name: "Connection burst", className: "SYNFlood", sampleOffset: 8, title: "Connection burst", stage: "BURST PRESSURE", description: "The training flow represents a sudden surge in connection requests.", signal: "SYN flags" },
  { name: "Sustained SYN wave", className: "SYNFlood", sampleOffset: 16, title: "Sustained SYN wave", stage: "SUSTAINED PRESSURE", description: "The replay illustrates ongoing pressure against a service queue.", signal: "SYN flags" },
  { name: "Brute force", className: "BruteForce", sampleOffset: 0, title: "Brute force", stage: "LOGIN PRESSURE", description: "Repeated access attempts target a virtual account.", signal: "Forward packets" },
  { name: "Password guessing", className: "BruteForce", sampleOffset: 8, title: "Password guessing", stage: "ACCOUNT GUESSING", description: "The training flow illustrates repeated password guesses.", signal: "Forward packets" },
  { name: "Repeated login attempts", className: "BruteForce", sampleOffset: 16, title: "Repeated login attempts", stage: "AUTHENTICATION PRESSURE", description: "Repeated logins create an access pattern for investigation.", signal: "Forward packets" },
  { name: "Packet injection", className: "PacketInjection", sampleOffset: 0, title: "Packet injection", stage: "PAYLOAD ANOMALY", description: "Altered traffic heads toward a virtual service.", signal: "Average packet size" },
  { name: "Malformed payload", className: "PacketInjection", sampleOffset: 8, title: "Malformed payload", stage: "MALFORMED TRAFFIC", description: "The replay illustrates unexpected payload structure.", signal: "Average packet size" },
  { name: "Protocol anomaly", className: "PacketInjection", sampleOffset: 16, title: "Protocol anomaly", stage: "PROTOCOL DEVIATION", description: "The training flow illustrates traffic outside expected protocol behavior.", signal: "Average packet size" },
  { name: "Mixed activity", className: "mixed", sampleOffset: 0, title: "Mixed activity", stage: "MIXED TRAFFIC", description: "The replay alternates between normal and the four trained attack classes.", signal: "Model decision" },
] as const;

export const SCENARIO_BY_NAME = Object.fromEntries(TRAINING_SCENARIOS.map((item) => [item.name, item])) as Record<string, TrainingScenario>;
