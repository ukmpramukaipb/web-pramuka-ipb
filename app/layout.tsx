import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { racanaPalette } from "@/lib/design/tokens";
import { siteUrl } from "@/lib/env";

import "./globals.css";

// Self-hosted saat build oleh next/font; font-display: swap.
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-jakarta",
});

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
