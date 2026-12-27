/** Skema Zod pendaftaran Tamu Racana (Req 29). Masukan berupa teks FormData dari pengunjung tanpa sesi. */
import { z } from "zod";
import { JENIS_KELAMIN, NIM_REGEX, PESAN } from "./anggota";
import { FAKULTAS } from "./fakultas";

const teks = z.string().trim();

export const pendaftaranSchema = z.object({
  nama: teks.min(1, PESAN.wajib).max(120, "Maksimal 120 karakter"),
  nim: teks
    .min(1, PESAN.wajib)
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(NIM_REGEX, PESAN.nim)),
  fakultas: teks.min(1, PESAN.wajib).pipe(z.enum(FAKULTAS, { error: "Pilih fakultas atau sekolah Anda" })),
  angkatan: teks
    .regex(/^\d{4}$/, "Angkatan berupa tahun masuk 4 digit, mis. 2025")
    .transform(Number)
    .pipe(z.number().int().min(2000, "Angkatan minimal 2000").max(2100, "Angkatan maksimal 2100")),
  jenisKelamin: z.enum(JENIS_KELAMIN, { error: PESAN.jenisKelamin }),
  kontak: teks
    .min(1, PESAN.wajib)
    .max(20, "Maksimal 20 karakter")
    .regex(/^\+?[0-9][0-9 -]{7,18}$/, "Isi nomor WhatsApp yang valid, mis. 0812 3456 7890"),
  email: teks.min(1, PESAN.wajib).max(120, "Maksimal 120 karakter").pipe(z.string().email("Masukkan alamat email yang valid")),
  motivasi: teks.min(20, "Ceritakan motivasi Anda minimal 20 karakter").max(1000, "Maksimal 1000 karakter"),
  /** Honeypot: kolom tersembunyi yang tidak diisi manusia. */
  situs: z.string().optional(),
});

export type DataPendaftaran = z.output<typeof pendaftaranSchema>;

export const pelantikanTamuSchema = z.object({
  anggotaId: teks.uuid("Pendaftar tidak valid"),
  tanggal: teks.regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format YYYY-MM-DD"),
});

export const aturPendaftaranSchema = z.object({
  buka: z.enum(["true", "false"]).transform((v) => v === "true"),
});
