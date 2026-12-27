/** Skema Zod Modul Kegiatan dan Tugas (Req 10, 11). Masukan berupa teks FormData. */
import { z } from "zod";
import { STATUS_KEGIATAN } from "@/lib/domain/kegiatan";
import { parseWaktuWIB } from "./rapat";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = (pesan: string) => teks.min(1, pesan).regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format yang valid");
const kosongJadiNull = <T extends z.ZodType<unknown, string>>(inner: T) => teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));

/** "Rp 1.500.000" / "1500000" → bilangan bulat rupiah ≥ 0. */
const rupiah = teks
  .min(1, "Perkiraan anggaran wajib diisi")
  .transform((v, ctx) => {
    const digit = v.replace(/[Rp\s.]/gi, "");
    if (!/^\d{1,13}$/.test(digit)) {
      ctx.addIssue({ code: "custom", message: "Isi perkiraan anggaran dengan angka rupiah" });
      return z.NEVER;
    }
    return Number(digit);
  });

const programDasar = {
  bidangId: uuid,
  nama: teks.min(3, "Nama program wajib diisi (min. 3 karakter)").max(160, "Maksimal 160 karakter"),
  tujuan: teks.min(3, "Tujuan wajib diisi").max(1000, "Maksimal 1.000 karakter"),
  sasaran: teks.min(3, "Sasaran wajib diisi").max(1000, "Maksimal 1.000 karakter"),
  perkiraanWaktu: teks.min(2, "Perkiraan waktu wajib diisi").max(120, "Maksimal 120 karakter"),
  perkiraanAnggaran: rupiah,
};

export const programBaruSchema = z.object(programDasar);
export const ubahProgramSchema = z.object({ id: uuid, ...programDasar });
export const sahkanProgramSchema = z.object({ id: uuid });

const anggotaRekaSchema = z.object({ anggotaId: uuid, jabatan: kosongJadiNull(z.string().max(80, "Maksimal 80 karakter")).optional().default(null) });

/** JSON array `[{anggotaId, jabatan}]` dari editor susunan Reka_Kerja. */
const susunanReka = teks
  .optional()
  .default("[]")
  .transform((v, ctx) => {
    try {
      const hasil = z.array(anggotaRekaSchema).max(60, "Maksimal 60 anggota").safeParse(JSON.parse(v || "[]"));
      if (!hasil.success) {
        ctx.addIssue({ code: "custom", message: hasil.error.issues[0]?.message ?? "Susunan Reka Kerja tidak valid" });
        return z.NEVER;
      }
      return hasil.data;
    } catch {
      ctx.addIssue({ code: "custom", message: "Susunan Reka Kerja tidak valid" });
      return z.NEVER;
    }
  });

export const kegiatanBaruSchema = z
  .object({
    nama: teks.min(3, "Nama kegiatan wajib diisi (min. 3 karakter)").max(160, "Maksimal 160 karakter"),
    programKerjaId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
    bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
    mulai: tanggal("Tanggal mulai wajib diisi"),
    selesai: tanggal("Tanggal selesai wajib diisi"),
    lokasi: teks.min(2, "Lokasi wajib diisi").max(200, "Maksimal 200 karakter"),
    ketuaRekaId: uuid,
    namaReka: teks.min(3, "Nama Reka Kerja wajib diisi").max(120, "Maksimal 120 karakter"),
    anggotaReka: susunanReka,
  })
  .superRefine((v, ctx) => {
    if (v.selesai < v.mulai) ctx.addIssue({ code: "custom", path: ["selesai"], message: "Tanggal selesai tidak boleh sebelum tanggal mulai" });
    if (!v.programKerjaId && !v.bidangId) ctx.addIssue({ code: "custom", path: ["bidangId"], message: "Pilih Program Kerja atau Bidang penyelenggara" });
  });

export const statusKegiatanSchema = z.object({
  id: uuid,
  status: z.enum(STATUS_KEGIATAN, { error: "Pilih status kegiatan" }),
});

export const laporanSchema = z.object({
  kegiatanId: uuid,
  teks: teks.min(5, "Isi laporan perkembangan (min. 5 karakter)").max(1500, "Maksimal 1.500 karakter"),
});

export const delegasiSchema = z.object({
  namaKegiatanLuar: teks.min(3, "Nama kegiatan luar wajib diisi").max(200, "Maksimal 200 karakter"),
  anggotaId: uuid,
  tanggalSelesai: tanggal("Tanggal selesai kegiatan wajib diisi"),
});

/* ---------------- Tugas ---------------- */

const tenggatWIB = teks.min(1, "Tenggat wajib diisi").transform((v, ctx) => {
  const w = parseWaktuWIB(v);
  if (!w) {
    ctx.addIssue({ code: "custom", message: "Isi tenggat dengan format yang valid" });
    return z.NEVER;
  }
  return w;
});

const tugasDasar = {
  judul: teks.min(3, "Judul tugas wajib diisi (min. 3 karakter)").max(160, "Maksimal 160 karakter"),
  deskripsi: kosongJadiNull(z.string().max(1000, "Maksimal 1.000 karakter")),
  penerimaId: uuid,
  tenggat: tenggatWIB,
  kegiatanId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
  bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
};

function periksaTugas(v: { kegiatanId: string | null; bidangId: string | null }, ctx: z.RefinementCtx) {
  if (!v.kegiatanId && !v.bidangId) ctx.addIssue({ code: "custom", path: ["bidangId"], message: "Pilih Kegiatan atau Bidang terkait" });
}

export const tugasBaruSchema = z.object(tugasDasar).superRefine(periksaTugas);
export const ubahTugasSchema = z.object({ id: uuid, ...tugasDasar }).superRefine(periksaTugas);
export const tugasIdSchema = z.object({ id: uuid });

const nilaiKualitas = teks
  .optional()
  .default("")
  .transform((v, ctx) => {
    if (v === "") return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 5) {
      ctx.addIssue({ code: "custom", message: "Nilai kualitas harus bilangan bulat 1–5" });
      return z.NEVER;
    }
    return n;
  });

const catatan = teks
  .max(500, "Maksimal 500 karakter")
  .optional()
  .default("")
  .transform((v) => (v === "" ? null : v));

export const verifikasiTugasSchema = z.object({ id: uuid, nilai: nilaiKualitas, catatan });

export const nilaiTugasSchema = z
  .object({ id: uuid, nilai: nilaiKualitas, catatan })
  .superRefine((v, ctx) => {
    if (v.nilai === null) ctx.addIssue({ code: "custom", path: ["nilai"], message: "Pilih nilai kualitas 1–5" });
  });
