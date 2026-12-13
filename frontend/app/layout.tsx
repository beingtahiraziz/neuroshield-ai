import "../src/styles/tokens.css";
import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { Header } from "@/components/layout/Header";

export const metadata: Metadata = {
  title: "NeuroShield AI",
  description:
    "Neural-Net Intrusion Detection Sandbox for Cyber Warfare Training",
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
          </LiveFeedProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
