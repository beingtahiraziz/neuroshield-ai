// Global network threat map — a dark dotted-grid SVG world map, drawn
// from code (no external map library, no tiles, no network fetch).
//
// Honesty is the point of this panel, so it has two views and states
// both plainly:
//  - World: a stylised dotted outline. Flows carry no location fields,
//    so NO attack origins are plotted — the panel says "No geolocation
//    data available for recorded flows" instead of inventing geography.
//  - Sandbox topology: the real sandbox network 172.30.0.0/24 from
//    sandbox/docker-compose.sandbox.yml — attacker .20, DVWA .10,
//    FTP/SSH .11, capture sharing DVWA's network — with connection
//    lines for the attacks the sandbox can actually run.
//
// Zoom buttons scale the SVG; they change the view, not the data.

"use client";

import { useMemo, useState } from "react";
import { Globe, Minus, Network, Plus } from "lucide-react";

const W = 720;
const H = 360;
const STEP = 16;

/** Continents as ellipses (cx, cy, rx, ry) on the 720×360 canvas.
 *  A coarse stylised outline — enough to read as a world map, never
 *  presented as precise geography. */
const BLOBS: [number, number, number, number][] = [
  [150, 88, 98, 56], // North America
  [258, 44, 26, 16], // Greenland
  [205, 222, 40, 68], // South America
  [356, 78, 36, 30], // Europe
  [372, 172, 46, 64], // Africa
  [482, 84, 112, 54], // Asia
  [522, 176, 48, 20], // SE Asia / Indonesia
  [562, 238, 40, 24], // Australia
];

function inBlob(x: number, y: number): boolean {
  return BLOBS.some(([cx, cy, rx, ry]) => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  });
}

interface SandboxNode {
  id: string;
  label: string;
  ip: string;
  x: number;
  y: number;
  tone: string;
}

const SANDBOX_NODES: SandboxNode[] = [
  { id: "attacker", label: "Attacker", ip: "172.30.0.20", x: 130, y: 180, tone: "#EF4444" },
  { id: "dvwa", label: "DVWA", ip: "172.30.0.10", x: 480, y: 110, tone: "#668BFF" },
  { id: "ftp-ssh", label: "FTP / SSH", ip: "172.30.0.11", x: 480, y: 260, tone: "#38BDF8" },
  { id: "capture", label: "Capture", ip: "shares DVWA network", x: 610, y: 110, tone: "#9299B0" },
];

const SANDBOX_LINKS: [string, string, string][] = [
  ["attacker", "dvwa", "port scan → 80"],
  ["attacker", "ftp-ssh", "brute force → 21/22 · not implemented"],
  ["dvwa", "capture", "traffic capture"],
];

export function ThreatMap() {
  const [view, setView] = useState<"world" | "sandbox">("world");
  const [zoom, setZoom] = useState(1);

  const dots = useMemo(() => {
    const points: [number, number][] = [];
    for (let y = STEP / 2; y < H; y += STEP) {
      for (let x = STEP / 2; x < W; x += STEP) {
        if (inBlob(x, y)) points.push([x, y]);
      }
    }
    return points;
  }, []);

  const nodeById = useMemo(
    () => new Map(SANDBOX_NODES.map((n) => [n.id, n])),
    [],
  );

  const zoomIn = () => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)));
  const zoomOut = () => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)));

  return (
    <div>
      <div className="map-toolbar">
        <button
          type="button"
          className={`map-toggle${view === "world" ? " active" : ""}`}
          aria-pressed={view === "world"}
          onClick={() => setView("world")}
        >
          <Globe size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />
          World
        </button>
        <button
          type="button"
          className={`map-toggle${view === "sandbox" ? " active" : ""}`}
          aria-pressed={view === "sandbox"}
          onClick={() => setView("sandbox")}
        >
          <Network size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />
          Sandbox topology
        </button>
        <span className="map-zoom">
          <button
            type="button"
            className="icon-btn"
            aria-label="Zoom out"
            onClick={zoomOut}
            disabled={zoom <= 1}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Zoom in"
            onClick={zoomIn}
            disabled={zoom >= 2.5}
          >
            <Plus size={16} aria-hidden="true" />
          </button>
        </span>
      </div>

      <div className="map-panel">
        {view === "world" ? (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label="Stylised dotted world map. No attack origins are plotted: no geolocation data is available for recorded flows."
          >
            <g
              transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}
            >
              {dots.map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} fill="#2E3A5E" />
              ))}
            </g>
          </svg>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label="Sandbox network topology: attacker 172.30.0.20, DVWA 172.30.0.10, FTP/SSH 172.30.0.11, capture sharing DVWA's network."
          >
            <g
              transform={`translate(${W / 2} ${H / 2}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}
            >
              {SANDBOX_LINKS.map(([a, b, label]) => {
                const from = nodeById.get(a);
                const to = nodeById.get(b);
                if (!from || !to) return null;
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;
                const dashed = a === "dvwa";
                return (
                  <g key={`${a}-${b}`}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke="#3A4368"
                      strokeWidth={1.5}
                      strokeDasharray={dashed ? "5 4" : undefined}
                    />
                    <text
                      x={midX}
                      y={midY - 8}
                      textAnchor="middle"
                      fill="#9299B0"
                      fontSize={11}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
              {SANDBOX_NODES.map((node) => (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={26}
                    fill="#111426"
                    stroke={node.tone}
                    strokeWidth={1.5}
                  />
                  <text
                    x={node.x}
                    y={node.y - 34}
                    textAnchor="middle"
                    fill="#F1F3FA"
                    fontSize={12}
                    fontWeight={600}
                  >
                    {node.label}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fill="#9299B0"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.ip}
                  </text>
                </g>
              ))}
              <text
                x={W / 2}
                y={H - 12}
                textAnchor="middle"
                fill="#9299B0"
                fontSize={11}
                fontFamily="JetBrains Mono, monospace"
              >
                172.30.0.0/24 · internal only · Docker Compose
              </text>
            </g>
          </svg>
        )}
      </div>

      <p className="map-note">
        {view === "world"
          ? "No geolocation data available for recorded flows — flows carry no location fields, so no attack origins are plotted."
          : "The real sandbox network from docker-compose.sandbox.yml. The sandbox has never run live — this is the defined topology, not a live capture."}
      </p>
    </div>
  );
}
