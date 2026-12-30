/**
 * Peta seluruh enum status domain → nada semantik + label Bahasa Indonesia.
 * Ikon dipetakan di `components/patterns/StatusBadge.tsx` (kunci ikon di sini agar
 * modul ini tetap murni dan dapat diuji tanpa React).
 *
 * Aturan (Req 31.7, Lampiran C.7): status selalu tampil sebagai ikon + label + warna;
 * hanya empat nada semantik (success/warning/danger/info) + netral. Ungu Kirana tidak dipakai.
 */
import type { SemanticTone } from "./tokens";

export type StatusIconKey =
  | "check"
  | "check-double"
  | "clock"
  | "alarm"
  | "file"
  | "heart"
  | "x"
  | "hourglass"
  | "calendar"
  | "calendar-clock"
  | "ban"
  | "clipboard"
  | "activity"
  | "dot"
  | "badge-check"
  | "alert"
  | "send"
  | "banknote"
  | "arrow-in"
  | "arrow-out"
  | "list"
  | "pen"
  | "eye"
  | "rotate"
  | "undo"
  | "user-plus"
  | "user-check"
  | "user-minus"
  | "graduation"
  | "flag"
  | "lock"
  | "globe";

export interface StatusMeta {
  label: string;
  tone: SemanticTone;
  icon: StatusIconKey;
}

const s = (label: string, tone: SemanticTone, icon: StatusIconKey): StatusMeta => ({
  label,
  tone,
  icon,
});

export const statusMap = {
  presensi: {
    Hadir: s("Hadir", "success", "check"),
    Terlambat: s("Terlambat", "warning", "clock"),
    Izin: s("Izin", "info", "file"),
    Sakit: s("Sakit", "info", "heart"),
    Alpa: s("Alpa", "danger", "x"),
  },
  izin: {
    Menunggu: s("Menunggu", "info", "hourglass"),
    Disetujui: s("Disetujui", "success", "check"),
    Ditolak: s("Ditolak", "danger", "x"),
    Terlambat_diajukan: s("Terlambat diajukan", "warning", "alarm"),
  },
  rapat: {
    terjadwal: s("Terjadwal", "info", "calendar-clock"),
    dibatalkan: s("Dibatalkan", "danger", "ban"),
    selesai: s("Selesai", "success", "check"),
  },
  kegiatan: {
    Direncanakan: s("Direncanakan", "neutral", "calendar"),
    Persiapan: s("Persiapan", "info", "clipboard"),
    Berlangsung: s("Berlangsung", "info", "activity"),
    Selesai: s("Selesai", "success", "check"),
    Dibatalkan: s("Dibatalkan", "danger", "ban"),
  },
  tugas: {
    Baru: s("Baru", "info", "dot"),
    Selesai_menunggu_verifikasi: s("Menunggu verifikasi", "warning", "hourglass"),
    Diverifikasi: s("Diverifikasi", "success", "badge-check"),
    Terlambat: s("Terlambat", "danger", "alarm"),
  },
  iuran: {
    "Belum Lunas": s("Belum lunas", "warning", "alert"),
    "Menunggu Verifikasi": s("Menunggu verifikasi", "info", "hourglass"),
    Lunas: s("Lunas", "success", "check"),
  },
  /** Tagihan sekali bayar (QRIS statis, verifikasi manual Bendahara). */
  tagihan: {
    belum_bayar: s("Belum bayar", "warning", "alert"),
    menunggu_verifikasi: s("Menunggu verifikasi", "info", "hourglass"),
    lunas: s("Lunas", "success", "check"),
    dibebaskan: s("Dibebaskan", "neutral", "badge-check"),
  },
  pengajuan_dana: {
    Diajukan: s("Diajukan", "info", "send"),
    Disetujui: s("Disetujui", "success", "check"),
    Ditolak: s("Ditolak", "danger", "x"),
    Dicairkan: s("Dicairkan", "success", "banknote"),
  },
  /** Req 15.6 — keputusan Pembina atas pengajuan Dewan Racana. */
  persetujuan: {
    Menunggu: s("Menunggu keputusan", "warning", "hourglass"),
    Disetujui: s("Disetujui", "success", "check"),
    Ditolak: s("Ditolak", "danger", "x"),
  },
  jenis_transaksi: {
    Pemasukan: s("Pemasukan", "success", "arrow-in"),
    Pengeluaran: s("Pengeluaran", "danger", "arrow-out"),
  },
  bukti_transaksi: {
    lengkap: s("Bukti lengkap", "success", "check"),
    belum: s("Bukti belum lengkap", "warning", "alert"),
  },
  request_desain: {
    Diajukan: s("Diajukan", "neutral", "send"),
    Dalam_Antrean: s("Dalam antrean", "info", "list"),
    Ditolak: s("Ditolak", "danger", "x"),
    Dikerjakan: s("Dikerjakan", "info", "pen"),
    Menunggu_Review: s("Menunggu review", "warning", "eye"),
    Revisi: s("Revisi", "warning", "rotate"),
    Disetujui: s("Disetujui", "success", "check"),
    Selesai: s("Selesai", "success", "check-double"),
  },
  prioritas: {
    mendesak: s("Mendesak", "warning", "flag"),
    normal: s("Normal", "neutral", "dot"),
  },
  peminjaman: {
    Diajukan: s("Menunggu keputusan", "warning", "hourglass"),
    Ditolak: s("Ditolak", "danger", "x"),
    Dipinjam: s("Dipinjam", "info", "arrow-out"),
    Dikembalikan: s("Dikembalikan", "success", "undo"),
    Terlambat: s("Terlambat", "danger", "alarm"),
  },
  anggota: {
    pendaftar: s("Pendaftar", "info", "user-plus"),
    aktif: s("Aktif", "success", "user-check"),
    nonaktif: s("Nonaktif", "neutral", "user-minus"),
    alumni: s("Alumni", "neutral", "graduation"),
  },
  keaktifan: {
    aktif: s("Aktif", "success", "check"),
    mendekati_batas: s("Mendekati batas tidak aktif", "warning", "alert"),
    tidak_aktif: s("Tidak aktif", "danger", "user-minus"),
  },
  akun: {
    aktif: s("Aktif", "success", "check"),
    nonaktif: s("Nonaktif", "neutral", "ban"),
    terkunci: s("Terkunci", "danger", "lock"),
  },
  jenjang: {
    tamu: s("Tamu Racana", "neutral", "user-plus"),
    calon_pandega: s("Calon Pandega", "info", "flag"),
    pandega: s("Pandega", "success", "badge-check"),
  },
  /** Req 3.3, 3.4 — label pada daftar anggota Sekretaris. */
  masa_jenjang: {
    lewat_tamu: s("Melewati masa Tamu Racana", "warning", "alarm"),
    lewat_calon: s("Melewati masa Calon Pandega", "warning", "alarm"),
  },
  /** Req 3.5 */
  daftar_ulang: {
    sudah: s("Sudah daftar ulang", "success", "check"),
    belum: s("Belum daftar ulang", "warning", "hourglass"),
  },
  periode: {
    aktif: s("Aktif", "success", "check"),
    selesai: s("Selesai", "neutral", "calendar"),
    mendatang: s("Mendatang", "info", "calendar-clock"),
  },
  sku_skk: {
    sah: s("Disahkan", "success", "badge-check"),
    belum: s("Belum disahkan", "neutral", "dot"),
  },
  /** Req 10.2 */
  program_kerja: {
    sah: s("Disahkan", "success", "badge-check"),
    draf: s("Belum disahkan", "neutral", "pen"),
  },
  akses_dokumen: {
    Publik: s("Publik", "info", "globe"),
    Anggota: s("Anggota", "neutral", "user-check"),
    Pengurus: s("Pengurus", "neutral", "lock"),
    BPH_Pembina: s("BPH & Pembina", "warning", "lock"),
  },
  /** Berita dan galeri publik (CMS Huminfo): terjadwal = terbit dengan tanggal di masa depan. */
  konten: {
    draf: s("Draf", "neutral", "pen"),
    terjadwal: s("Terjadwal", "info", "calendar-clock"),
    terbit: s("Terbit", "success", "globe"),
  },
} as const satisfies Record<string, Record<string, StatusMeta>>;

export type StatusDomain = keyof typeof statusMap;
export type StatusOf<D extends StatusDomain> = keyof (typeof statusMap)[D] & string;

export function getStatusMeta<D extends StatusDomain>(domain: D, status: StatusOf<D>): StatusMeta {
  return (statusMap[domain] as Record<string, StatusMeta>)[status];
}
