/** Tipe dan label notifikasi (PURE, aman untuk Client Component). Req 25. */

export const KATEGORI_NOTIFIKASI = [
  "rapat",
  "presensi",
  "tugas",
  "keaktifan",
  "keuangan",
  "request_desain",
  "pesan",
  "persetujuan",
  "dokumen",
  "inventaris",
  "sistem",
] as const;

export type KategoriNotifikasi = (typeof KATEGORI_NOTIFIKASI)[number];

export const LABEL_KATEGORI: Record<KategoriNotifikasi, { label: string; deskripsi: string }> = {
  rapat: { label: "Rapat", deskripsi: "Jadwal baru, perubahan, pembatalan, dan pengingat rapat." },
  presensi: { label: "Presensi", deskripsi: "Konfirmasi presensi dan keputusan izin." },
  tugas: { label: "Tugas", deskripsi: "Tugas baru, tenggat, dan hasil verifikasi." },
  keaktifan: { label: "Keaktifan", deskripsi: "Perubahan Skor Keaktifan dan peringatan tidak aktif." },
  keuangan: { label: "Keuangan & Iuran", deskripsi: "Tagihan iuran, verifikasi bukti, dan pengajuan dana." },
  request_desain: { label: "Request Desain", deskripsi: "Perubahan status permintaan desain." },
  pesan: { label: "Pesan", deskripsi: "Pesan baru dari pengurus atau Pembina." },
  persetujuan: { label: "Persetujuan", deskripsi: "Pengajuan yang menunggu atau sudah diputuskan Pembina." },
  dokumen: { label: "Dokumen", deskripsi: "Dokumen dan LPJ yang perlu ditindaklanjuti." },
  inventaris: { label: "Inventaris", deskripsi: "Peminjaman barang dan pengingat pengembalian." },
  sistem: { label: "Sistem", deskripsi: "Perubahan Peran, akun, dan pengumuman sistem." },
};

/** Layanan pengirim email aplikasi, urut prioritas: Brevo utama, Resend cadangan. */
export type PenyediaEmail = "brevo" | "resend";

export const NAMA_PENYEDIA_EMAIL: Record<PenyediaEmail, string> = { brevo: "Brevo", resend: "Resend" };

export interface NotifikasiRecord {
  id: string;
  userId: string;
  kategori: KategoriNotifikasi;
  judul: string;
  isi: string | null;
  tautan: string | null;
  dibaca: boolean;
  dibuatPada: Date;
}

/** Bentuk yang dikirim ke klien (tanggal sebagai ISO string). */
export interface NotifikasiView {
  id: string;
  kategori: KategoriNotifikasi;
  judul: string;
  isi: string | null;
  tautan: string | null;
  dibaca: boolean;
  dibuatPada: string;
}

/**
 * Syarat yang diperiksa saat pengingat jatuh tempo (bukan saat dijadwalkan), sehingga pengingat
 * rapat yang dibatalkan, dijadwal ulang, atau sudah diberi Izin tidak terkirim (Req 5.4).
 */
export interface SyaratPengingat {
  jenis: "rapat";
  rapatId: string;
  /** ISO waktu mulai saat pengingat dijadwalkan. */
  mulai: string;
}

export interface OutboxPayload {
  judul: string;
  isi?: string | null;
  tautan?: string | null;
  syarat?: SyaratPengingat;
}

export interface OutboxRecord {
  id: string;
  userId: string | null;
  kanal: "email" | "in_app";
  kategori: KategoriNotifikasi;
  payload: OutboxPayload;
  dedupeKey: string | null;
  status: "menunggu" | "terkirim" | "gagal";
  retryCount: number;
  nextAttempt: Date;
  errorTerakhir: string | null;
  createdAt: Date;
}

export interface PreferensiRecord {
  userId: string;
  kategori: KategoriNotifikasi;
  email: boolean;
}
