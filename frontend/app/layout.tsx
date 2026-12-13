import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

export const metadata: Metadata = {
  title: "NeuroShield AI — Neural-Net Intrusion Detection Sandbox",
  description:
    "Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training: a safe, isolated environment where red-team traffic is generated, classified by a neural network, and watched live on a SOC dashboard.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#080808",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <LiveFeedProvider>
            <Header />
            {children}
            <Footer />
          </LiveFeedProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
