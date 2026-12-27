/**
 * Domain Skor_Keaktifan (PURE). Req 12.1–12.5, 12.7, 13.1, 13.2, 13.4, 13.5.
 */
import { BobotTidakValidError } from "./errors";
import { HARI_MS } from "./waktu";
import type { StatusPresensi } from "./presensi";

export const KOMPONEN = ["kehadiran", "tugas", "rekaKerja", "iuran"] as const;
export type Komponen = (typeof KOMPONEN)[number];

/** Bobot dalam persen bulat per komponen. */
export type Bobot = Record<Komponen, number>;

export const BOBOT_BAWAAN: Bobot = { kehadiran: 40, tugas: 30, rekaKerja: 15, iuran: 15 };
export const AMBANG_TIDAK_AKTIF_BAWAAN = 40;
/** Jumlah keterlibatan Reka_Kerja dalam Jendela_Penilaian yang dianggap 100% (dapat diatur). */
export const TARGET_REKA_KERJA_BAWAAN = 2;
export const HARI_MENDEKATI_SETAHUN = 300;

/** Data mentah satu Anggota dalam Jendela_Penilaian. */
export interface KomponenKeaktifan {
  /** Jumlah Rapat yang mewajibkan Anggota hadir. */
  rapatWajib: number;
  hadir: number;
  terlambat: number;
  tugasTotal: number;
  tugasTepatWaktu: number;
  rekaKerja: number;
  iuranTotal: number;
  iuranLunas: number;
}

export interface OpsiSkor {
  targetRekaKerja?: number;
}

/** Validasi bobot (Req 12.2): setiap bobot bilangan bulat 0–100 dan total tepat 100. */
export function validasiBobot(bobot: Bobot): void {
  let total = 0;
  for (const k of KOMPONEN) {
    const v = bobot[k];
    if (!Number.isInteger(v) || v < 0 || v > 100) {
      throw new BobotTidakValidError(sumBobot(bobot), `Bobot ${k} harus bilangan bulat 0–100.`);
    }
    total += v;
  }
  if (total !== 100) throw new BobotTidakValidError(total);
}

function sumBobot(bobot: Bobot): number {
  return KOMPONEN.reduce((s, k) => s + (Number.isFinite(bobot[k]) ? bobot[k] : 0), 0);
}

/** Komponen yang tidak berlaku karena tidak ada data dasarnya (Req 12.7 untuk kehadiran). */
export function komponenTidakBerlaku(data: KomponenKeaktifan): Komponen[] {
  const out: Komponen[] = [];
  if (data.rapatWajib <= 0) out.push("kehadiran");
  if (data.tugasTotal <= 0) out.push("tugas");
  if (data.iuranTotal <= 0) out.push("iuran");
  return out;
}

/**
 * Bagi ulang bobot komponen tidak berlaku secara proporsional ke komponen lain (Req 12.7).
 * Hasil berjumlah 100 (dalam presisi floating point). Bila tidak ada bobot tersisa, semua 0.
 */
export function normalisasiBobot(bobot: Bobot, tidakBerlaku: readonly Komponen[] = []): Bobot {
  validasiBobot(bobot);
  const buang = new Set(tidakBerlaku);
  const sisa = KOMPONEN.reduce((s, k) => s + (buang.has(k) ? 0 : bobot[k]), 0);
  const out = { kehadiran: 0, tugas: 0, rekaKerja: 0, iuran: 0 } as Bobot;
  if (sisa === 0) return out;
  for (const k of KOMPONEN) out[k] = buang.has(k) ? 0 : (bobot[k] * 100) / sisa;
  return out;
}

function rasio(pembilang: number, penyebut: number): number {
  if (penyebut <= 0) return 0;
  return Math.min(1, Math.max(0, pembilang / penyebut));
}

/** Nilai 0–100 setiap komponen (untuk rincian di "Keaktifan Saya", Req 12.6). */
export function nilaiKomponen(data: KomponenKeaktifan, opsi: OpsiSkor = {}): Record<Komponen, number> {
  const target = opsi.targetRekaKerja ?? TARGET_REKA_KERJA_BAWAAN;
  return {
    // Terlambat tetap dihitung hadir; keterlambatan tercermin di Status_Presensi.
    kehadiran: 100 * rasio(data.hadir + data.terlambat, data.rapatWajib),
    tugas: 100 * rasio(data.tugasTepatWaktu, data.tugasTotal),
    rekaKerja: 100 * rasio(data.rekaKerja, target),
    iuran: 100 * rasio(data.iuranLunas, data.iuranTotal),
  };
}

/**
 * Skor_Keaktifan bulat 0–100 (Req 12.1, 12.3). Rata-rata berbobot atas komponen yang berlaku,
 * setara dengan memakai `normalisasiBobot`, lalu dibulatkan sekali di akhir.
 */
export function hitungSkor(data: KomponenKeaktifan, bobot: Bobot, opsi: OpsiSkor = {}): number {
  validasiBobot(bobot);
  const tidak = new Set(komponenTidakBerlaku(data));
  const nilai = nilaiKomponen(data, opsi);
  let pembilang = 0;
  let penyebut = 0;
  for (const k of KOMPONEN) {
    if (tidak.has(k)) continue;
    pembilang += bobot[k] * nilai[k];
    penyebut += bobot[k];
  }
  if (penyebut === 0) return 0;
  return Math.min(100, Math.max(0, Math.round(pembilang / penyebut)));
}

export type AlasanTidakAktif = "skor" | "alpa3";
export interface HasilDeteksi {
  tidakAktif: boolean;
  alasan: AlasanTidakAktif[];
}

/**
 * Deteksi Anggota_Tidak_Aktif (Req 13.1, 13.2, 13.4). `riwayatStatus` = Status_Presensi Rapat wajib
 * berurutan kronologis. "3 Alpa berturut-turut" dinilai pada 3 Rapat terbaru sehingga tanda dapat
 * dicabut saat Anggota hadir kembali dan skor pulih.
 */
export function deteksiTidakAktif(skor: number, ambang: number, riwayatStatus: readonly StatusPresensi[]): HasilDeteksi {
  const alasan: AlasanTidakAktif[] = [];
  if (skor < ambang) alasan.push("skor");
  const tiga = riwayatStatus.slice(-3);
  if (tiga.length === 3 && tiga.every((s) => s === "Alpa")) alasan.push("alpa3");
  return { tidakAktif: alasan.length > 0, alasan };
}

/**
 * Peringatan "Mendekati batas 1 tahun tidak aktif" (Req 13.5): ≥300 hari sejak aktivitas terakhir
 * (Hadir, Terlambat, atau Tugas selesai). Bila belum pernah aktif, pemanggil memberi tanggal bergabung.
 */
export function cekMendekatiSetahun(aktivitasTerakhir: Date, now: Date): boolean {
  return now.getTime() - aktivitasTerakhir.getTime() >= HARI_MENDEKATI_SETAHUN * HARI_MS;
}
