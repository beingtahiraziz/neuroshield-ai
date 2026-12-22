export type VirtualTarget = {
  name: string;
  role: string;
  exposure: string;
  virtualResponse: string;
};

// These are training profiles. They never change the scored feature vector or
// connect to a real service.
export const VIRTUAL_TARGETS: readonly VirtualTarget[] = [
  { name: "Training web server", role: "Public web content", exposure: "Web requests and reachable services", virtualResponse: "Flag suspicious flow; keep web content available" },
  { name: "Training login service", role: "Identity and sign-in", exposure: "Account access attempts", virtualResponse: "Flag access pattern; protect sign-in path" },
  { name: "Training database", role: "Data storage", exposure: "Service availability and data access", virtualResponse: "Flag suspect flow; isolate the virtual data service" },
  { name: "Training API gateway", role: "Application entry point", exposure: "Request volume and payload integrity", virtualResponse: "Flag anomalous requests; protect downstream services" },
  { name: "Training DNS resolver", role: "Name resolution", exposure: "Resolver availability", virtualResponse: "Flag unusual flow; keep resolution available" },
  { name: "Training mail server", role: "Message delivery", exposure: "Mail service availability and access", virtualResponse: "Flag suspect flow; protect the mail service" },
  { name: "Training file server", role: "Shared files", exposure: "File service access", virtualResponse: "Flag suspect flow; protect shared data" },
  { name: "Training IoT gateway", role: "Device gateway", exposure: "Device service availability", virtualResponse: "Flag anomalous flow; protect device access" },
] as const;

export const VIRTUAL_TARGET_BY_NAME = Object.fromEntries(VIRTUAL_TARGETS.map((item) => [item.name, item])) as Record<string, VirtualTarget>;
