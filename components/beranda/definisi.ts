import {
  Archive,
  BadgeCheck,
  BookUser,
  CalendarPlus,
  CalendarX2,
  ChartNoAxesCombined,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Globe,
  HandCoins,
  Images,
  KeyRound,
  Landmark,
  LifeBuoy,
  ListChecks,
  type LucideIcon,
  MailPlus,
  Megaphone,
  Palette,
  PenLine,
  PieChart,
  QrCode,
  ReceiptText,
  Repeat2,
  ScrollText,
  ShieldAlert,
  Sprout,
  Stethoscope,
  ToggleRight,
  UserPlus,
  UserRoundX,
  Users,
  Wallet,
} from "lucide-react";

import type { Role } from "@/lib/authz/roles";
import { bolehBuka, bolehKelola, type PenggunaMenu } from "@/lib/navigation-akses";

/**
 * Beranda Pengurus per Peran: bagian ("ruang kerja") dan jalan pintas untuk pekerjaan yang paling sering.
 * Modul murni (tanpa I/O) agar mudah diuji. Hitungan "Yang perlu Anda kerjakan" ada di `muat.ts`.
 */

export type KunciRuang = "adat" | "sekretaris" | "bendahara" | "kabid" | "huminfo" | "admin";

export interface JalanPintas {
  judul: string;
  keterangan: string;
  href: string;
  ikon: LucideIcon;
}

export interface RuangKerja {
  kunci: KunciRuang;
  judul: string;
  keterangan: string;
  /** Apakah pengguna memiliki ruang kerja ini. */
  milik: (u: PenggunaMenu) => boolean;
  pintas: readonly JalanPintas[];
}

const punya = (u: PenggunaMenu, r: Role) => u.roles.includes(r);

/** Urutan tampil mengikuti prioritas Peran (lib/authz/roles.ts). */
export const RUANG_KERJA: readonly RuangKerja[] = [
  {
    kunci: "adat",
    judul: "Pemangku Adat",
    keterangan: "Pembinaan anggota, pengesahan kecakapan, dan penegakan Adat Racana.",
    milik: (u) => punya(u, "Pemangku_Adat"),
    pintas: [
      { judul: "Anggota tidak aktif", keterangan: "Siapa yang perlu dibina", href: "/pengurus/kinerja/tidak-aktif", ikon: UserRoundX },
      { judul: "Surat peringatan", keterangan: "Terbitkan atau lihat SP", href: "/pengurus/anggota/surat-peringatan", ikon: ShieldAlert },
      { judul: "Pengesahan SKU/SKK", keterangan: "Sahkan butir kecakapan", href: "/pengurus/anggota/sku-skk", ikon: BadgeCheck },
      { judul: "Jadwalkan rapat", keterangan: "Undangan terkirim otomatis", href: "/pengurus/rapat/baru", ikon: CalendarPlus },
      { judul: "Buku induk", keterangan: "Data seluruh anggota", href: "/pengurus/anggota", ikon: Users },
      { judul: "Log audit", keterangan: "Riwayat perubahan data", href: "/pengurus/audit", ikon: ScrollText },
    ],
  },
  {
    kunci: "sekretaris",
    judul: "Sekretaris",
    keterangan: "Rapat, presensi, surat, dan buku induk anggota.",
    milik: (u) => punya(u, "Sekretaris"),
    pintas: [
      { judul: "Jadwalkan rapat", keterangan: "Undangan terkirim otomatis", href: "/pengurus/rapat/baru", ikon: CalendarPlus },
      { judul: "Layar presensi QR", keterangan: "Buka sesi saat rapat mulai", href: "/pengurus/rapat/sesi-presensi", ikon: QrCode },
      { judul: "Surat keluar", keterangan: "Nomor surat otomatis", href: "/pengurus/sekretariat", ikon: FileText },
      { judul: "Buku induk", keterangan: "Cari dan ubah data anggota", href: "/pengurus/anggota", ikon: Users },
      { judul: "Tambah anggota", keterangan: "Satu orang sekaligus", href: "/pengurus/anggota/baru", ikon: UserPlus },
      { judul: "Impor dari spreadsheet", keterangan: "Banyak anggota dari CSV", href: "/pengurus/anggota/impor-ekspor", ikon: FileSpreadsheet },
      { judul: "Pendaftar", keterangan: "Buka atau tutup pendaftaran", href: "/pengurus/anggota/pendaftar", ikon: BookUser },
      { judul: "Peminjaman barang", keterangan: "Setujui dan catat kembali", href: "/pengurus/sekretariat/peminjaman", ikon: Archive },
    ],
  },
  {
    kunci: "bendahara",
    judul: "Bendahara",
    keterangan: "Kas, iuran, pengajuan dana, dan laporan keuangan.",
    milik: (u) => punya(u, "Bendahara"),
    pintas: [
      { judul: "Catat transaksi", keterangan: "Pemasukan atau pengeluaran", href: "/pengurus/keuangan", ikon: ReceiptText },
      { judul: "Iuran", keterangan: "Periksa bukti transfer", href: "/pengurus/keuangan/iuran", ikon: HandCoins },
      { judul: "Tagihan", keterangan: "Buat tagihan, cek klaim QRIS", href: "/pengurus/keuangan/tagihan", ikon: QrCode },
      { judul: "Pengajuan dana", keterangan: "Setujui dan cairkan", href: "/pengurus/keuangan/pengajuan-dana", ikon: Wallet },
      { judul: "Laporan", keterangan: "Unduh laporan keuangan", href: "/pengurus/keuangan/laporan", ikon: PieChart },
      { judul: "Buku kas", keterangan: "Saldo setiap kas", href: "/pengurus/keuangan/buku-kas", ikon: Landmark },
      { judul: "Anggaran kegiatan", keterangan: "Rencana dan realisasi", href: "/pengurus/keuangan/anggaran", ikon: ClipboardList },
    ],
  },
  {
    kunci: "kabid",
    judul: "Kepala Bidang",
    keterangan: "Program kerja, tugas, dan rapat bidang Anda.",
    milik: (u) => punya(u, "Kepala_Bidang"),
    pintas: [
      { judul: "Beri tugas", keterangan: "Untuk anggota bidang", href: "/pengurus/program/tugas", ikon: ListChecks },
      { judul: "Program kerja", keterangan: "Progres program bidang", href: "/pengurus/program", ikon: FolderKanban },
      { judul: "Kegiatan", keterangan: "Linimasa dan laporan", href: "/pengurus/program/kegiatan", ikon: Sprout },
      { judul: "Jadwalkan rapat bidang", keterangan: "Undangan terkirim otomatis", href: "/pengurus/rapat/baru", ikon: CalendarPlus },
      { judul: "Layar presensi QR", keterangan: "Buka sesi saat rapat mulai", href: "/pengurus/rapat/sesi-presensi", ikon: QrCode },
      { judul: "Ajukan dana", keterangan: "Dana kegiatan ke Bendahara", href: "/anggota/pengajuan-dana", ikon: Wallet },
      { judul: "Request desain", keterangan: "Poster atau publikasi", href: "/anggota/request-desain/baru", ikon: Palette },
      { judul: "Keaktifan bidang", keterangan: "Skor anggota bidang", href: "/pengurus/kinerja", ikon: ChartNoAxesCombined },
    ],
  },
  {
    kunci: "huminfo",
    judul: "Huminfo",
    keterangan: "Berita, galeri, desain, dan teks situs publik.",
    // Staf Huminfo dan Kepala Bidang Huminfo. Admin boleh mengelola konten, tetapi tidak mendapat bagian Huminfo.
    milik: (u) => punya(u, "Staf_Huminfo") || bolehKelola(u, "desain.kelola"),
    pintas: [
      { judul: "Tulis berita", keterangan: "Kabar kegiatan untuk situs", href: "/pengurus/huminfo/konten/baru", ikon: PenLine },
      { judul: "Antrean desain", keterangan: "Request dari bidang", href: "/pengurus/huminfo", ikon: Palette },
      { judul: "Galeri foto", keterangan: "Album dokumentasi", href: "/pengurus/huminfo/konten", ikon: Images },
      { judul: "Pengaturan situs", keterangan: "Teks dan kontak situs", href: "/pengurus/situs", ikon: Globe },
      { judul: "Beban kerja staf", keterangan: "Siapa sedang mengerjakan apa", href: "/pengurus/huminfo/beban-kerja", ikon: Users },
      { judul: "Laporan bulanan", keterangan: "Rekap desain sebulan", href: "/pengurus/huminfo/laporan", ikon: Megaphone },
    ],
  },
  {
    kunci: "admin",
    judul: "Admin Sistem",
    keterangan: "Akun, Peran, kepengurusan, dan kesehatan aplikasi.",
    milik: (u) => punya(u, "Admin_Sistem"),
    pintas: [
      { judul: "Tambah pengguna", keterangan: "Akun dan Peran", href: "/pengurus/admin", ikon: UserPlus },
      { judul: "Ganti kepengurusan", keterangan: "Serah terima tahunan", href: "/pengurus/admin/ganti-kepengurusan", ikon: Repeat2 },
      { judul: "Pengaturan situs", keterangan: "Teks dan kontak situs", href: "/pengurus/situs", ikon: Globe },
      { judul: "Status sistem", keterangan: "Email, jadwal, penyimpanan", href: "/pengurus/admin/status", ikon: Stethoscope },
      { judul: "Cadangan data", keterangan: "Unduh salinan ZIP", href: "/pengurus/admin/cadangan", ikon: DatabaseBackup },
      { judul: "Peran & hak akses", keterangan: "Siapa bisa membuka apa", href: "/pengurus/admin/peran", ikon: KeyRound },
      { judul: "Pendaftaran", keterangan: "Buka atau tutup pendaftaran", href: "/pengurus/admin/pengaturan", ikon: ToggleRight },
      { judul: "Akun anggota", keterangan: "Undang anggota hasil impor", href: "/pengurus/anggota/buat-akun", ikon: MailPlus },
    ],
  },
];

/** Ruang kerja milik pengguna, dengan jalan pintas yang sudah disaring menurut izin. */
export function ruangUntuk(user: PenggunaMenu): (Omit<RuangKerja, "milik"> & { pintas: JalanPintas[] })[] {
  return RUANG_KERJA.filter((r) => r.milik(user)).map((r) => ({
    kunci: r.kunci,
    judul: r.judul,
    keterangan: r.keterangan,
    pintas: r.pintas.filter((p) => bolehBuka(user, p.href)),
  }));
}

/** Jalan pintas di Beranda Portal Anggota. */
export const PINTAS_ANGGOTA: readonly JalanPintas[] = [
  { judul: "Presensi rapat", keterangan: "Pindai QR atau ketik kode", href: "/anggota/presensi", ikon: QrCode },
  { judul: "Ajukan izin", keterangan: "Berhalangan hadir rapat", href: "/anggota/presensi/izin", ikon: CalendarX2 },
  { judul: "Iuran saya", keterangan: "Unggah bukti transfer", href: "/anggota/iuran", ikon: HandCoins },
  { judul: "Bantuan", keterangan: "Panduan langkah demi langkah", href: "/anggota/bantuan", ikon: LifeBuoy },
];

/** Pintasan pribadi (Portal Anggota) untuk pengurus yang juga Anggota. */
export const PINTAS_PRIBADI: readonly JalanPintas[] = [
  { judul: "Presensi rapat", keterangan: "Pindai QR atau ketik kode", href: "/anggota/presensi", ikon: QrCode },
  { judul: "Tugas saya", keterangan: "Tandai tugas selesai", href: "/anggota/tugas", ikon: ListChecks },
  { judul: "Iuran saya", keterangan: "Unggah bukti transfer", href: "/anggota/iuran", ikon: HandCoins },
];

/** Salam menurut jam WIB. */
export function salamWaktu(now: Date): string {
  const jam = Number(new Intl.DateTimeFormat("id-ID", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Jakarta" }).format(now));
  if (jam >= 4 && jam < 11) return "Selamat pagi";
  if (jam >= 11 && jam < 15) return "Selamat siang";
  if (jam >= 15 && jam < 18) return "Selamat sore";
  return "Selamat malam";
}
