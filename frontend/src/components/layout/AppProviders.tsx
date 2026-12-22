"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AuthProvider } from "@/store/auth";
import { LiveFeedProvider } from "@/store/live";
import { AppChrome } from "./AppChrome";

export function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname?.startsWith("/lab")) return children;
  return <AuthProvider><LiveFeedProvider><AppChrome>{children}</AppChrome></LiveFeedProvider></AuthProvider>;
}
