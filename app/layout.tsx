import type { Metadata, Viewport } from "next";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { racanaPalette } from "@/lib/design/tokens";
import { siteUrl } from "@/lib/env";

import { jakarta } from "./fonts/jakarta";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Pramuka IPB — Gerakan Pramuka IPB University",
    template: "%s · Pramuka IPB",
  },
  description:
    "Sistem informasi Racana Surya Tirta Kencana dan Inggita Puspa Kirana, Gugusdepan Pramuka IPB University.",
  // PWA: manifest dari app/manifest.ts, ikon iPhone dari app/apple-icon.png (dibuat scripts/buat-ikon-pwa.mjs).
  applicationName: "Pramuka IPB",
  appleWebApp: { capable: true, title: "Pramuka IPB", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: racanaPalette.anggrek[800],
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={jakarta.variable}>
      <body>
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
        <Toaster />
      </body>
    </html>
  );
}
