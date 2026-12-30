/**
 * Definisi menu seluruh portal sesuai sitemap (requirements.md Lampiran B).
 *
 * - Item yang halamannya belum dibangun dilayani oleh rute catch-all per portal
 *   (`app/<portal>/[...slug]/page.tsx`) yang merender EmptyState "sedang disiapkan".
 *   Begitu modul fitur membuat `page.tsx` sendiri, rute spesifik itu otomatis menang.
 * - `roles` pada item hanyalah petunjuk tampilan; penegakan akses ada di middleware
 *   dan `lib/authz` (tugas 4).
 *
 * Ikon disimpan sebagai kunci string (bukan komponen) agar data ini dapat dikirim
 * dari Server Component ke Client Component tanpa masalah serialisasi.
 */

import type { Role } from "@/lib/authz/roles";

/** Peran sesuai Req 2.1; sumber kebenaran ada di `lib/authz/roles.ts`. */
export { ROLES, type Role } from "@/lib/authz/roles";

export type PortalKey = "anggota" | "pengurus" | "pembina";

export type NavIconKey =
  | "dasbor"
  | "presensi"
  | "kalender"
  | "tugas"
  | "keaktifan"
  | "sku"
  | "transparansi"
  | "iuran"
  | "desain"
  | "dokumen"
  | "pesan"
  | "profil"
  | "anggota"
  | "rapat"
  | "program"
  | "kinerja"
  | "keuangan"
  | "huminfo"
  | "sekretariat"
  | "admin"
  | "audit"
  | "tidak-aktif"
  | "kegiatan"
  | "persetujuan";

export interface NavLink {
  title: string;
  href: string;
  description?: string;
}

export interface NavItem extends NavLink {
  icon: NavIconKey;
  /** Sub-menu; anak pertama biasanya sama dengan `href` induk. */
  children?: readonly NavLink[];
  /** Peran yang melihat item ini. Kosong = semua peran yang boleh masuk portal. */
  roles?: readonly Role[];
}

export interface NavSection {
  title?: string;
  items: readonly NavItem[];
}

export interface PortalDefinition {
  key: PortalKey;
  title: string;
  shortTitle: string;
  description: string;
  basePath: `/${PortalKey}`;
  /** Peran yang diizinkan masuk portal (Req 2.4). */
  roles: readonly Role[];
  sections: readonly NavSection[];
}

const PENGURUS_ROLES = [
  "Ketua_DR",
  "Pemangku_Adat",
  "Sekretaris",
  "Bendahara",
  "Kepala_Bidang",
  "Staf_Huminfo",
  "Admin_Sistem",
] as const satisfies readonly Role[];

export const portals: Record<PortalKey, PortalDefinition> = {
  anggota: {
    key: "anggota",
    title: "Portal Anggota",
    shortTitle: "Anggota",
    description: "Presensi, tugas, keaktifan, dan transparansi keuangan.",
    basePath: "/anggota",
    roles: ["Anggota", "Kepala_Bidang", "Ketua_Reka_Kerja", "Staf_Huminfo", "Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara"],
    sections: [
      {
        items: [
          { title: "Dasbor", href: "/anggota", icon: "dasbor", description: "Rapat terdekat, tugas, Skor Keaktifan, dan notifikasi." },
          {
            title: "Presensi",
            href: "/anggota/presensi",
            icon: "presensi",
            description: "Pindai QR atau masukkan kode, ajukan izin, dan lihat riwayat presensi.",
            children: [
              { title: "Pindai / Masukkan Kode", href: "/anggota/presensi" },
              { title: "Ajukan Izin", href: "/anggota/presensi/izin" },
              { title: "Riwayat Presensi", href: "/anggota/presensi/riwayat" },
            ],
          },
          { title: "Kalender", href: "/anggota/kalender", icon: "kalender", description: "Kalender rapat dan kegiatan." },
          { title: "Tugas Saya", href: "/anggota/tugas", icon: "tugas", description: "Tugas yang diberikan kepada Anda beserta tenggatnya." },
          { title: "Keaktifan Saya", href: "/anggota/keaktifan", icon: "keaktifan", description: "Skor Keaktifan, rincian komponen, dan tren." },
          { title: "Progres SKU/SKK", href: "/anggota/sku-skk", icon: "sku", description: "Butir SKU dan SKK yang sudah dan belum disahkan." },
        ],
      },
      {
        title: "Keuangan",
        items: [
          { title: "Transparansi Keuangan", href: "/anggota/transparansi", icon: "transparansi", description: "Saldo, grafik cashflow, daftar transaksi, dan bukti." },
          { title: "Iuran Saya", href: "/anggota/iuran", icon: "iuran", description: "Status iuran bulanan dan unggah bukti pembayaran." },
          { title: "Tagihan Saya", href: "/anggota/tagihan", icon: "keuangan", description: "Tagihan dari Bendahara, bayar lewat QRIS, lalu kirim klaim bayar." },
          {
            title: "Pengajuan Dana",
            href: "/anggota/pengajuan-dana",
            icon: "keuangan",
            description: "Ajukan dana kegiatan dan pantau persetujuan Bendahara dan Ketua DR.",
            roles: ["Kepala_Bidang", "Ketua_Reka_Kerja"],
          },
        ],
      },
      {
        title: "Lainnya",
        items: [
          {
            title: "Request Desain",
            href: "/anggota/request-desain",
            icon: "desain",
            description: "Ajukan dan pantau permintaan desain ke Huminfo.",
            roles: ["Kepala_Bidang", "Ketua_Reka_Kerja"],
          },
          { title: "Dokumen", href: "/anggota/dokumen", icon: "dokumen", description: "Dokumen dan arsip sesuai tingkat akses Anda." },
          { title: "Inventaris", href: "/anggota/inventaris", icon: "sekretariat", description: "Katalog perlengkapan racana dan pengajuan peminjaman." },
          { title: "Pesan", href: "/anggota/pesan", icon: "pesan", description: "Percakapan dengan pengurus dan Pembina." },
          { title: "Profil & Notifikasi", href: "/anggota/profil", icon: "profil", description: "Data diri dan pengaturan notifikasi." },
        ],
      },
    ],
  },
  pengurus: {
    key: "pengurus",
    title: "Portal Pengurus",
    shortTitle: "Pengurus",
    description: "Administrasi Dewan Racana per bidang.",
    basePath: "/pengurus",
    roles: PENGURUS_ROLES,
    sections: [
      {
        items: [
          {
            title: "Dasbor Ketua",
            href: "/pengurus",
            icon: "dasbor",
            description: "Kinerja per bidang, anggota tidak aktif, kegiatan berlangsung, ringkasan keuangan, dan LPJ terlambat.",
          },
          { title: "Pesan", href: "/pengurus/pesan", icon: "pesan", description: "Percakapan dengan Pembina dan anggota." },
        ],
      },
      {
        title: "Organisasi",
        items: [
          {
            title: "Anggota",
            href: "/pengurus/anggota",
            icon: "anggota",
            description: "Buku induk anggota dan administrasi keanggotaan.",
            children: [
              { title: "Buku Induk", href: "/pengurus/anggota" },
              { title: "Jenjang", href: "/pengurus/anggota/jenjang" },
              { title: "SKU/SKK", href: "/pengurus/anggota/sku-skk" },
              { title: "Daftar Ulang", href: "/pengurus/anggota/daftar-ulang" },
              { title: "Pendaftar", href: "/pengurus/anggota/pendaftar" },
              { title: "Alumni", href: "/pengurus/anggota/alumni" },
              { title: "Impor/Ekspor CSV", href: "/pengurus/anggota/impor-ekspor" },
              { title: "Buat Akun Anggota", href: "/pengurus/anggota/buat-akun", description: "Kirim undangan akun ke anggota yang belum punya, misalnya setelah impor CSV." },
              { title: "Surat Peringatan", href: "/pengurus/anggota/surat-peringatan" },
            ],
          },
          {
            title: "Rapat",
            href: "/pengurus/rapat",
            icon: "rapat",
            description: "Jadwal rapat, sesi presensi QR, izin, risalah, dan rekap kuorum.",
            children: [
              { title: "Jadwal", href: "/pengurus/rapat" },
              { title: "Sesi Presensi (Layar QR)", href: "/pengurus/rapat/sesi-presensi" },
              { title: "Izin", href: "/pengurus/rapat/izin" },
              { title: "Risalah", href: "/pengurus/rapat/risalah" },
              { title: "Rekap Kuorum", href: "/pengurus/rapat/rekap" },
            ],
          },
          {
            title: "Program Kerja & Kegiatan",
            href: "/pengurus/program",
            icon: "program",
            description: "Program kerja per bidang, Reka Kerja, linimasa kegiatan, delegasi, dan tugas.",
            children: [
              { title: "Program Kerja", href: "/pengurus/program" },
              { title: "Reka Kerja", href: "/pengurus/program/reka-kerja" },
              { title: "Linimasa Kegiatan", href: "/pengurus/program/kegiatan" },
              { title: "Delegasi", href: "/pengurus/program/delegasi" },
              { title: "Tugas", href: "/pengurus/program/tugas" },
            ],
          },
          {
            title: "Kinerja & Keaktifan",
            href: "/pengurus/kinerja",
            icon: "kinerja",
            description: "Peringkat keaktifan, anggota tidak aktif, tindak lanjut pembinaan, dan bobot.",
            children: [
              { title: "Peringkat", href: "/pengurus/kinerja" },
              { title: "Anggota Tidak Aktif", href: "/pengurus/kinerja/tidak-aktif" },
              { title: "Tindak Lanjut Pembinaan", href: "/pengurus/kinerja/pembinaan" },
              { title: "Pengaturan Bobot", href: "/pengurus/kinerja/bobot" },
            ],
          },
        ],
      },
      {
        title: "Bidang & BPH",
        items: [
          {
            title: "Keuangan",
            href: "/pengurus/keuangan",
            icon: "keuangan",
            description: "Transaksi, buku kas, anggaran, pengajuan dana, iuran, tagihan, dan laporan.",
            roles: ["Bendahara", "Ketua_DR", "Admin_Sistem"],
            children: [
              { title: "Transaksi", href: "/pengurus/keuangan" },
              { title: "Buku Kas", href: "/pengurus/keuangan/buku-kas" },
              { title: "Anggaran", href: "/pengurus/keuangan/anggaran" },
              { title: "Pengajuan Dana", href: "/pengurus/keuangan/pengajuan-dana" },
              { title: "Iuran", href: "/pengurus/keuangan/iuran" },
              { title: "Tagihan", href: "/pengurus/keuangan/tagihan" },
              { title: "Laporan", href: "/pengurus/keuangan/laporan" },
            ],
          },
          {
            title: "Huminfo",
            href: "/pengurus/huminfo",
            icon: "huminfo",
            description: "Antrean Request Desain, beban kerja staf, laporan bulanan, dan konten publik.",
            roles: ["Staf_Huminfo", "Kepala_Bidang"],
            children: [
              { title: "Antrean Request Desain", href: "/pengurus/huminfo" },
              { title: "Beban Kerja Staf", href: "/pengurus/huminfo/beban-kerja" },
              { title: "Laporan Bulanan", href: "/pengurus/huminfo/laporan" },
              { title: "Konten Publik", href: "/pengurus/huminfo/konten" },
            ],
          },
          {
            title: "Sekretariat",
            href: "/pengurus/sekretariat",
            icon: "sekretariat",
            description: "Surat masuk/keluar, inventaris, dan peminjaman barang.",
            roles: ["Sekretaris", "Ketua_DR", "Admin_Sistem"],
            children: [
              { title: "Surat Masuk/Keluar", href: "/pengurus/sekretariat" },
              { title: "Inventaris", href: "/pengurus/sekretariat/inventaris" },
              { title: "Peminjaman Barang", href: "/pengurus/sekretariat/peminjaman" },
            ],
          },
          { title: "Dokumen & Arsip", href: "/pengurus/dokumen", icon: "dokumen", description: "Arsip dokumen per periode dan bidang." },
        ],
      },
      {
        title: "Sistem",
        items: [
          {
            title: "Pengaturan Situs",
            href: "/pengurus/situs",
            icon: "huminfo",
            description: "Ubah teks halaman publik, alamat sekretariat, WhatsApp, dan media sosial tanpa bantuan developer.",
            roles: ["Admin_Sistem", "Kepala_Bidang", "Staf_Huminfo"],
          },
          {
            title: "Admin Sistem",
            href: "/pengurus/admin",
            icon: "admin",
            description: "Pengguna & peran, periode, bidang, ambang dan bobot, format nomor surat, media sosial.",
            roles: ["Admin_Sistem"],
            children: [
              { title: "Pengguna & Peran", href: "/pengurus/admin" },
              { title: "Ganti Kepengurusan", href: "/pengurus/admin/ganti-kepengurusan", description: "Serah terima pengurus setiap tahun: susun pengurus baru, periksa, lalu aktifkan atau jadwalkan." },
              { title: "Tentang Peran", href: "/pengurus/admin/peran", description: "Apa saja yang bisa dilakukan setiap Peran dan siapa pemegangnya." },
              { title: "Periode", href: "/pengurus/admin/periode" },
              { title: "Bidang", href: "/pengurus/admin/bidang" },
              { title: "Pendaftaran & Keaktifan", href: "/pengurus/admin/pengaturan" },
              { title: "Format Nomor Surat", href: "/pengurus/admin/nomor-surat" },
              { title: "Media Sosial", href: "/pengurus/admin/media-sosial" },
              { title: "Status Sistem", href: "/pengurus/admin/status", description: "Periksa apakah situs, email, tugas terjadwal, dan penyimpanan berjalan baik." },
              { title: "Cadangan Data", href: "/pengurus/admin/cadangan", description: "Unduh salinan seluruh data dalam satu berkas ZIP." },
            ],
          },
          {
            title: "Log Audit",
            href: "/pengurus/audit",
            icon: "audit",
            description: "Catatan seluruh aksi tulis yang tidak dapat diubah.",
            roles: ["Ketua_DR", "Pemangku_Adat", "Admin_Sistem"],
          },
        ],
      },
    ],
  },
  pembina: {
    key: "pembina",
    title: "Portal Pembina",
    shortTitle: "Pembina",
    description: "Pemantauan dan persetujuan oleh Pembina Gugusdepan.",
    basePath: "/pembina",
    roles: ["Pembina"],
    sections: [
      {
        items: [
          {
            title: "Dasbor Pemantauan",
            href: "/pembina",
            icon: "dasbor",
            description: "Statistik anggota per jenjang, tren kehadiran, dan anggota tidak aktif.",
          },
          {
            title: "Anggota Tidak Aktif",
            href: "/pembina/tidak-aktif",
            icon: "tidak-aktif",
            description: "Kirim pesan, catat pembinaan, dan jadwalkan pertemuan.",
          },
          { title: "Kegiatan Berlangsung", href: "/pembina/kegiatan", icon: "kegiatan", description: "Linimasa laporan Reka Kerja." },
          { title: "Program Kerja", href: "/pembina/program", icon: "program", description: "Progres program kerja per bidang." },
          { title: "Ringkasan Keuangan", href: "/pembina/keuangan", icon: "keuangan", description: "Ringkasan keuangan (baca saja)." },
          {
            title: "Persetujuan",
            href: "/pembina/persetujuan",
            icon: "persetujuan",
            description: "Pemberhentian, rehabilitasi, pelantikan Pandega, dan penghargaan.",
          },
          { title: "Dokumen & Arsip", href: "/pembina/dokumen", icon: "dokumen", description: "Arsip dokumen sesuai tingkat akses Pembina." },
          { title: "Pesan", href: "/pembina/pesan", icon: "pesan", description: "Percakapan dengan anggota dan pengurus." },
          { title: "Log Audit", href: "/pembina/audit", icon: "audit", description: "Catatan aksi tulis (baca saja)." },
        ],
      },
    ],
  },
};

export const portalOrder: readonly PortalKey[] = ["anggota", "pengurus", "pembina"];

/**
 * Path menu yang sudah memiliki `page.tsx` sendiri. Dikecualikan dari `generateStaticParams`
 * rute catch-all agar tidak ada dua rute untuk path yang sama. Tambahkan path saat modul dibangun.
 */
export const builtRoutes: ReadonlySet<string> = new Set([
  // Request Desain Huminfo dan Konten (tugas 18)
  "/pengurus/huminfo",
  "/pengurus/huminfo/beban-kerja",
  "/pengurus/huminfo/laporan",
  "/pengurus/huminfo/konten",
  "/anggota/request-desain",
  // Modul Anggota (tugas 10)
  "/pengurus/anggota",
  "/pengurus/anggota/jenjang",
  "/pengurus/anggota/sku-skk",
  "/pengurus/anggota/daftar-ulang",
  "/pengurus/anggota/pendaftar",
  "/pengurus/anggota/alumni",
  "/pengurus/anggota/impor-ekspor",
  "/pengurus/anggota/surat-peringatan",
  "/anggota/sku-skk",
  "/anggota/profil",
  // Rapat & Presensi (tugas 11)
  "/pengurus/rapat",
  "/pengurus/rapat/sesi-presensi",
  "/pengurus/rapat/izin",
  "/pengurus/rapat/risalah",
  "/pengurus/rapat/rekap",
  "/anggota/presensi",
  "/anggota/presensi/izin",
  "/anggota/presensi/riwayat",
  "/anggota/kalender",
  // Program Kerja, Kegiatan, dan Tugas (tugas 13)
  "/pengurus/program",
  "/pengurus/program/reka-kerja",
  "/pengurus/program/kegiatan",
  "/pengurus/program/delegasi",
  "/pengurus/program/tugas",
  "/anggota/tugas",
  "/pembina/kegiatan",
  // Keaktifan (tugas 14)
  "/pengurus/kinerja",
  "/pengurus/kinerja/tidak-aktif",
  "/pengurus/kinerja/bobot",
  "/anggota/keaktifan",
  // Keuangan dan Transparansi (tugas 15)
  "/pengurus/keuangan",
  "/pengurus/keuangan/buku-kas",
  "/pengurus/keuangan/anggaran",
  "/pengurus/keuangan/pengajuan-dana",
  "/pengurus/keuangan/iuran",
  "/pengurus/keuangan/tagihan",
  "/pengurus/keuangan/laporan",
  "/anggota/transparansi",
  "/anggota/iuran",
  "/anggota/tagihan",
  "/anggota/pengajuan-dana",
  // Dasbor Ketua, Portal Pembina, dan Modul Pesan (tugas 17)
  "/pengurus/kinerja/pembinaan",
  "/pengurus/pesan",
  "/anggota/pesan",
  "/pembina/pesan",
  "/pembina/tidak-aktif",
  "/pembina/program",
  "/pembina/keuangan",
  "/pembina/persetujuan",
  // Dokumen, Surat, Inventaris, dan Log Audit (tugas 19 dan 21)
  "/pengurus/dokumen",
  "/pengurus/sekretariat",
  "/pengurus/sekretariat/inventaris",
  "/pengurus/sekretariat/peminjaman",
  "/pengurus/audit",
  "/anggota/dokumen",
  "/anggota/inventaris",
  "/pembina/dokumen",
  "/pembina/audit",
  // Admin Sistem (tugas 9)
  "/pengurus/admin",
  "/pengurus/admin/periode",
  "/pengurus/admin/bidang",
  "/pengurus/admin/pengaturan",
  "/pengurus/admin/nomor-surat",
  "/pengurus/admin/media-sosial",
  "/pengurus/admin/status",
  "/pengurus/admin/cadangan",
  "/pengurus/admin/ganti-kepengurusan",
  "/pengurus/admin/peran",
  "/pengurus/anggota/buat-akun",
  // Pengaturan Situs (teks dan kontak Portal Publik)
  "/pengurus/situs",
]);

/** Portal yang boleh dibuka untuk kumpulan peran (Req 2.4). */
export function portalsForRoles(roles: readonly Role[]): PortalKey[] {
  const owned = new Set(roles);
  return portalOrder.filter((key) => portals[key].roles.some((r) => owned.has(r)));
}

/** Filter menu sesuai peran (petunjuk tampilan, bukan penegakan akses). */
export function sectionsForRoles(portal: PortalKey, roles: readonly Role[]): NavSection[] {
  const owned = new Set(roles);
  return portals[portal].sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.roles || item.roles.some((r) => owned.has(r))),
    }))
    .filter((section) => section.items.length > 0);
}

/** Semua tautan (induk + anak) sebuah portal, tanpa duplikat. */
export function flattenPortalLinks(portal: PortalKey): (NavLink & { parent?: NavItem; item: NavItem })[] {
  const seen = new Set<string>();
  const out: (NavLink & { parent?: NavItem; item: NavItem })[] = [];
  for (const section of portals[portal].sections) {
    for (const item of section.items) {
      if (!seen.has(item.href)) {
        seen.add(item.href);
        out.push({ title: item.title, href: item.href, description: item.description, item });
      }
      for (const child of item.children ?? []) {
        if (seen.has(child.href)) continue;
        seen.add(child.href);
        out.push({ ...child, description: child.description ?? item.description, parent: item, item });
      }
    }
  }
  return out;
}

/** Cari tautan berdasarkan path persis (untuk halaman placeholder dan breadcrumb). */
export function findPortalLink(portal: PortalKey, pathname: string) {
  return flattenPortalLinks(portal).find((link) => link.href === pathname);
}

/** Item aktif: cocok persis, atau prefiks terpanjang (selain basePath). */
export function isNavActive(href: string, pathname: string, basePath: string): boolean {
  if (href === basePath) return pathname === basePath;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/* ---------- Portal Publik ---------- */

export interface PublicNavItem extends NavLink {
  children?: readonly NavLink[];
}

export const publicNav: readonly PublicNavItem[] = [
  { title: "Beranda", href: "/" },
  {
    title: "Tentang Kami",
    href: "/tentang",
    description: "Sejarah, visi dan misi, lambang dan adat, serta struktur organisasi racana.",
    children: [
      { title: "Sejarah", href: "/tentang/sejarah" },
      { title: "Visi & Misi", href: "/tentang/visi-misi" },
      { title: "Lambang & Adat Racana", href: "/tentang/lambang-adat" },
      { title: "Struktur Organisasi", href: "/tentang/struktur" },
    ],
  },
  { title: "Kegiatan & Berita", href: "/kegiatan", description: "Kabar kegiatan terbaru Pramuka IPB." },
  { title: "Galeri", href: "/galeri", description: "Dokumentasi foto kegiatan racana." },
  { title: "Kontak", href: "/kontak", description: "Kontak dan lokasi sekretariat." },
];

export const publicCta = {
  daftar: { title: "Daftar Tamu Racana", href: "/daftar", description: "Formulir pendaftaran calon anggota (Tamu Racana)." },
  masuk: { title: "Masuk", href: "/login" },
} as const;

export function flattenPublicLinks(): NavLink[] {
  const out: NavLink[] = [];
  for (const item of publicNav) {
    out.push({ title: item.title, href: item.href, description: item.description });
    for (const child of item.children ?? []) out.push({ ...child, description: child.description ?? item.description });
  }
  out.push(publicCta.daftar);
  return out;
}
