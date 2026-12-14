import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { AppChrome } from "@/components/layout/AppChrome";

// Typography: Outfit for everything — hierarchy comes from weight and
// size, not a second display font. JetBrains Mono ONLY for technical
// strings (IPs, logs, IDs, metrics). Both fonts are SELF-HOSTED
// (variable woff2 files in src/fonts, loaded with next/font/local):
// the Google Fonts fetch in next/font/google failed the CI and Vercel
// builds (TypeError reading the fetched CSS), while a clean local build
// passed — so the build no longer depends on reaching Google Fonts at
// build time. Each font is exposed as a CSS variable that tokens.css
// maps onto --font-sans / --font-mono, with system fallbacks.
const outfit = localFont({
  src: "../src/fonts/Outfit-Variable.woff2",
  variable: "--font-sans-next",
  weight: "100 900",
  display: "swap",
});
const jetBrainsMono = localFont({
  src: "../src/fonts/JetBrainsMono-Variable.woff2",
  variable: "--font-mono-next",
  weight: "100 800",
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
