import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Outfit } from "next/font/google";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { AppChrome } from "@/components/layout/AppChrome";

// Typography: Outfit for everything — hierarchy comes from weight and
// size, not a second display font. JetBrains Mono ONLY for technical
// strings (IPs, logs, IDs, metrics). Each font is exposed as a CSS
// variable that tokens.css maps onto --font-sans / --font-mono, with
// system fallbacks if a font cannot be fetched.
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

export const metadata: Metadata = {
  title: "NeuroShield AI — Neural-Net Intrusion Detection Sandbox",
  description:
    "Neural-net intrusion detection sandbox for cyber warfare training: launch an attack inside an isolated network, watch a neural network classify the traffic, and triage the alerts.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FAFAF9",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${outfit.variable} ${jetBrainsMono.variable}`}>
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
