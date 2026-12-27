/**
 * Catatan Log_Audit contoh untuk mode demo (Req 30.1) agar halaman Log Audit tidak kosong saat server baru mulai.
 * Aksi yang dilakukan selama demo masuk ke buffer `lib/audit` dan digabung di depan daftar ini.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { DemoAuditRecord } from "@/lib/audit";
import { defineDemoCollection, demoId } from "../store";
import { DEMO_BUKU_KAS } from "./keuangan";

const JAM = 3_600_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

export const demoAuditAwal = defineDemoCollection<{ catatan: DemoAuditRecord[] }>("audit-awal", () => {
  const now = Date.now();
  const ketua = userId("ketua@");
  const sekretaris = userId("sekretaris@");
  const bendahara = userId("bendahara@");
  const adat = userId("adat@");
  const admin = userId("admin@");
  const kabid = userId("kabid.huminfo@");
  const citra = userId("anggota@");
  let n = 0;
  const c = (jamLalu: number, pelakuId: string | null, aksi: string, entitas: string, entitasId: string | null, sebelum: unknown, sesudah: unknown): DemoAuditRecord => {
    n++;
    return { pelakuId, aksi, entitas, entitasId: entitasId ?? demoId(0x720, n), sebelum, sesudah, waktu: new Date(now - jamLalu * JAM).toISOString() };
  };
  const catatan: DemoAuditRecord[] = [
    c(1.5, bendahara, "transaksi_dicatat", "transaksi", demoId(0x721, 1), null, { bukuKasId: DEMO_BUKU_KAS.kegiatan, jenis: "Pengeluaran", nominal: 325_000, kategori: "Konsumsi", keterangan: "Konsumsi latihan gabungan", saldoSebelum: 4_150_000, melewatiSaldoNegatif: false }),
    c(3, bendahara, "transaksi_diubah", "transaksi", demoId(0x721, 1), { nominal: 352_000, kategori: "Konsumsi", keterangan: "Konsumsi latihan" }, { nominal: 325_000, kategori: "Konsumsi", keterangan: "Konsumsi latihan gabungan", alasanUbah: "Nominal pada nota ternyata Rp325.000" }),
    c(5, sekretaris, "surat_keluar_dibuat", "dokumen", demoId(0x722, 1), null, { nomorSurat: "004/RSTK-IPK/XI/2026", judul: "Pemberitahuan Jadwal Latihan Gabungan", tingkatAkses: "Anggota" }),
    c(7, ketua, "pengajuan_dana_dikirim", "pengajuan_dana", demoId(0x723, 1), null, { nominal: 1_200_000, keperluan: "Cat dan perlengkapan taman baca", status: "Diajukan" }),
    c(8, bendahara, "pengajuan_dana_ditolak", "pengajuan_dana", demoId(0x723, 2), { status: "Diajukan" }, { status: "Ditolak", alasanTolak: "Anggaran kegiatan belum disahkan.", oleh: bendahara }),
    c(11, adat, "anggota_ditandai_tidak_aktif", "anggota", demoId(0x724, 1), { status: "aktif" }, { status: "nonaktif", alasan: "alpa3" }),
    c(14, sekretaris, "anggota_diubah", "anggota", demoId(0x724, 2), { fakultas: "Fakultas Pertanian", kontak: "0812-0000-1111" }, { fakultas: "Fakultas Kehutanan dan Lingkungan", kontak: "0812-0000-1111" }),
    c(20, admin, "peran_diberikan", "peran_assignment", demoId(0x725, 1), null, { role: "Kepala_Bidang", bidang: "ppm", userId: userId("kabid.ppm@") }),
    c(26, admin, "format_nomor_surat_diubah", "pengaturan_sistem", "format_nomor_surat", "{URUT}/RSTK/{TAHUN}", "{URUT:3}/RSTK-IPK/{BULAN_ROMAWI}/{TAHUN}"),
    c(30, kabid, "request_desain_diajukan", "request_desain", demoId(0x726, 1), null, { nomorTiket: "HMI-2026-0013", judul: "Poster Hari Pramuka", mendesak: false }),
    c(33, sekretaris, "presensi_dikoreksi", "presensi", demoId(0x727, 1), { status: "Alpa" }, { status: "Izin", alasan: "Izin sakit disetujui terlambat" }),
    c(40, ketua, "kegiatan_status_diubah", "kegiatan", demoId(0x728, 1), { status: "Persiapan" }, { status: "Berlangsung" }),
    c(52, citra, "akses_ditolak", "halaman", "/pengurus/keuangan", null, { path: "/pengurus/keuangan", permission: "keuangan.baca" }),
    c(60, bendahara, "transaksi_dibatalkan", "transaksi", demoId(0x721, 2), { nominal: 80_000, kategori: "Transportasi", dibatalkan: false }, { dibatalkan: true, alasanUbah: "Input ganda" }),
    c(75, null, "tagihan_iuran_dibuat", "iuran", "2026-11-01", null, { bulan: "2026-11-01", nominal: 10_000, jumlah: 36 }),
    c(90, sekretaris, "dokumen_diunggah", "dokumen", demoId(0x722, 2), null, { judul: "Proposal Kemah Bakti Konservasi Cibodas", jenis: "Lainnya", tingkatAkses: "BPH_Pembina" }),
  ];
  return { catatan };
});
