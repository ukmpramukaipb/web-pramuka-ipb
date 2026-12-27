/** Skema Zod Admin Sistem (Req 2, 26.4, 28.4). Masukan berupa teks FormData. */
import { z } from "zod";
import { ROLES } from "@/lib/authz/roles";

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = teks.regex(TANGGAL, "Isi tanggal dengan format YYYY-MM-DD");
const opsionalUuid = teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().uuid("Pilihan tidak valid")]));

export const periodeSchema = z
  .object({
    nama: teks.min(1, "Nama periode wajib diisi, mis. 2026/2027").max(40, "Maksimal 40 karakter"),
    mulai: tanggal,
    selesai: tanggal,
  })
  .refine((v) => v.selesai > v.mulai, { path: ["selesai"], message: "Tanggal selesai harus setelah tanggal mulai" });

export const bidangSchema = z.object({
  periodeId: uuid,
  kode: teks
    .min(2, "Kode minimal 2 karakter")
    .max(30, "Maksimal 30 karakter")
    .transform((v) => v.toLowerCase())
    .pipe(z.string().regex(/^[a-z][a-z0-9_]*$/, "Kode hanya huruf kecil, angka, dan garis bawah, mis. rumah_tangga")),
  nama: teks.min(2, "Nama bidang wajib diisi").max(80, "Maksimal 80 karakter"),
  kepalaAnggotaId: opsionalUuid,
});

export const ubahBidangSchema = z.object({
  id: uuid,
  nama: teks.min(2, "Nama bidang wajib diisi").max(80, "Maksimal 80 karakter"),
  kepalaAnggotaId: opsionalUuid,
});

export const beriPeranSchema = z
  .object({
    userId: uuid,
    role: z.enum(ROLES, { error: "Pilih Peran" }),
    bidangId: opsionalUuid,
  })
  .refine((v) => v.role !== "Kepala_Bidang" || v.bidangId !== null, { path: ["bidangId"], message: "Kepala Bidang wajib terikat satu Bidang" });

export const cabutPeranSchema = z.object({ peranId: uuid });

export const akunBaruSchema = z.object({
  email: teks.toLowerCase().email("Masukkan alamat email yang valid"),
  nama: teks.min(2, "Nama wajib diisi").max(120, "Maksimal 120 karakter"),
});

export const statusAkunSchema = z.object({ userId: uuid, status: z.enum(["aktif", "nonaktif"]) });

const angka = (min: number, max: number, label: string) =>
  teks
    .regex(/^\d+$/, `${label} harus bilangan bulat`)
    .transform(Number)
    .pipe(z.number().int().min(min, `${label} minimal ${min}`).max(max, `${label} maksimal ${max}`));

export const pengaturanKeaktifanSchema = z
  .object({
    ambangTidakAktif: angka(0, 100, "Ambang"),
    jendelaPenilaianHari: angka(7, 365, "Jendela penilaian"),
    kehadiran: angka(0, 100, "Bobot kehadiran"),
    tugas: angka(0, 100, "Bobot tugas"),
    rekaKerja: angka(0, 100, "Bobot Reka Kerja"),
    iuran: angka(0, 100, "Bobot iuran"),
  })
  .refine((v) => v.kehadiran + v.tugas + v.rekaKerja + v.iuran === 100, {
    path: ["bobot"],
    message: "Total bobot harus tepat 100%",
  });

export const nomorSuratSchema = z.object({ formatNomorSurat: teks.min(1, "Format wajib diisi").max(80, "Maksimal 80 karakter") });

const urlOpsional = (host: RegExp, contoh: string) =>
  teks.max(200, "Maksimal 200 karakter").refine((v) => {
    if (v === "") return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && host.test(u.hostname);
    } catch {
      return false;
    }
  }, `Masukkan tautan https yang valid, mis. ${contoh}`);

export const mediaSosialSchema = z.object({
  instagram: urlOpsional(/(^|\.)instagram\.com$/, "https://instagram.com/pramukaipb"),
  youtube: urlOpsional(/(^|\.)(youtube\.com|youtu\.be)$/, "https://youtube.com/@pramukaipb"),
  tiktok: urlOpsional(/(^|\.)tiktok\.com$/, "https://tiktok.com/@pramukaipb"),
  facebook: urlOpsional(/(^|\.)facebook\.com$/, "https://facebook.com/pramukaipb"),
  emailPublik: teks.toLowerCase().email("Masukkan alamat email yang valid"),
});
