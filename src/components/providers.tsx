"use client";

import { SessionProvider } from "next-auth/react";
import ThemeProvider from "./theme-provider";
import ClockSync from "./clock-sync";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <ThemeProvider>
        <ClockSync />
        {children}
      </ThemeProvider>
    </SessionProvider>
  );
}
