/**
 * Domain Rapat (PURE): jenis rapat, aturan kuorum, Peserta_Wajib otomatis (Req 5.2), jadwal
 * pengingat (Req 5.4), peringatan rapat bulanan (Req 5.5), dan rekap kehadiran (Req 8.4).
 * Tanpa akses DB maupun jam sistem; waktu selalu menjadi parameter.
 */
import { escapeCSV } from "./csv";
import { type JenisRapat } from "./rapat-jenis";
import { kunciBulanWIB, kunciTanggalWIB } from "./waktu";
import type { StatusPresensi } from "./presensi";

export * from "./rapat-jenis";

/* ---------------- Peserta_Wajib ---------------- */

export interface PesertaKandidat {
  id: string;
  bidangId: string | null;
  /** Hanya `aktif` yang dapat menjadi Peserta_Wajib. */
  status: string;
}

export interface KonteksPeserta {
  anggota: readonly PesertaKandidat[];
  /** ID Bidang BPH pada Periode aktif. */
  bphBidangId: string | null;
  /** ID Anggota yang memegang Peran Kepala_Bidang. */
  kepalaBidangAnggotaIds: readonly string[];
  /** Bidang rapat (wajib untuk Rapat_Bidang; opsional untuk Rapat Reka Kerja). */
  bidangId: string | null;
}

/**
 * Peserta_Wajib otomatis menurut Jenis_Rapat (Req 5.2):
 * - Rapat BPH, Rapat Adat: anggota BPH.
 * - Rapat Pimpinan, Rapat Koordinasi: anggota BPH + seluruh Kepala_Bidang.
 * - Rapat Bidang: anggota Bidang terkait. Rapat Reka Kerja/Evaluasi: anggota Bidang bila ditentukan, selain itu seluruh Anggota aktif.
 * - Musyawarah Racana, Musyawarah Racana Istimewa, Rapat Kerja, Latihan: seluruh Anggota aktif.
 */
export function tentukanPesertaWajib(jenis: JenisRapat, ctx: KonteksPeserta): string[] {
  const aktif = ctx.anggota.filter((a) => a.status === "aktif");
  const bph = aktif.filter((a) => ctx.bphBidangId !== null && a.bidangId === ctx.bphBidangId).map((a) => a.id);
  const aktifIds = new Set(aktif.map((a) => a.id));
  const kabid = ctx.kepalaBidangAnggotaIds.filter((id) => aktifIds.has(id));
  let hasil: string[];
  switch (jenis) {
    case "Rapat_BPH":
    case "Rapat_Adat":
      hasil = bph;
      break;
    case "Rapat_Pimpinan":
    case "Rapat_Koordinasi":
      hasil = [...bph, ...kabid];
      break;
    case "Rapat_Bidang":
      hasil = ctx.bidangId ? aktif.filter((a) => a.bidangId === ctx.bidangId).map((a) => a.id) : [];
      break;
    case "Rapat_Reka_Kerja":
    case "Rapat_Evaluasi_Reka_Kerja":
      hasil = ctx.bidangId ? aktif.filter((a) => a.bidangId === ctx.bidangId).map((a) => a.id) : aktif.map((a) => a.id);
      break;
    default:
      hasil = aktif.map((a) => a.id);
  }
  return [...new Set(hasil)];
}

/* ---------------- Pengingat ---------------- */

export const PENGINGAT_H24_MS = 24 * 60 * 60_000;
export const PENGINGAT_H1_MS = 60 * 60_000;

/** Waktu kirim pengingat 24 jam dan 1 jam sebelum mulai (Req 5.4). */
export function jadwalPengingat(mulai: Date): { h24: Date; h1: Date } {
  return { h24: new Date(mulai.getTime() - PENGINGAT_H24_MS), h1: new Date(mulai.getTime() - PENGINGAT_H1_MS) };
}

/* ---------------- Peringatan rapat bulanan (Req 5.5) ---------------- */

export const TANGGAL_BATAS_RAPAT_BULANAN = 20;

export interface RapatRingkas {
  jenis: JenisRapat;
  mulai: Date;
  status: "terjadwal" | "dibatalkan" | "selesai";
  bidangId: string | null;
}

export interface RapatBulananKurang {
  jenis: "Rapat_BPH" | "Rapat_Pimpinan" | "Rapat_Bidang";
  bidangId: string | null;
  /** `YYYY-MM` */
  bulan: string;
}

/**
 * Rapat wajib bulanan (BPH, Pimpinan, Bidang) yang belum dijadwalkan pada bulan kalender WIB `now`.
 * Kosong sebelum tanggal 20. Rapat dibatalkan tidak dihitung.
 */
export function rapatBulananKurang(now: Date, rapat: readonly RapatRingkas[], bidangIds: readonly string[]): RapatBulananKurang[] {
  const tanggal = Number(kunciTanggalWIB(now).slice(8, 10));
  if (tanggal < TANGGAL_BATAS_RAPAT_BULANAN) return [];
  const bulan = kunciBulanWIB(now);
  const bulanIni = rapat.filter((r) => r.status !== "dibatalkan" && kunciBulanWIB(r.mulai) === bulan);
  const kurang: RapatBulananKurang[] = [];
  if (!bulanIni.some((r) => r.jenis === "Rapat_BPH")) kurang.push({ jenis: "Rapat_BPH", bidangId: null, bulan });
  if (!bulanIni.some((r) => r.jenis === "Rapat_Pimpinan")) kurang.push({ jenis: "Rapat_Pimpinan", bidangId: null, bulan });
  for (const b of bidangIds) {
    if (!bulanIni.some((r) => r.jenis === "Rapat_Bidang" && r.bidangId === b)) kurang.push({ jenis: "Rapat_Bidang", bidangId: b, bulan });
  }
  return kurang;
}

/* ---------------- Rekap kehadiran (Req 8.4) ---------------- */

export interface CatatanRekap {
  rapatId: string;
  anggotaId: string;
  status: StatusPresensi;
}

export interface BarisRekap {
  anggotaId: string;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  /** Rapat selesai yang mewajibkan Anggota ini. */
  total: number;
  /** Hadir + Terlambat dibagi total, dibulatkan ke bilangan bulat; 0 bila total = 0. */
  persen: number;
}

/**
 * Rekap per Anggota dari rapat yang sudah ditutup. `pesertaPerRapat` memetakan rapatId → Peserta_Wajib;
 * peserta tanpa catatan dihitung Alpa (sesi ditutup mengisi Alpa, jadi kasus ini hanya data lama).
 */
export function rekapPerAnggota(pesertaPerRapat: ReadonlyMap<string, readonly string[]>, catatan: readonly CatatanRekap[]): BarisRekap[] {
  const status = new Map<string, StatusPresensi>();
  for (const c of catatan) status.set(`${c.rapatId}|${c.anggotaId}`, c.status);
  const per = new Map<string, BarisRekap>();
  for (const [rapatId, peserta] of pesertaPerRapat) {
    for (const anggotaId of new Set(peserta)) {
      const b = per.get(anggotaId) ?? { anggotaId, hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, total: 0, persen: 0 };
      const s = status.get(`${rapatId}|${anggotaId}`) ?? "Alpa";
      b.total++;
      if (s === "Hadir") b.hadir++;
      else if (s === "Terlambat") b.terlambat++;
      else if (s === "Izin") b.izin++;
      else if (s === "Sakit") b.sakit++;
      else b.alpa++;
      per.set(anggotaId, b);
    }
  }
  for (const b of per.values()) b.persen = b.total === 0 ? 0 : Math.round(((b.hadir + b.terlambat) / b.total) * 100);
  return [...per.values()];
}

export interface BarisRekapCsv {
  nama: string;
  nim: string;
  bidang: string;
  baris: BarisRekap;
}

export const HEADER_REKAP = ["Nama", "NIM", "Bidang", "Rapat wajib", "Hadir", "Terlambat", "Izin", "Sakit", "Alpa", "Kehadiran (%)"] as const;

export function barisRekapKeSel(r: BarisRekapCsv): string[] {
  const b = r.baris;
  return [r.nama, r.nim, r.bidang, String(b.total), String(b.hadir), String(b.terlambat), String(b.izin), String(b.sakit), String(b.alpa), String(b.persen)];
}

/** CSV rekap (UTF-8 dengan BOM, CRLF, RFC 4180). Sel berawalan = + - @ diberi apostrof agar aman dari injeksi rumus. */
export function eksporRekapCSV(rows: readonly BarisRekapCsv[]): string {
  const aman = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
  const baris = [HEADER_REKAP.map((h) => escapeCSV(h)).join(",")];
  for (const r of rows) baris.push(barisRekapKeSel(r).map((s) => escapeCSV(aman(s))).join(","));
  return `\uFEFF${baris.join("\r\n")}\r\n`;
}

/** Rentang bulan kalender WIB: awal (inklusif) dan akhir (eksklusif) dari kunci `YYYY-MM`. */
export function rentangBulan(kunci: string): { awal: Date; akhir: Date } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(kunci);
  if (!m) return null;
  const t = Number(m[1]);
  const b = Number(m[2]);
  const awal = new Date(Date.UTC(t, b - 1, 1) - 7 * 3_600_000);
  const akhir = new Date(Date.UTC(t, b, 1) - 7 * 3_600_000);
  return { awal, akhir };
}
