/**
 * Penjelasan Peran dalam bahasa sehari-hari untuk Admin Sistem (dialog "Beri Peran" dan halaman
 * "Tentang Peran"). Isi mengikuti matriks izin di `permissions.ts`; ubah keduanya bersamaan.
 * Modul murni, aman diimpor Client Component.
 */
import type { Role } from "./roles";

export interface InfoPeran {
  /** Satu kalimat: siapa pemegang Peran ini. */
  ringkas: string;
  /** Hal yang bisa dilakukan, dalam kalimat pendek. */
  bisa: readonly string[];
  /** Hal penting yang sering terlewat. */
  catatan?: string;
  /** Tetap berlaku saat Ganti Kepengurusan. */
  lintasPeriode: boolean;
}

export const PERAN_INFO: Record<Role, InfoPeran> = {
  Anggota: {
    ringkas: "Semua anggota racana yang sudah dilantik.",
    bisa: [
      "Presensi rapat dengan kode QR dan mengajukan izin",
      "Melihat tugas, Skor Keaktifan, dan progres SKU/SKK sendiri",
      "Membayar iuran dan melihat transparansi keuangan",
      "Memperbarui kontak dan email sendiri",
    ],
    catatan: "Akun baru dari buku induk otomatis mendapat Peran ini.",
    lintasPeriode: true,
  },
  Ketua_DR: {
    ringkas: "Ketua Dewan Racana periode berjalan.",
    bisa: [
      "Membuka Dasbor Ketua: kinerja bidang, anggota tidak aktif, ringkasan keuangan",
      "Menjadwalkan rapat dan membuka sesi presensi",
      "Mengesahkan Program Kerja",
      "Menyetujui pengajuan dana bersama Bendahara",
      "Mengirim pesan ke anggota dan membaca Log Audit",
    ],
    lintasPeriode: false,
  },
  Pemangku_Adat: {
    ringkas: "Penjaga adat dan disiplin, memimpin Dewan Kehormatan.",
    bisa: [
      "Membaca buku induk anggota",
      "Mengesahkan butir SKU/SKK",
      "Menerbitkan surat peringatan",
      "Menjadwalkan rapat dan membaca Log Audit",
    ],
    lintasPeriode: false,
  },
  Sekretaris: {
    ringkas: "Pengelola administrasi dan buku induk.",
    bisa: [
      "Menambah, mengubah, mengimpor, dan mengekspor data anggota",
      "Membuat akun untuk anggota dan melantik pendaftar",
      "Membuka atau menutup pendaftaran",
      "Membuat surat keluar bernomor otomatis dan mengelola inventaris",
      "Menjadwalkan rapat dan mengunggah dokumen",
    ],
    lintasPeriode: false,
  },
  Bendahara: {
    ringkas: "Pengelola kas dan iuran.",
    bisa: [
      "Mencatat pemasukan dan pengeluaran di buku kas",
      "Mengatur nominal iuran dan memverifikasi bukti bayar",
      "Menyetujui pengajuan dana bersama Ketua",
      "Membaca buku induk anggota",
    ],
    lintasPeriode: false,
  },
  Kepala_Bidang: {
    ringkas: "Pemimpin satu bidang, misalnya Huminfo atau PPM.",
    bisa: [
      "Membaca data anggota di bidangnya",
      "Menjadwalkan rapat bidang dan membuka presensi",
      "Mengelola Program Kerja bidang dan mengajukan dana",
      "Kepala Bidang Huminfo juga mengelola berita, galeri, dan permintaan desain",
    ],
    catatan: "Wajib memilih bidang. Orang ini sekaligus tercatat sebagai kepala bidang di struktur organisasi.",
    lintasPeriode: false,
  },
  Staf_Huminfo: {
    ringkas: "Anggota tim Huminfo yang mengurus konten publik.",
    bisa: ["Menulis dan menerbitkan berita serta galeri", "Mengerjakan permintaan desain dari bidang lain"],
    lintasPeriode: false,
  },
  Ketua_Reka_Kerja: {
    ringkas: "Ketua panitia satu kegiatan.",
    bisa: ["Mengelola kegiatan yang dipimpinnya beserta tugas panitia", "Membuka presensi kegiatan dan mengajukan dana"],
    catatan: "Biasanya diberikan lewat halaman Kegiatan, bukan dari sini.",
    lintasPeriode: false,
  },
  Pembina: {
    ringkas: "Pembina Gugusdepan dari pihak kampus.",
    bisa: [
      "Membuka Portal Pembina: anggota tidak aktif, program kerja, keuangan",
      "Memutuskan pengajuan yang butuh persetujuan Pembina",
      "Mengirim pesan dan mencatat tindak lanjut pembinaan",
    ],
    lintasPeriode: true,
  },
  Admin_Sistem: {
    ringkas: "Pengelola akun dan pengaturan aplikasi.",
    bisa: [
      "Membuat akun, memberi dan mencabut Peran",
      "Mengirim ulang undangan dan tautan atur ulang sandi",
      "Mengganti kepengurusan setiap tahun",
      "Mengatur pendaftaran, bobot keaktifan, format nomor surat, dan media sosial",
    ],
    catatan: "Tidak bisa membaca data keuangan atau buku induk kecuali juga memegang Peran lain. Aplikasi menolak bila Admin Sistem terakhir akan dilepas.",
    lintasPeriode: true,
  },
};
