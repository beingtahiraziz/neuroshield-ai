import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import {
  IBM_Plex_Mono,
  JetBrains_Mono,
  Outfit,
  Space_Grotesk,
} from "next/font/google";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { AppChrome } from "@/components/layout/AppChrome";

// Typography per the redesign brief: Space Grotesk for headings (bigger,
// tighter), Outfit for all body copy, labels, buttons, tables and cards,
// JetBrains Mono ONLY for technical strings (IPs, logs, IDs, metrics)
// and IBM Plex Mono for terminal output. Each font is exposed as a CSS
// variable that tokens.css maps onto --font-display / --font-sans /
// --font-mono / --font-terminal, with system fallbacks if a font cannot
// be fetched.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-next",
  display: "swap",
});
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-next",
  display: "swap",
});
const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono-next",
  display: "swap",
});
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-terminal-next",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NeuroShield AI — Neural-Net Intrusion Detection Sandbox",
  description:
    "Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training: a safe, isolated environment where red-team traffic is generated, classified by a neural network, and watched live on a SOC dashboard.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#000000",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${outfit.variable} ${jetBrainsMono.variable} ${ibmPlexMono.variable}`}
    >
      <body>
        <AuthProvider>
          <LiveFeedProvider>
            <AppChrome>{children}</AppChrome>
          </LiveFeedProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
