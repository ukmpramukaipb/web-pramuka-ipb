/**
 * State machine Request_Desain (PURE). `transisiBoleh` adalah satu-satunya gerbang perpindahan.
 * Req 22.2, 23.1, 23.2, 23.7, 23.8, 24.2, 24.3.
 */
import { IllegalTransitionError, ValidasiDomainError } from "./errors";
import { HARI_MS, hariPekanWIB, kunciTanggalWIB, nomorHariWIB, WIB_OFFSET_MS } from "./waktu";

export const STATUS_REQUEST = [
  "Diajukan",
  "Ditolak",
  "Dalam_Antrean",
  "Dikerjakan",
  "Menunggu_Review",
  "Revisi",
  "Disetujui",
  "Selesai",
] as const;
export type StatusRequest = (typeof STATUS_REQUEST)[number];

/** Alur legal Req 23.7. Ditolak dan Selesai adalah status akhir. */
export const TRANSISI_LEGAL: Readonly<Record<StatusRequest, readonly StatusRequest[]>> = {
  Diajukan: ["Dalam_Antrean", "Ditolak"],
  Dalam_Antrean: ["Dikerjakan"],
  Dikerjakan: ["Menunggu_Review"],
  Menunggu_Review: ["Revisi", "Disetujui"],
  Revisi: ["Menunggu_Review"],
  Disetujui: ["Selesai"],
  Ditolak: [],
  Selesai: [],
};

export function transisiBoleh(dari: StatusRequest, ke: StatusRequest): boolean {
  return TRANSISI_LEGAL[dari].includes(ke);
}

export type AksiRequest =
  | { jenis: "terima"; pengerjaId: string }
  | { jenis: "tolak"; alasan: string }
  | { jenis: "mulai" }
  | { jenis: "unggah" }
  | { jenis: "minta_revisi"; catatan: string }
  | { jenis: "setujui" }
  | { jenis: "selesaikan" };

const TARGET_AKSI: Record<AksiRequest["jenis"], StatusRequest> = {
  terima: "Dalam_Antrean",
  tolak: "Ditolak",
  mulai: "Dikerjakan",
  unggah: "Menunggu_Review",
  minta_revisi: "Revisi",
  setujui: "Disetujui",
  selesaikan: "Selesai",
};

/** Status tujuan sebuah aksi (dipakai service untuk menulis `riwayat_request`). */
export function statusTujuan(aksi: AksiRequest): StatusRequest {
  return TARGET_AKSI[aksi.jenis];
}

export interface RequestDesain {
  status: StatusRequest;
  pengerjaId: string | null;
  jumlahRevisi: number;
  alasanTolak: string | null;
  catatanRevisiTerakhir: string | null;
}

export function requestBaru(): RequestDesain {
  return { status: "Diajukan", pengerjaId: null, jumlahRevisi: 0, alasanTolak: null, catatanRevisiTerakhir: null };
}

/**
 * Terapkan aksi; melempar `IllegalTransitionError` untuk perpindahan di luar alur dan
 * `ValidasiDomainError` bila data wajib aksi kosong. Tidak memutasi `state`.
 */
export function terapkanTransisi(state: RequestDesain, aksi: AksiRequest): RequestDesain {
  const ke = TARGET_AKSI[aksi.jenis];
  if (!transisiBoleh(state.status, ke)) throw new IllegalTransitionError(state.status, ke);
  switch (aksi.jenis) {
    case "terima":
      if (!aksi.pengerjaId.trim()) throw new ValidasiDomainError("pengerjaId", "Tunjuk satu Staf_Huminfo sebagai pengerja.");
      return { ...state, status: ke, pengerjaId: aksi.pengerjaId };
    case "tolak":
      if (!aksi.alasan.trim()) throw new ValidasiDomainError("alasan", "Alasan penolakan wajib diisi.");
      return { ...state, status: ke, alasanTolak: aksi.alasan.trim() };
    case "minta_revisi":
      if (!aksi.catatan.trim()) throw new ValidasiDomainError("catatan", "Catatan revisi wajib diisi.");
      return { ...state, status: ke, jumlahRevisi: state.jumlahRevisi + 1, catatanRevisiTerakhir: aksi.catatan.trim() };
    default:
      return { ...state, status: ke };
  }
}

/** Jumlah permintaan revisi dari riwayat perpindahan status. */
export function hitungRevisi(riwayat: readonly { ke: StatusRequest }[]): number {
  return riwayat.filter((r) => r.ke === "Revisi").length;
}

export const BATAS_REVISI_TINJAU = 3;
/** True tepat saat revisi mencapai 3 → beri tahu Kepala_Bidang Huminfo (Req 24.3). */
export function revisiMencapaiBatas(jumlahRevisi: number): boolean {
  return jumlahRevisi === BATAS_REVISI_TINJAU;
}

/**
 * Hari kerja (Senin–Jumat WIB, selain `libur` berformat `YYYY-MM-DD`) setelah tanggal pengajuan
 * sampai dengan tanggal tenggat. Hari pengajuan tidak dihitung.
 */
export function hariKerjaAntara(diajukan: Date, tenggat: Date, libur: readonly string[] = []): number {
  const awal = nomorHariWIB(diajukan);
  const akhir = nomorHariWIB(tenggat);
  const hariLibur = new Set(libur);
  let n = 0;
  for (let h = awal + 1; h <= akhir; h++) {
    const wib = new Date(h * HARI_MS - WIB_OFFSET_MS); // 00:00 WIB hari ke-h
    const dow = hariPekanWIB(wib);
    if (dow === 0 || dow === 6 || hariLibur.has(kunciTanggalWIB(wib))) continue;
    n++;
  }
  return n;
}

export const BATAS_HARI_KERJA_MENDESAK = 3;
/** "Mendesak" bila tenggat kurang dari 3 hari kerja sejak pengajuan (Req 22.2). */
export function tandaiMendesak(diajukan: Date, tenggat: Date, libur: readonly string[] = []): boolean {
  return hariKerjaAntara(diajukan, tenggat, libur) < BATAS_HARI_KERJA_MENDESAK;
}
