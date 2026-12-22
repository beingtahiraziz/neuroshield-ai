// App chrome — the global header/footer are shown on the marketing pages
// (home, about, login) and hidden on the dashboard, which has its own app
// shell (sidebar + topbar) instead of the site chrome.

"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";

export function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isDashboard = pathname?.startsWith("/dashboard") || pathname?.startsWith("/lab") || false;
  return (
    <>
      {isDashboard ? null : <Header />}
      {children}
      {isDashboard ? null : <Footer />}
    </>
  );
}
