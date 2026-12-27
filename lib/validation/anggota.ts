/**
 * Skema Zod Data_Anggota (Req 3.1, 4.1, 4.2). Dipakai Importir_CSV dan formulir buku induk.
 * Masukan berupa teks per kolom templat CSV; keluaran `DataAnggota` bertipe.
 */
import { z } from "zod";

export const JENJANG = ["tamu", "calon_pandega", "pandega"] as const;
export const JENIS_KELAMIN = ["L", "P"] as const;
export const RACANA = ["stk", "ipk"] as const;
export const STATUS_ANGGOTA = ["pendaftar", "aktif", "nonaktif", "alumni"] as const;

export type Jenjang = (typeof JENJANG)[number];
export type JenisKelamin = (typeof JENIS_KELAMIN)[number];
export type Racana = (typeof RACANA)[number];
export type StatusAnggota = (typeof STATUS_ANGGOTA)[number];

/** NIM IPB: satu huruf kode fakultas diikuti 8–10 angka, mis. G64190012 atau G6401211001. */
export const NIM_REGEX = /^[A-Z][0-9]{8,10}$/;
const TANGGAL_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const PESAN = {
  wajib: "Kolom wajib kosong",
  nim: "Format NIM tidak valid (huruf fakultas + 8–10 angka, mis. G64190012)",
  jenjang: `Jenjang harus salah satu dari: ${JENJANG.join(", ")}`,
  jenisKelamin: `Jenis kelamin harus salah satu dari: ${JENIS_KELAMIN.join(", ")}`,
  racana: `Racana harus salah satu dari: ${RACANA.join(", ")}`,
  status: `Status harus salah satu dari: ${STATUS_ANGGOTA.join(", ")}`,
  angkatan: "Angkatan harus tahun 4 digit antara 1950 dan 2100",
  tanggal: "Tanggal pelantikan harus berformat YYYY-MM-DD dan tanggal yang ada",
} as const;

export interface DataAnggota {
  nama: string;
  nim: string | null;
  jenisKelamin: JenisKelamin;
  racana: Racana;
  fakultas: string;
  angkatan: number;
  kontak: string;
  jenjang: Jenjang;
  /** Tanggal pelantikan jenjang saat ini, `YYYY-MM-DD`. */
  tanggalPelantikan: string | null;
  bidang: string | null;
  status: StatusAnggota;
}

/** Urutan kolom templat CSV (Req 4.4) beserta pemetaannya ke field `DataAnggota`. */
export const KOLOM_ANGGOTA = [
  ["nama", "nama"],
  ["nim", "nim"],
  ["jenis_kelamin", "jenisKelamin"],
  ["racana", "racana"],
  ["fakultas", "fakultas"],
  ["angkatan", "angkatan"],
  ["kontak", "kontak"],
  ["jenjang", "jenjang"],
  ["tanggal_pelantikan", "tanggalPelantikan"],
  ["bidang", "bidang"],
  ["status", "status"],
] as const satisfies readonly (readonly [string, keyof DataAnggota])[];

export type KolomAnggota = (typeof KOLOM_ANGGOTA)[number][0];
export const HEADER_ANGGOTA: readonly KolomAnggota[] = KOLOM_ANGGOTA.map(([k]) => k);
export const KOLOM_WAJIB: readonly KolomAnggota[] = ["nama", "jenis_kelamin", "racana", "fakultas", "angkatan", "kontak", "jenjang"];

const teks = z.string().trim();
const wajib = (max: number) => teks.min(1, PESAN.wajib).max(max, `Maksimal ${max} karakter`);
const opsional = (inner: z.ZodType<string, string>) =>
  teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));
const enumWajib = <T extends readonly [string, ...string[]]>(nilai: T, pesan: string) =>
  teks.min(1, PESAN.wajib).pipe(z.enum(nilai, { error: pesan }));

function tanggalAda(v: string): boolean {
  if (!TANGGAL_REGEX.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Skema baris CSV: kunci = nama kolom templat, nilai = teks mentah. */
export const barisAnggotaSchema = z
  .object({
    nama: wajib(120),
    nim: opsional(z.string().transform((v) => v.toUpperCase()).pipe(z.string().regex(NIM_REGEX, PESAN.nim))),
    jenis_kelamin: enumWajib(JENIS_KELAMIN, PESAN.jenisKelamin),
    racana: enumWajib(RACANA, PESAN.racana),
    fakultas: wajib(120),
    angkatan: teks
      .min(1, PESAN.wajib)
      .regex(/^\d{4}$/, PESAN.angkatan)
      .transform(Number)
      .pipe(z.number().int().min(1950, PESAN.angkatan).max(2100, PESAN.angkatan)),
    kontak: wajib(120),
    jenjang: enumWajib(JENJANG, PESAN.jenjang),
    tanggal_pelantikan: opsional(z.string().refine(tanggalAda, PESAN.tanggal)),
    bidang: opsional(z.string().max(120, "Maksimal 120 karakter")),
    // Kolom status opsional; kosong berarti anggota aktif.
    status: teks.transform((v) => (v === "" ? "aktif" : v)).pipe(z.enum(STATUS_ANGGOTA, { error: PESAN.status })),
  })
  .transform(
    (r): DataAnggota => ({
      nama: r.nama,
      nim: r.nim,
      jenisKelamin: r.jenis_kelamin,
      racana: r.racana,
      fakultas: r.fakultas,
      angkatan: r.angkatan,
      kontak: r.kontak,
      jenjang: r.jenjang,
      tanggalPelantikan: r.tanggal_pelantikan,
      bidang: r.bidang,
      status: r.status,
    }),
  );

export type BarisAnggota = Record<KolomAnggota, string>;

/** Ubah `DataAnggota` kembali menjadi teks per kolom templat (dipakai Pencetak_CSV). */
export function keBarisAnggota(d: DataAnggota): BarisAnggota {
  const out = {} as BarisAnggota;
  for (const [kolom, field] of KOLOM_ANGGOTA) {
    const v = d[field];
    out[kolom] = v === null ? "" : String(v);
  }
  return out;
}
