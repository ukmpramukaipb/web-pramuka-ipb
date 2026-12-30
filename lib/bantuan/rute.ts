/**
 * Halaman → panduan untuk tombol Bantuan di kepala halaman. Modul ringan tanpa isi panduan agar aman
 * dimuat di peramban. Dicocokkan dengan awalan terpanjang; halaman tanpa pasangan membuka pusat bantuan.
 * Uji `tests/unit/bantuan.test.ts` memastikan setiap slug di sini ada di `PANDUAN`.
 */

export interface RutePanduan {
  awalan: string;
  slug: string;
  judul: string;
}

export const RUTE_PANDUAN: readonly RutePanduan[] = [
  // Portal Anggota
  { awalan: "/anggota/presensi", slug: "presensi-rapat", judul: "Presensi rapat dengan QR atau kode" },
  { awalan: "/anggota/presensi/izin", slug: "mengajukan-izin", judul: "Mengajukan izin tidak hadir rapat" },
  { awalan: "/anggota/kalender", slug: "presensi-rapat", judul: "Presensi rapat dengan QR atau kode" },
  { awalan: "/anggota/tugas", slug: "tugas-dan-keaktifan", judul: "Melihat tugas dan Skor Keaktifan" },
  { awalan: "/anggota/keaktifan", slug: "tugas-dan-keaktifan", judul: "Melihat tugas dan Skor Keaktifan" },
  { awalan: "/anggota/iuran", slug: "bayar-iuran", judul: "Membayar iuran dan mengunggah bukti transfer" },
  { awalan: "/anggota/tagihan", slug: "membayar-tagihan-qris", judul: "Membayar tagihan dengan QRIS" },
  { awalan: "/anggota/transparansi", slug: "transparansi-keuangan", judul: "Melihat transparansi keuangan" },
  { awalan: "/anggota/request-desain", slug: "request-desain", judul: "Mengajukan request desain ke Huminfo" },
  { awalan: "/anggota/profil", slug: "melengkapi-data-diri", judul: "Melengkapi data diri" },
  // Portal Pengurus
  { awalan: "/pengurus/rapat", slug: "membuat-rapat-dan-presensi", judul: "Membuat rapat dan membuka sesi presensi" },
  { awalan: "/pengurus/keuangan", slug: "mencatat-transaksi", judul: "Mencatat transaksi dan melampirkan bukti" },
  { awalan: "/pengurus/keuangan/tagihan", slug: "tagihan-dan-qris", judul: "Membuat tagihan dan memverifikasi pembayaran QRIS" },
  { awalan: "/pengurus/anggota", slug: "mengelola-anggota", judul: "Mengelola anggota dan impor CSV" },
  { awalan: "/pengurus/anggota/pendaftar", slug: "membuka-pendaftaran", judul: "Membuka dan menutup pendaftaran anggota baru" },
  { awalan: "/pengurus/anggota/buat-akun", slug: "menambah-akun", judul: "Menambah akun anggota dan mengirim undangan" },
  { awalan: "/pengurus/admin/pengaturan", slug: "membuka-pendaftaran", judul: "Membuka dan menutup pendaftaran anggota baru" },
  { awalan: "/pengurus/huminfo/konten", slug: "menulis-berita", judul: "Menulis dan menerbitkan berita dari HP" },
  { awalan: "/pengurus/situs", slug: "pengaturan-situs", judul: "Mengubah teks website (Pengaturan Situs)" },
  { awalan: "/pengurus/admin", slug: "menambah-akun", judul: "Menambah akun anggota dan mengirim undangan" },
  { awalan: "/pengurus/admin/periode", slug: "ganti-kepengurusan", judul: "Ganti kepengurusan tahunan" },
  { awalan: "/pengurus/admin/ganti-kepengurusan", slug: "ganti-kepengurusan", judul: "Ganti kepengurusan tahunan" },
  { awalan: "/pengurus/admin/status", slug: "status-sistem", judul: "Memeriksa status sistem" },
  { awalan: "/pengurus/admin/cadangan", slug: "cadangan-data", judul: "Mengunduh cadangan data setiap bulan" },
];

export type PortalBantuan = "anggota" | "pengurus" | "pembina";

/** Portal dari path, atau `null` untuk halaman publik. */
export function portalBantuan(pathname: string): PortalBantuan | null {
  const seg = pathname.split("/")[1];
  return seg === "anggota" || seg === "pengurus" || seg === "pembina" ? seg : null;
}

/** Alamat pusat bantuan untuk portal (atau versi publik). */
export function dasarBantuan(portal: PortalBantuan | null): string {
  return portal ? `/${portal}/bantuan` : "/bantuan";
}

/** Panduan yang cocok untuk sebuah halaman, atau `null`. */
export function panduanUntukRute(pathname: string): RutePanduan | null {
  let terbaik: RutePanduan | null = null;
  for (const r of RUTE_PANDUAN) {
    const cocok = pathname === r.awalan || pathname.startsWith(`${r.awalan}/`);
    if (cocok && (!terbaik || r.awalan.length > terbaik.awalan.length)) terbaik = r;
  }
  return terbaik;
}

/** Tujuan tombol Bantuan di sebuah halaman: panduan yang cocok, atau pusat bantuan portal. */
export function tujuanBantuan(pathname: string): { href: string; judul: string | null } {
  const portal = portalBantuan(pathname);
  const dasar = dasarBantuan(portal);
  const r = panduanUntukRute(pathname);
  return r ? { href: `${dasar}/${r.slug}`, judul: r.judul } : { href: dasar, judul: null };
}
