/** Skema Zod formulir Modul Anggota (Req 3, 13.6). Masukan berupa teks FormData. */
import { z } from "zod";
import { BUTIR_SKK, BUTIR_SKU } from "@/lib/domain/jenjang";
import { JENIS_KELAMIN, JENJANG, NIM_REGEX, PESAN, RACANA } from "./anggota";
import { cekKontakDarurat, fieldDataDiriTambahan, whatsappSchema } from "./anggota-data-diri";

const teks = z.string().trim();
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = teks.regex(TANGGAL, "Isi tanggal dengan format YYYY-MM-DD");
const kosongJadiNull = <T extends z.ZodType<unknown, string>>(inner: T) => teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));

const dataDiri = {
  nama: teks.min(1, PESAN.wajib).max(120, "Maksimal 120 karakter"),
  nim: kosongJadiNull(z.string().transform((v) => v.toUpperCase()).pipe(z.string().regex(NIM_REGEX, PESAN.nim))),
  jenisKelamin: z.enum(JENIS_KELAMIN, { error: PESAN.jenisKelamin }),
  racana: z.enum(RACANA, { error: PESAN.racana }),
  fakultas: teks.min(1, PESAN.wajib).max(120, "Maksimal 120 karakter"),
  angkatan: teks
    .regex(/^\d{4}$/, "Angkatan berupa tahun masuk 4 digit, mis. 2024")
    .transform(Number)
    .pipe(z.number().int().min(1960, "Angkatan minimal 1960").max(2100, "Angkatan maksimal 2100")),
  kontak: teks.min(1, PESAN.wajib).max(120, "Maksimal 120 karakter"),
  email: kosongJadiNull(z.string().email("Masukkan alamat email yang valid").max(120)),
  bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
  status: z.enum(["pendaftar", "aktif", "nonaktif"], { error: "Pilih status keanggotaan" }),
};

export const anggotaBaruSchema = z
  .object({
    ...dataDiri,
    ...fieldDataDiriTambahan,
    jenjang: z.enum(JENJANG, { error: PESAN.jenjang }),
    tanggalPelantikan: kosongJadiNull(z.string().regex(TANGGAL, PESAN.tanggal)),
  })
  .superRefine(cekKontakDarurat);

export const ubahAnggotaSchema = z.object({ id: uuid, ...dataDiri, ...fieldDataDiriTambahan }).superRefine(cekKontakDarurat);

/**
 * "Lengkapi data diri" oleh Anggota sendiri di Profil. Hanya kolom di sini yang dapat diubah (Zod membuang kunci lain,
 * mis. nama, status, atau jenjang). NIM opsional: service hanya menerimanya bila NIM di buku induk masih kosong.
 */
export const perbaruiDataDiriSchema = z
  .object({
    nim: dataDiri.nim.optional(),
    fakultas: dataDiri.fakultas,
    angkatan: dataDiri.angkatan,
    kontak: whatsappSchema,
    ...fieldDataDiriTambahan,
  })
  .superRefine(cekKontakDarurat);

export const ubahJenjangSchema = z.object({
  anggotaId: uuid,
  jenjangBaru: z.enum(JENJANG, { error: PESAN.jenjang }),
  tanggal,
});

export const sahkanButirSchema = z
  .object({
    anggotaId: uuid,
    jenis: z.enum(["sku", "skk"]),
    butir: teks.min(1, "Pilih butir"),
    tanggalSah: tanggal,
  })
  .refine((v) => (v.jenis === "sku" ? BUTIR_SKU : BUTIR_SKK).includes(v.butir), { path: ["butir"], message: "Butir tidak ada di katalog" });

export const akhiriKeanggotaanSchema = z.object({
  anggotaId: uuid,
  alasan: teks.min(5, "Tuliskan alasan berakhirnya keanggotaan (min. 5 karakter)").max(300, "Maksimal 300 karakter"),
});

export const suratPeringatanSchema = z.object({
  anggotaId: uuid,
  tanggal,
  alasan: teks.min(10, "Tuliskan alasan peringatan (min. 10 karakter)").max(500, "Maksimal 500 karakter"),
});

export const daftarUlangSchema = z.object({ anggotaId: uuid });

/** Batas ukuran teks CSV impor (≈ 5.000 baris). */
export const CSV_MAKS_BYTE = 1_000_000;
export const imporCsvSchema = z.object({
  csv: z.string().min(1, "Pilih berkas CSV terlebih dahulu").max(CSV_MAKS_BYTE, "Berkas melebihi 1 MB. Pecah menjadi beberapa berkas."),
});
