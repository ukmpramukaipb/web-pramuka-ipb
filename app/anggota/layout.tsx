import type { Metadata } from "next";
import { AppShell } from "@/components/patterns/AppShell";
import { NotificationSlot } from "@/components/patterns/NotificationSlot";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: { default: "Portal Anggota", template: "%s · Portal Anggota · Pramuka IPB" } };

export default async function AnggotaLayout({ children }: { children: React.ReactNode }) {
  // Middleware sudah memvalidasi sesi & Peran; ini pertahanan berlapis + sumber data shell.
  const session = await requirePortalUser("anggota");
  return (
    <AppShell portal="anggota" session={session} notificationSlot={<NotificationSlot user={session} />}>
      {children}
    </AppShell>
  );
}
