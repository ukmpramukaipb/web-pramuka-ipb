import type { SessionUser } from "@/lib/authz/types";
import { usesDatabase } from "@/lib/services/mode";
import { notifikasiSaya } from "@/lib/services/notifikasi";
import { NotificationBell } from "./NotificationBell";
import { NotificationCenter } from "./NotificationCenter";

/** Server Component: muat notifikasi awal lalu serahkan ke NotificationCenter (klien). */
export async function NotificationSlot({ user }: { user: SessionUser }) {
  try {
    const initial = await notifikasiSaya(user);
    return <NotificationCenter userId={user.id} initial={initial} realtime={usesDatabase()} />;
  } catch (error) {
    console.error("[notif] gagal memuat notifikasi", error);
    return <NotificationBell />;
  }
}
