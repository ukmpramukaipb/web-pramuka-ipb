import type { Metadata } from "next";
import { AppShell } from "@/components/patterns/AppShell";
import { NotificationSlot } from "@/components/patterns/NotificationSlot";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: { default: "Portal Pengurus", template: "%s · Portal Pengurus · Pramuka IPB" } };

export default async function PengurusLayout({ children }: { children: React.ReactNode }) {
  // Middleware sudah memvalidasi sesi & Peran; ini pertahanan berlapis + sumber data shell.
  const session = await requirePortalUser("pengurus");
  return (
    <AppShell portal="pengurus" session={session} notificationSlot={<NotificationSlot user={session} />}>
      {children}
    </AppShell>
  );
}
