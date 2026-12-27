/**
 * Perhitungan murni antrean Request_Desain Huminfo: pengurutan papan, beban kerja per Staf, pengingat H-1,
 * dan laporan bulanan (Req 23.3, 23.4, 23.6, 24.7). Tanpa I/O sehingga mudah diuji.
 */
import { STATUS_REQUEST, type StatusRequest } from "./request-desain";
import { HARI_MS, kunciBulanWIB, kunciTanggalWIB } from "./waktu";

/** Bidang minimal yang dibutuhkan fungsi di berkas ini. */
export interface AntreanItem {
  id: string;
  status: StatusRequest;
  mendesak: boolean;
  tenggat: Date;
  createdAt: Date;
  pengerjaId: string | null;
  jumlahRevisi: number;
}

/** Status yang masih menjadi beban kerja pengerja (sudah ditugaskan, belum Disetujui). */
export const STATUS_BEBAN: readonly StatusRequest[] = ["Dalam_Antrean", "Dikerjakan", "Menunggu_Review", "Revisi"];
/** Status akhir: tidak lagi muncul sebagai pekerjaan aktif. */
export const STATUS_TUNTAS: readonly StatusRequest[] = ["Disetujui", "Selesai"];

/** Mendesak lebih dulu, lalu tenggat terdekat, lalu yang lebih lama diajukan (Req 23.3). */
export function bandingAntrean(a: AntreanItem, b: AntreanItem): number {
  if (a.mendesak !== b.mendesak) return a.mendesak ? -1 : 1;
  return a.tenggat.getTime() - b.tenggat.getTime() || a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id);
}

export function urutkanAntrean<T extends AntreanItem>(items: readonly T[]): T[] {
  return [...items].sort(bandingAntrean);
}

/** Satu kolom per Status_Request (semua status selalu ada, urut sesuai alur), tiap kolom terurut. */
export function kelompokPerStatus<T extends AntreanItem>(items: readonly T[]): Record<StatusRequest, T[]> {
  const out = Object.fromEntries(STATUS_REQUEST.map((s) => [s, [] as T[]])) as Record<StatusRequest, T[]>;
  for (const item of urutkanAntrean(items)) out[item.status].push(item);
  return out;
}

export interface BebanStaf {
  stafId: string;
  /** Request_Desain aktif (Dalam_Antrean, Dikerjakan, Menunggu_Review, Revisi). */
  aktif: number;
  perStatus: Record<StatusRequest, number>;
  mendesak: number;
  tenggatTerdekat: Date | null;
}

/** Jumlah Request_Desain aktif per Staf_Huminfo (Req 23.4); staf tanpa pekerjaan tetap tercantum dengan 0. */
export function bebanKerja(items: readonly AntreanItem[], stafIds: readonly string[]): BebanStaf[] {
  return stafIds.map((stafId) => {
    const milik = items.filter((i) => i.pengerjaId === stafId && STATUS_BEBAN.includes(i.status));
    const perStatus = Object.fromEntries(STATUS_REQUEST.map((s) => [s, milik.filter((i) => i.status === s).length])) as Record<StatusRequest, number>;
    const terdekat = milik.reduce<Date | null>((min, i) => (min === null || i.tenggat < min ? i.tenggat : min), null);
    return { stafId, aktif: milik.length, perStatus, mendesak: milik.filter((i) => i.mendesak).length, tenggatTerdekat: terdekat };
  });
}

/**
 * Request yang perlu diingatkan H-1 tenggat (Req 23.6): belum Disetujui/Selesai/Ditolak dan tenggatnya jatuh
 * pada hari kalender WIB berikutnya (atau sudah lewat dalam 24 jam terakhir tidak diingatkan lagi).
 */
export function perluPengingatH1<T extends Pick<AntreanItem, "status" | "tenggat">>(items: readonly T[], now: Date): T[] {
  const besok = kunciTanggalWIB(new Date(now.getTime() + HARI_MS));
  return items.filter((i) => i.status !== "Ditolak" && !STATUS_TUNTAS.includes(i.status) && kunciTanggalWIB(i.tenggat) === besok);
}

/* ---------------- Laporan bulanan (Req 24.7) ---------------- */

export interface LaporanItem extends AntreanItem {
  /** Nama Bidang pemohon (atau Bidang dari Kegiatan pemohon). */
  bidang: string;
  /** Waktu pertama kali Disetujui, bila sudah. */
  disetujuiPada: Date | null;
}

export interface BarisBidang {
  bidang: string;
  jumlah: number;
  selesai: number;
}

export interface LaporanBulanan {
  bulan: string;
  total: number;
  ditolak: number;
  selesai: number;
  perBidang: BarisBidang[];
  /** Penyebut: request tidak ditolak yang sudah Disetujui/Selesai atau tenggatnya sudah lewat. */
  jatuhTempo: number;
  tepatWaktu: number;
  /** 0–100 dibulatkan satu desimal; null bila belum ada request jatuh tempo. */
  persenTepatWaktu: number | null;
  /** Rata-rata permintaan revisi per request yang sudah Disetujui/Selesai; null bila belum ada. */
  rataRevisi: number | null;
}

const bulatSatu = (n: number) => Math.round(n * 10) / 10;

/** Laporan satu bulan WIB (berdasarkan tanggal pengajuan). `bulan` berformat `YYYY-MM`. */
export function susunLaporanBulanan(items: readonly LaporanItem[], bulan: string, now: Date): LaporanBulanan {
  const bulanIni = items.filter((i) => kunciBulanWIB(i.createdAt) === bulan);
  const tuntas = bulanIni.filter((i) => STATUS_TUNTAS.includes(i.status));
  const peta = new Map<string, BarisBidang>();
  for (const i of bulanIni) {
    const baris = peta.get(i.bidang) ?? { bidang: i.bidang, jumlah: 0, selesai: 0 };
    baris.jumlah++;
    if (STATUS_TUNTAS.includes(i.status)) baris.selesai++;
    peta.set(i.bidang, baris);
  }
  const jatuhTempo = bulanIni.filter((i) => i.status !== "Ditolak" && (STATUS_TUNTAS.includes(i.status) || i.tenggat.getTime() < now.getTime()));
  const tepatWaktu = jatuhTempo.filter((i) => STATUS_TUNTAS.includes(i.status) && i.disetujuiPada !== null && i.disetujuiPada.getTime() <= i.tenggat.getTime());
  return {
    bulan,
    total: bulanIni.length,
    ditolak: bulanIni.filter((i) => i.status === "Ditolak").length,
    selesai: tuntas.length,
    perBidang: [...peta.values()].sort((a, b) => b.jumlah - a.jumlah || a.bidang.localeCompare(b.bidang, "id")),
    jatuhTempo: jatuhTempo.length,
    tepatWaktu: tepatWaktu.length,
    persenTepatWaktu: jatuhTempo.length === 0 ? null : bulatSatu((tepatWaktu.length / jatuhTempo.length) * 100),
    rataRevisi: tuntas.length === 0 ? null : bulatSatu(tuntas.reduce((s, i) => s + i.jumlahRevisi, 0) / tuntas.length),
  };
}
