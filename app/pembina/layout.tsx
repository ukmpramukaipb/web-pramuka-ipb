import type { Metadata } from "next";
import { AppShell } from "@/components/patterns/AppShell";
import { NotificationSlot } from "@/components/patterns/NotificationSlot";
import { requirePortalUser } from "@/lib/authz/session";

export const metadata: Metadata = { title: { default: "Portal Pembina", template: "%s · Portal Pembina · Pramuka IPB" } };

export default async function PembinaLayout({ children }: { children: React.ReactNode }) {
  // Middleware sudah memvalidasi sesi & Peran; ini pertahanan berlapis + sumber data shell.
  const session = await requirePortalUser("pembina");
  return (
    <AppShell portal="pembina" session={session} notificationSlot={<NotificationSlot user={session} />}>
      {children}
    </AppShell>
  );
}
