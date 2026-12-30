import Link from "next/link";

import { portalsFor } from "@/lib/authz/portals";
import { roleSummary } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import { portals, type PortalKey } from "@/lib/navigation";
import { sectionsForUser } from "@/lib/navigation-akses";

import { BrandMark } from "./BrandMark";
import { MobileNav } from "./MobileNav";
import { NotificationBell } from "./NotificationBell";
import { PenjagaSesi } from "./PenjagaSesi";
import { PortalSwitcher } from "./PortalSwitcher";
import { SidebarNav } from "./SidebarNav";
import { UserMenu } from "./UserMenu";

interface AppShellProps {
  portal: PortalKey;
  /** Pengguna dari `getSessionUser()` — sumber Peran, izin menu, dan pemilih portal. */
  session: Pick<SessionUser, "nama" | "roles" | "demo" | "assignments" | "anggotaId" | "kegiatanIds">;
  /** Slot lonceng notifikasi; bawaan = NotificationBell kosong. */
  notificationSlot?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Kerangka Portal Anggota/Pengurus/Pembina.
 * - Sidebar anggrek-800 (desktop ≥1024px) / Sheet (ponsel).
 * - Topbar putih dengan garis identitas Merah–Putih 4px di tepi atas (signature Racana).
 * - Pemilih portal hanya berisi portal yang diizinkan Peran (Req 2.4, `portalsFor`).
 */
export function AppShell({ portal, session, notificationSlot, children }: AppShellProps) {
  const { roles } = session;
  const user = { nama: session.nama, peran: session.demo ? `${roleSummary(roles)} (demo)` : roleSummary(roles) };
  const def = portals[portal];
  // Menu hanya berisi halaman yang benar-benar bisa dibuka (izin `lib/authz`), bukan sekadar petunjuk Peran.
  const sections = sectionsForUser(portal, session);
  const available = portalsFor(session);
  const profileHref = available.includes("anggota") ? "/anggota/profil" : undefined;
  const helpHref = `${def.basePath}/bantuan`;

  return (
    <div className="min-h-dvh bg-background lg:pl-[264px]">
      {/* Batas idle 30 menit dihitung dari pemakaian sungguhan; layar lama ditutup saat sesi berakhir. */}
      <PenjagaSesi />
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-surface px-4 py-3 text-sm font-semibold text-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-2 focus:ring-ring"
      >
        Lewati ke konten utama
      </a>

      <aside
        aria-label="Sidebar"
        className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex"
      >
        <div className="identity-line pt-1">
          <Link
            href={def.basePath}
            className="flex h-16 items-center px-5 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none focus-visible:ring-inset"
          >
            <BrandMark subtitle={def.title} />
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <SidebarNav sections={sections} basePath={def.basePath} helpHref={helpHref} />
        </div>
        <div className="border-t border-sidebar-border px-5 py-3">
          <p className="truncate text-sm font-semibold">{user.nama}</p>
          <p className="truncate text-xs text-sidebar-muted">{user.peran}</p>
        </div>
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="identity-line sticky top-0 z-20 border-b border-border bg-surface pt-1">
          <div className="flex h-16 items-center gap-2 px-3 sm:px-4 lg:px-8">
            <MobileNav sections={sections} basePath={def.basePath} portalTitle={def.title} helpHref={helpHref} />
            <Link
              href={def.basePath}
              className="flex min-h-11 min-w-0 items-center rounded-md px-1 text-base font-bold tracking-tight text-anggrek-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:hidden"
            >
              <span className="truncate">Pramuka IPB</span>
            </Link>
            <p className="hidden truncate text-sm font-medium text-muted-foreground lg:block">{def.title}</p>
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              <PortalSwitcher current={portal} available={available} />
              {notificationSlot ?? <NotificationBell />}
              <UserMenu user={user} profileHref={profileHref} helpHref={helpHref} />
            </div>
          </div>
        </header>

        <main id="konten" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
