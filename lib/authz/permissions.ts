import type { Role } from "./roles";

/**
 * Matriks kapabilitas RBAC (design.md "RBAC Matrix", Req 2). Modul murni.
 *
 * Grant:
 *  - `all`      : tanpa batas scope
 *  - `bidang`   : hanya data Bidang yang dipimpin (Kepala_Bidang, Req 2.6)
 *  - `kegiatan` : hanya Kegiatan yang dipimpin sebagai Ketua_Reka_Kerja
 *  - `huminfo`  : hanya bila Kepala_Bidang untuk Bidang Huminfo
 *  - `self`     : hanya data milik diri sendiri
 */
export type Grant = "all" | "bidang" | "kegiatan" | "huminfo" | "self";

const SEMUA_ANGGOTA_SELF = {
  Ketua_DR: "self",
  Pemangku_Adat: "self",
  Sekretaris: "self",
  Bendahara: "self",
  Kepala_Bidang: "self",
  Staf_Huminfo: "self",
  Ketua_Reka_Kerja: "self",
  Anggota: "self",
} as const;

export const PERMISSIONS = {
  /** Kelola akun, Peran, Periode, Bidang, pengaturan sistem. */
  "akun.kelola": { Admin_Sistem: "all" },
  /** Halaman Status Sistem: kesehatan layanan, email uji, kirim ulang email gagal. */
  "sistem.status": { Admin_Sistem: "all" },
  /** Unduh cadangan lengkap seluruh tabel (berisi data pribadi). */
  "sistem.cadangan": { Admin_Sistem: "all" },
  /** Baca buku induk anggota. */
  "anggota.baca": { Ketua_DR: "all", Pemangku_Adat: "all", Sekretaris: "all", Bendahara: "all", Kepala_Bidang: "bidang", Anggota: "self" },
  /** Tulis buku induk anggota (Anggota hanya data diri). */
  "anggota.tulis": { Sekretaris: "all", Anggota: "self" },
  "anggota.csv": { Sekretaris: "all" },
  /** Pengesahan butir SKU/SKK (Req 3.7). */
  "anggota.sku": { Sekretaris: "all", Pemangku_Adat: "all" },
  /** Penerbitan surat peringatan (Req 13.6). */
  "anggota.peringatan": { Pemangku_Adat: "all" },
  /**
   * Golongan darah dan catatan kesehatan Anggota (data sensitif, untuk keselamatan kemah dan kegiatan lapangan):
   * Sekretaris (buku induk), Ketua_DR dan Pemangku_Adat (penanggung jawab kegiatan dan pelantikan), Pembina, dan pemiliknya.
   * Lihat lib/services/anggota/privasi.ts.
   */
  "anggota.kesehatan": { Pembina: "all", Ketua_DR: "all", Pemangku_Adat: "all", Sekretaris: "all", Anggota: "self" },
  "rapat.kelola": { Ketua_DR: "all", Pemangku_Adat: "all", Sekretaris: "all", Kepala_Bidang: "bidang" },
  "presensi.sesi": { Ketua_DR: "all", Pemangku_Adat: "all", Sekretaris: "all", Kepala_Bidang: "bidang", Ketua_Reka_Kerja: "kegiatan" },
  /** Presensi diri dan pengajuan Izin. */
  "presensi.diri": {
    Ketua_DR: "self",
    Pemangku_Adat: "self",
    Sekretaris: "self",
    Bendahara: "self",
    Kepala_Bidang: "self",
    Staf_Huminfo: "self",
    Ketua_Reka_Kerja: "self",
    Anggota: "self",
  },
  "proker.baca": {
    Pembina: "all",
    Ketua_DR: "all",
    Pemangku_Adat: "all",
    Sekretaris: "all",
    Bendahara: "all",
    Kepala_Bidang: "all",
    Ketua_Reka_Kerja: "all",
    Anggota: "all",
  },
  "proker.kelola": { Ketua_DR: "all", Kepala_Bidang: "bidang", Ketua_Reka_Kerja: "kegiatan" },
  /** Pengesahan Program_Kerja dalam Rapat Kerja (Req 10.2). */
  "proker.sahkan": { Ketua_DR: "all" },
  /** Tugas milik sendiri (Tugas Saya, Req 11.3). */
  "tugas.diri": SEMUA_ANGGOTA_SELF,
  /** Skor_Keaktifan milik sendiri (Req 12.6). */
  "keaktifan.diri": SEMUA_ANGGOTA_SELF,
  /** Peringkat keaktifan dan daftar Anggota_Tidak_Aktif (Req 12, 13); Kepala_Bidang hanya bidangnya. */
  "keaktifan.baca": { Pembina: "all", Ketua_DR: "all", Pemangku_Adat: "all", Sekretaris: "all", Bendahara: "all", Kepala_Bidang: "bidang", Admin_Sistem: "all" },
  /** Iuran milik sendiri: halaman "Iuran Saya" dan unggah bukti transfer (Req 19.4, 19.5). */
  "iuran.diri": SEMUA_ANGGOTA_SELF,
  "keuangan.baca": { Pembina: "all", Ketua_DR: "all", Bendahara: "all" },
  "keuangan.kelola": { Bendahara: "all" },
  /** Cashflow transparansi dengan identitas pembayar disamarkan (Req 20.4). */
  "keuangan.transparansi": { Anggota: "all", Pembina: "all", Ketua_DR: "all", Bendahara: "all" },
  "dana.ajukan": { Kepala_Bidang: "bidang", Ketua_Reka_Kerja: "kegiatan" },
  "dana.setujui": { Ketua_DR: "all", Bendahara: "all" },
  "desain.ajukan": { Kepala_Bidang: "all", Ketua_Reka_Kerja: "all" },
  "desain.kelola": { Kepala_Bidang: "huminfo", Staf_Huminfo: "all" },
  /** Berita dan galeri publik; Admin_Sistem ikut agar situs tetap bisa diurus bila Huminfo kosong. */
  "konten.kelola": { Kepala_Bidang: "huminfo", Staf_Huminfo: "all", Admin_Sistem: "all" },
  /** Pengaturan Situs: teks halaman publik, alamat, kontak, dan media sosial (lib/services/situs). */
  "situs.kelola": { Admin_Sistem: "all", Kepala_Bidang: "huminfo", Staf_Huminfo: "all" },
  /** Pemantauan & persetujuan Portal Pembina. */
  "pembina.pantau": { Pembina: "all" },
  /** Dasbor pemantauan Ketua_DR di Portal_Pengurus (Req 14). */
  "dasbor.ketua": { Ketua_DR: "all" },
  /** Kirim pesan tunggal/massal ke Anggota (Req 16.1, 16.2). */
  "pesan.kirim": { Pembina: "all", Ketua_DR: "all" },
  /**
   * Kotak pesan milik sendiri (Req 16.3, 16.6). Grant `all` karena Pembina tidak punya profil Anggota;
   * service selalu menyaring percakapan menurut keikutsertaan pengguna.
   */
  "pesan.diri": {
    Pembina: "all",
    Ketua_DR: "all",
    Pemangku_Adat: "all",
    Sekretaris: "all",
    Bendahara: "all",
    Kepala_Bidang: "all",
    Staf_Huminfo: "all",
    Ketua_Reka_Kerja: "all",
    Anggota: "all",
    Admin_Sistem: "all",
  },
  /** Catat Tindak_Lanjut_Pembinaan dan jadwalkan pertemuan pembinaan (Req 16.4, 16.5). */
  "pembinaan.kelola": { Pembina: "all", Ketua_DR: "all" },
  /** Putuskan pengajuan di daftar Persetujuan Pembina (Req 15.6). */
  "persetujuan.putuskan": { Pembina: "all" },
  "audit.baca": { Pembina: "all", Ketua_DR: "all", Pemangku_Adat: "all", Admin_Sistem: "all" },
  /**
   * Cari dan baca dokumen (Req 26.3). Grant `all` untuk setiap Peran; service menyaring hasil menurut
   * `tingkat_akses` (lihat `bolehBacaDokumen`), sehingga izin ini hanya "boleh membuka arsip".
   */
  "dokumen.baca": {
    Pembina: "all",
    Ketua_DR: "all",
    Pemangku_Adat: "all",
    Sekretaris: "all",
    Bendahara: "all",
    Kepala_Bidang: "all",
    Staf_Huminfo: "all",
    Ketua_Reka_Kerja: "all",
    Anggota: "all",
    Admin_Sistem: "all",
  },
  /** Unggah dokumen arsip (sejalan kebijakan RLS `dokumen_write`): Sekretaris, Ketua_DR, Kepala_Bidang untuk bidangnya. */
  "dokumen.kelola": { Sekretaris: "all", Ketua_DR: "all", Kepala_Bidang: "bidang" },
  /** Surat Keluar bernomor otomatis (Req 26.4). */
  "surat.kelola": { Sekretaris: "all" },
  /** Lihat sekretariat (surat dan peminjaman): hanya baca bagi Ketua_DR dan Admin_Sistem. */
  "sekretariat.baca": { Sekretaris: "all", Ketua_DR: "all", Admin_Sistem: "all" },
  /** Kelola data barang dan keputusan peminjaman (sejalan kebijakan RLS `barang_write`). */
  "inventaris.kelola": { Sekretaris: "all" },
  /** Katalog barang dan pengajuan pinjam milik sendiri (Req 27.2). */
  "inventaris.pinjam": SEMUA_ANGGOTA_SELF,
  /**
   * Notifikasi dan preferensi milik sendiri (Req 25). Grant `all` karena Pembina/Admin_Sistem tidak
   * punya profil Anggota (scope `self` berbasis anggotaId); service selalu memfilter `user_id = sesi`.
   */
  "notifikasi.diri": {
    Pembina: "all",
    Ketua_DR: "all",
    Pemangku_Adat: "all",
    Sekretaris: "all",
    Bendahara: "all",
    Kepala_Bidang: "all",
    Staf_Huminfo: "all",
    Ketua_Reka_Kerja: "all",
    Anggota: "all",
    Admin_Sistem: "all",
  },
} as const satisfies Record<string, Partial<Record<Role, Grant>>>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export function grantFor(permission: Permission, role: Role): Grant | undefined {
  const row: Partial<Record<Role, Grant>> = PERMISSIONS[permission];
  return row[role];
}
