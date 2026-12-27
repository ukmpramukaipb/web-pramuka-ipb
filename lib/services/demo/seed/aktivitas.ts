/**
 * Data demo aktivitas: Rapat + Presensi, Skor_Keaktifan, dan Iuran untuk Anggota aktif.
 * Tanggal dihitung relatif terhadap waktu server dimulai agar selalu tampak terkini.
 * Modul Rapat/Keaktifan/Keuangan dapat menambah koleksinya sendiri dengan pola yang sama.
 */
import type { IuranRecord, PresensiRecord, RapatRecord, SkorKeaktifanRecord } from "@/lib/services/aktivitas-types";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";

const JADWAL = [
  ["Latihan", "Latihan rutin Sabtu"],
  ["Rapat_BPH", "Rapat BPH pekanan"],
  ["Latihan", "Latihan rutin Sabtu"],
  ["Rapat_Koordinasi", "Rapat koordinasi bidang"],
  ["Latihan", "Latihan rutin Sabtu"],
  ["Rapat_Bidang", "Rapat bidang bulanan"],
  ["Latihan", "Latihan rutin Sabtu"],
  ["Musyawarah_Racana", "Musyawarah Racana evaluasi semester"],
] as const;

const POLA: PresensiRecord["status"][] = ["Hadir", "Hadir", "Hadir", "Terlambat", "Hadir", "Izin", "Hadir", "Alpa", "Hadir", "Sakit"];

export interface DemoAktivitas {
  rapat: RapatRecord[];
  presensi: PresensiRecord[];
  skor: SkorKeaktifanRecord[];
  iuran: IuranRecord[];
}

function bulanKe(now: Date, mundur: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - mundur, 1));
  return d.toISOString().slice(0, 10);
}

export const demoAktivitas = defineDemoCollection<DemoAktivitas>("aktivitas", () => {
  const now = new Date();
  const aktif = demoAnggota().anggota.filter((a) => a.status === "aktif" || a.status === "nonaktif");

  const rapat: RapatRecord[] = JADWAL.map(([jenis, judul], i) => {
    const mulai = new Date(now.getTime() - (JADWAL.length - i) * 7 * 86_400_000);
    mulai.setUTCHours(8, 0, 0, 0); // 15.00 WIB
    return { id: demoId(0x200, i + 1), jenisRapat: jenis, judul, mulai, lokasi: "Sekretariat Racana, Gedung Student Center IPB", status: "selesai" };
  });

  const presensi: PresensiRecord[] = [];
  let p = 0;
  aktif.forEach((a, ai) => {
    rapat.forEach((r, ri) => {
      // Anggota nonaktif cenderung Alpa; sisanya mengikuti pola bergeser per anggota.
      const status = a.status === "nonaktif" ? (ri % 4 === 0 ? "Hadir" : "Alpa") : POLA[(ai + ri * 3) % POLA.length]!;
      const hadir = status === "Hadir" || status === "Terlambat";
      presensi.push({
        id: demoId(0x201, ++p),
        rapatId: r.id,
        anggotaId: a.id,
        status,
        waktu: hadir ? new Date(r.mulai.getTime() + (status === "Terlambat" ? 25 : 3) * 60_000) : null,
      });
    });
  });

  const skor: SkorKeaktifanRecord[] = [];
  const iuran: IuranRecord[] = [];
  let s = 0;
  let iu = 0;
  aktif.forEach((a, ai) => {
    const milik = presensi.filter((x) => x.anggotaId === a.id);
    const hadir = milik.filter((x) => x.status === "Hadir" || x.status === "Terlambat").length;
    const kehadiran = Math.round((hadir / Math.max(1, milik.length)) * 100);
    for (let m = 3; m >= 0; m--) {
      const tugas = Math.max(0, Math.min(100, 60 + ((ai * 13 + m * 7) % 40) - (a.status === "nonaktif" ? 45 : 0)));
      const rekaKerja = a.status === "nonaktif" ? 0 : 50 + ((ai * 11 + m) % 2) * 50;
      const iuranPct = a.status === "nonaktif" ? 33 : 100 - (ai % 4) * 17;
      const k = Math.max(0, Math.min(100, kehadiran - m * 2 + (m % 2) * 3));
      const nilai = Math.round(k * 0.5 + tugas * 0.25 + rekaKerja * 0.15 + iuranPct * 0.1);
      skor.push({ id: demoId(0x202, ++s), anggotaId: a.id, periodeHitung: bulanKe(now, m), skor: nilai, komponen: { kehadiran: k, tugas, rekaKerja, iuran: iuranPct } });
    }
    // 12 bulan agar cashflow transparansi (Req 20.1) punya riwayat Iuran penuh.
    for (let m = 11; m >= 0; m--) {
      const status: IuranRecord["status"] =
        a.status === "nonaktif" && m < 4 ? "Belum Lunas" : m === 0 && ai % 3 === 0 ? "Menunggu Verifikasi" : m === 0 && ai % 5 === 1 ? "Belum Lunas" : "Lunas";
      iuran.push({ id: demoId(0x203, ++iu), anggotaId: a.id, bulan: bulanKe(now, m), nominal: 10_000, status });
    }
  });

  return { rapat, presensi, skor, iuran };
});
