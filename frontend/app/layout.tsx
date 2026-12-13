import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import {
  IBM_Plex_Mono,
  Inter,
  JetBrains_Mono,
  Space_Grotesk,
} from "next/font/google";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { AppChrome } from "@/components/layout/AppChrome";

// Typography per the elite design system: Space Grotesk for headings,
// Inter for the interface, JetBrains Mono for technical labels, IBM Plex
// Mono for terminal output. Each font is exposed as a CSS variable that
// tokens.css maps onto --font-display / --font-sans / --font-mono /
// --font-terminal, with system fallbacks if a font cannot be fetched.
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-display-next",
  display: "swap",
});
const inter = Inter({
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
  themeColor: "#08090C",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} ${jetBrainsMono.variable} ${ibmPlexMono.variable}`}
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
