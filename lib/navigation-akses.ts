/**
 * Penyaring menu menurut izin sungguhan (`lib/authz`), bukan sekadar petunjuk `roles` di `lib/navigation.ts`.
 *
 * Aturan dicocokkan dengan awalan path terpanjang, sama seperti halaman dijaga: tata letak `/pengurus/admin`
 * mensyaratkan `akun.kelola` untuk semua halaman di bawahnya, maka satu aturan awalan mencakup halaman
 * baru yang ditambahkan agen lain tanpa perlu mengubah berkas ini. Item yang tidak punya aturan memakai
 * petunjuk `roles` (perilaku lama).
 *
 * Portal Pengurus memakai mode "kelola": grant `self` diabaikan. Contoh: Staf Huminfo yang juga Anggota
 * punya `anggota.baca` untuk data dirinya sendiri, tetapi tidak perlu melihat menu Buku Induk.
 */

import { type AuthzSubject, can } from "@/lib/authz/can";
import { grantFor, type Permission } from "@/lib/authz/permissions";
import type { Role } from "@/lib/authz/roles";
import { type NavItem, type NavLink, type NavSection, type PortalKey, portals } from "@/lib/navigation";

export interface AturanAkses {
  /** Awalan path. Cocok untuk path itu sendiri dan semua turunannya. */
  awalan: string;
  /** Semua izin ini wajib dimiliki. Daftar kosong = terbuka bagi siapa pun yang boleh masuk portal. */
  izin: readonly Permission[];
  /** Bila diisi, cukup salah satu izin ini (dipakai halaman yang dijaga "A atau B"). */
  salahSatu?: readonly Permission[];
  /** Hanya cocok untuk path yang persis sama (dipakai untuk beranda portal). */
  persis?: boolean;
}

export const ATURAN_AKSES: Record<PortalKey, readonly AturanAkses[]> = {
  pengurus: [
    { awalan: "/pengurus", izin: [], persis: true },
    { awalan: "/pengurus/bantuan", izin: [] },
    { awalan: "/pengurus/pesan", izin: ["pesan.diri"] },
    { awalan: "/pengurus/anggota", izin: ["anggota.baca"] },
    { awalan: "/pengurus/anggota/baru", izin: ["anggota.tulis"] },
    { awalan: "/pengurus/anggota/impor-ekspor", izin: ["anggota.csv"] },
    // lib/services/anggota/akun.ts `bolehBuatAkunAnggota`: Admin Sistem atau Sekretaris.
    { awalan: "/pengurus/anggota/buat-akun", izin: [], salahSatu: ["akun.kelola", "anggota.tulis"] },
    { awalan: "/pengurus/rapat", izin: ["rapat.kelola"] },
    { awalan: "/pengurus/rapat/sesi-presensi", izin: ["presensi.sesi"] },
    { awalan: "/pengurus/rapat/izin", izin: ["presensi.sesi"] },
    { awalan: "/pengurus/program", izin: ["proker.baca"] },
    { awalan: "/pengurus/program/kegiatan/baru", izin: ["proker.kelola"] },
    { awalan: "/pengurus/kinerja", izin: ["keaktifan.baca"] },
    { awalan: "/pengurus/keuangan", izin: ["keuangan.baca"] },
    { awalan: "/pengurus/huminfo", izin: ["desain.kelola"] },
    { awalan: "/pengurus/huminfo/konten", izin: ["konten.kelola"] },
    { awalan: "/pengurus/sekretariat", izin: ["sekretariat.baca"] },
    { awalan: "/pengurus/dokumen", izin: ["dokumen.baca"] },
    { awalan: "/pengurus/situs", izin: ["situs.kelola"] },
    { awalan: "/pengurus/admin", izin: ["akun.kelola"] },
    { awalan: "/pengurus/admin/status", izin: ["akun.kelola", "sistem.status"] },
    { awalan: "/pengurus/admin/cadangan", izin: ["akun.kelola", "sistem.cadangan"] },
    { awalan: "/pengurus/audit", izin: ["audit.baca"] },
  ],
  anggota: [
    { awalan: "/anggota", izin: [], persis: true },
    { awalan: "/anggota/bantuan", izin: [] },
    { awalan: "/anggota/presensi", izin: ["presensi.diri"] },
    { awalan: "/anggota/kalender", izin: ["presensi.diri"] },
    { awalan: "/anggota/tugas", izin: ["tugas.diri"] },
    { awalan: "/anggota/keaktifan", izin: ["keaktifan.diri"] },
    { awalan: "/anggota/sku-skk", izin: ["anggota.baca"] },
    { awalan: "/anggota/transparansi", izin: ["keuangan.transparansi"] },
    { awalan: "/anggota/iuran", izin: ["iuran.diri"] },
    { awalan: "/anggota/tagihan", izin: ["iuran.diri"] },
    { awalan: "/anggota/pengajuan-dana", izin: ["dana.ajukan"] },
    { awalan: "/anggota/request-desain", izin: ["desain.ajukan"] },
    { awalan: "/anggota/dokumen", izin: ["dokumen.baca"] },
    { awalan: "/anggota/inventaris", izin: ["inventaris.pinjam"] },
    { awalan: "/anggota/pesan", izin: ["pesan.diri"] },
    { awalan: "/anggota/profil", izin: ["anggota.baca"] },
  ],
  // Seluruh menu Pembina terbuka bagi Peran Pembina; penjagaan portal sudah cukup.
  pembina: [{ awalan: "/pembina", izin: [] }],
};

/** Subjek izin + Peran: cukup untuk menyaring menu tanpa I/O. */
export type PenggunaMenu = AuthzSubject & { roles: readonly Role[] };

function portalDari(href: string): PortalKey | null {
  for (const key of Object.keys(portals) as PortalKey[]) {
    const base = portals[key].basePath;
    if (href === base || href.startsWith(`${base}/`)) return key;
  }
  return null;
}

function bersihkan(href: string): string {
  const tanpaQuery = href.split(/[?#]/)[0] ?? href;
  return tanpaQuery.length > 1 && tanpaQuery.endsWith("/") ? tanpaQuery.slice(0, -1) : tanpaQuery;
}

/** Aturan yang berlaku untuk sebuah path (awalan terpanjang), atau `null` bila tidak ada aturan. */
export function aturanUntuk(href: string): AturanAkses | null {
  const path = bersihkan(href);
  const portal = portalDari(path);
  if (!portal) return null;
  let terbaik: AturanAkses | null = null;
  for (const aturan of ATURAN_AKSES[portal]) {
    const cocok = aturan.persis ? path === aturan.awalan : path === aturan.awalan || path.startsWith(`${aturan.awalan}/`);
    if (cocok && (!terbaik || aturan.awalan.length > terbaik.awalan.length)) terbaik = aturan;
  }
  return terbaik;
}

/** Izin tanpa grant `self`: apakah pengguna boleh mengelola data orang lain. */
export function bolehKelola(user: AuthzSubject, izin: Permission): boolean {
  return user.assignments.some((a) => {
    const grant = grantFor(izin, a.role);
    return grant !== undefined && grant !== "self" && can({ ...user, assignments: [a] }, izin);
  });
}

function lolos(user: AuthzSubject, portal: PortalKey, aturan: AturanAkses): boolean {
  const cek = portal === "pengurus" ? (p: Permission) => bolehKelola(user, p) : (p: Permission) => can(user, p);
  return aturan.izin.every(cek) && (!aturan.salahSatu?.length || aturan.salahSatu.some(cek));
}

/**
 * Apakah halaman pada `href` dapat dibuka pengguna. Path portal tanpa aturan dianggap boleh
 * (penjagaan portal tetap berlaku di middleware); path di luar portal selalu boleh.
 */
export function bolehBuka(user: PenggunaMenu | null | undefined, href: string): boolean {
  if (!user) return false;
  const path = bersihkan(href);
  const portal = portalDari(path);
  if (!portal) return true;
  if (!portals[portal].roles.some((r) => user.roles.includes(r))) return false;
  const aturan = aturanUntuk(path);
  return aturan ? lolos(user, portal, aturan) : true;
}

function itemTerlihat(user: PenggunaMenu, portal: PortalKey, item: NavItem | NavLink, rolesHint?: readonly Role[]): boolean {
  const aturan = aturanUntuk(item.href);
  if (aturan) return lolos(user, portal, aturan);
  return !rolesHint || rolesHint.some((r) => user.roles.includes(r));
}

/** Judul menu beranda Portal Pengurus: "Dasbor Ketua" hanya untuk Ketua DR. */
export const BERANDA_PENGURUS = {
  title: "Beranda",
  description: "Pekerjaan yang menunggu Anda dan jalan pintas sesuai Peran.",
} as const;

/**
 * Menu portal yang benar-benar bisa dibuka pengguna. Item induk yang tidak bisa dibuka tetapi punya anak
 * yang bisa dibuka tetap tampil, dengan tautan induk diarahkan ke anak pertama yang boleh.
 */
export function sectionsForUser(portal: PortalKey, user: PenggunaMenu): NavSection[] {
  const base = portals[portal].basePath;
  return portals[portal].sections
    .map((section) => {
      const items: NavItem[] = [];
      for (const item of section.items) {
        const children = item.children?.filter((child) => itemTerlihat(user, portal, child, item.roles));
        const induk = itemTerlihat(user, portal, item, item.roles);
        if (!induk && !children?.length) continue;
        let tampil: NavItem = { ...item, children };
        if (!induk && children?.length) tampil = { ...tampil, href: children[0].href };
        if (portal === "pengurus" && item.href === base && !can(user, "dasbor.ketua")) tampil = { ...tampil, ...BERANDA_PENGURUS };
        items.push(tampil);
      }
      return { ...section, items };
    })
    .filter((section) => section.items.length > 0);
}

/** Semua tautan (induk + anak) yang terlihat di menu pengguna, tanpa duplikat. Dipakai uji dan beranda. */
export function tautanTerlihat(portal: PortalKey, user: PenggunaMenu): NavLink[] {
  const seen = new Set<string>();
  const out: NavLink[] = [];
  for (const section of sectionsForUser(portal, user)) {
    for (const item of section.items) {
      for (const link of [item, ...(item.children ?? [])]) {
        if (seen.has(link.href)) continue;
        seen.add(link.href);
        out.push({ title: link.title, href: link.href, description: link.description });
      }
    }
  }
  return out;
}
