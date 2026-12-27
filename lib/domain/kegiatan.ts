/**
 * Domain Kegiatan dan Tugas (PURE). Req 10.4, 10.5, 10.7, 11.4, 11.5.
 *
 * Seluruh tenggat dibangun pada akhir hari (23.59) WIB agar tidak bergantung pada zona waktu server.
 */
import { HARI_MS, WIB_OFFSET_MS } from "./waktu";

export const STATUS_KEGIATAN = ["Direncanakan", "Persiapan", "Berlangsung", "Selesai", "Dibatalkan"] as const;
export type StatusKegiatan = (typeof STATUS_KEGIATAN)[number];

/** Status yang masih dapat berubah; Selesai dan Dibatalkan final. */
const TRANSISI_KEGIATAN: Record<StatusKegiatan, readonly StatusKegiatan[]> = {
  Direncanakan: ["Persiapan", "Berlangsung", "Dibatalkan"],
  Persiapan: ["Berlangsung", "Dibatalkan"],
  Berlangsung: ["Selesai", "Dibatalkan"],
  Selesai: [],
  Dibatalkan: [],
};

export function transisiKegiatanBoleh(dari: StatusKegiatan, ke: StatusKegiatan): boolean {
  return TRANSISI_KEGIATAN[dari].includes(ke);
}

export function pilihanStatusKegiatan(dari: StatusKegiatan): readonly StatusKegiatan[] {
  return TRANSISI_KEGIATAN[dari];
}

export type StatusTugas = "Baru" | "Selesai_menunggu_verifikasi" | "Diverifikasi" | "Terlambat";

/** Definisi Tugas otomatis (Req 10.5, 10.7): judul dan selang hari dari tanggal selesai kegiatan. */
export const TUGAS_OTOMATIS = {
  evaluasi: { judul: "Rapat Evaluasi Reka Kerja", hari: 7 },
  lpj: { judul: "Unggah LPJ Kegiatan", hari: 30 },
  lpjDelegasi: { judul: "Unggah LPJ Delegasi", hari: 21 },
} as const;

/** `YYYY-MM-DD` + `hari` → instan 23.59 WIB pada tanggal hasil. */
export function tenggatSetelah(tanggal: string, hari: number): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  if (!m) throw new RangeError(`Tanggal tidak valid: ${tanggal}`);
  const [, y, mo, d] = m.map(Number) as [number, number, number, number];
  return new Date(Date.UTC(y, mo - 1, d + hari, 23, 59) - WIB_OFFSET_MS);
}

export interface TugasOtomatis {
  kunci: keyof typeof TUGAS_OTOMATIS;
  judul: string;
  tenggat: Date;
}

/** Tugas yang dibuat saat Kegiatan Selesai: evaluasi H+7 dan LPJ H+30 untuk Ketua_Reka_Kerja (Req 10.5). */
export function tugasPascaKegiatan(tanggalSelesai: string): TugasOtomatis[] {
  return (["evaluasi", "lpj"] as const).map((kunci) => ({ kunci, judul: TUGAS_OTOMATIS[kunci].judul, tenggat: tenggatSetelah(tanggalSelesai, TUGAS_OTOMATIS[kunci].hari) }));
}

/** Tugas LPJ Delegasi: tenggat 21 hari setelah tanggal selesai kegiatan delegasi (Req 10.7). */
export function tugasDelegasi(tanggalSelesai: string): TugasOtomatis {
  return { kunci: "lpjDelegasi", judul: TUGAS_OTOMATIS.lpjDelegasi.judul, tenggat: tenggatSetelah(tanggalSelesai, TUGAS_OTOMATIS.lpjDelegasi.hari) };
}

export interface TugasMinimal {
  status: StatusTugas;
  tenggat: Date;
  waktuSelesai: Date | null;
}

/** Tugas Baru yang tenggatnya terlewati harus ditandai Terlambat (Req 11.4). */
export function harusDitandaiTerlambat(t: Pick<TugasMinimal, "status" | "tenggat">, now: Date): boolean {
  return t.status === "Baru" && t.tenggat.getTime() < now.getTime();
}

export function selesaiTepatWaktu(t: Pick<TugasMinimal, "tenggat" | "waktuSelesai">): boolean {
  return t.waktuSelesai !== null && t.waktuSelesai.getTime() <= t.tenggat.getTime();
}

export interface RingkasanKinerja {
  diterima: number;
  selesaiTepatWaktu: number;
  selesaiTerlambat: number;
  belumSelesai: number;
}

/** Tugas relevan bila tenggatnya jatuh dalam `[awal, akhir]` (`akhir` kosong = tanpa batas atas). */
export function dalamJendela(t: Pick<TugasMinimal, "tenggat">, awal: Date, akhir?: Date): boolean {
  const w = t.tenggat.getTime();
  return w >= awal.getTime() && (!akhir || w <= akhir.getTime());
}

/** Ringkasan kinerja satu Anggota (Req 11.5). Selesai = penerima sudah menandai selesai (`waktuSelesai`). */
export function ringkasKinerja(tugas: readonly TugasMinimal[], awal: Date, akhir?: Date): RingkasanKinerja {
  const r: RingkasanKinerja = { diterima: 0, selesaiTepatWaktu: 0, selesaiTerlambat: 0, belumSelesai: 0 };
  for (const t of tugas) {
    if (!dalamJendela(t, awal, akhir)) continue;
    r.diterima++;
    if (t.waktuSelesai === null) r.belumSelesai++;
    else if (selesaiTepatWaktu(t)) r.selesaiTepatWaktu++;
    else r.selesaiTerlambat++;
  }
  return r;
}

/** Awal Jendela_Penilaian: `hari` hari sebelum `now`. */
export function awalJendela(now: Date, hari: number): Date {
  return new Date(now.getTime() - hari * HARI_MS);
}

/** Tanggal `YYYY-MM-DD` dari instan, dalam WIB. */
export function tanggalWIB(d: Date): string {
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Kegiatan beririsan dengan jendela `[awal, akhir]` (tanggal `YYYY-MM-DD`). */
export function kegiatanDalamJendela(k: { mulai: string; selesai: string }, awal: string, akhir: string): boolean {
  return k.mulai <= akhir && k.selesai >= awal;
}
