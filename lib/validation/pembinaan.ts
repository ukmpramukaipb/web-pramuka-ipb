/** Skema Zod Tindak_Lanjut_Pembinaan, pertemuan pembinaan, dan keputusan Persetujuan Pembina (Req 15.6, 16.4, 16.5). */
import { z } from "zod";
import { parseWaktuWIB } from "./rapat";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const kosongJadiNull = (maks: number) => teks.max(maks, `Maksimal ${maks} karakter`).transform((v) => (v === "" ? null : v));

export const BENTUK_PEMBINAAN = ["pesan", "telepon", "pertemuan"] as const;
export const HASIL_PEMBINAAN = ["berkomitmen", "lainnya", "mengundurkan_diri", "tidak_merespons", "aktif_kembali"] as const;

export const LABEL_BENTUK: Record<(typeof BENTUK_PEMBINAAN)[number], string> = { pesan: "Pesan", telepon: "Telepon", pertemuan: "Pertemuan" };
/** Req 16.4: Bersedia aktif, Butuh pendampingan, Mengundurkan diri, Tidak merespons (+ "Sudah aktif kembali" saat pemulihan). */
export const LABEL_HASIL: Record<(typeof HASIL_PEMBINAAN)[number], string> = {
  berkomitmen: "Bersedia aktif",
  lainnya: "Butuh pendampingan",
  mengundurkan_diri: "Mengundurkan diri",
  tidak_merespons: "Tidak merespons",
  aktif_kembali: "Sudah aktif kembali",
};

export const tindakLanjutSchema = z.object({
  anggotaId: uuid,
  tanggal: teks.regex(TANGGAL, "Isi tanggal dengan format yang valid"),
  bentuk: z.enum(BENTUK_PEMBINAAN, { error: "Pilih bentuk interaksi" }),
  ringkasan: teks.min(10, "Ringkasan wajib diisi (min. 10 karakter)").max(1000, "Maksimal 1.000 karakter"),
  hasil: z.enum(HASIL_PEMBINAAN, { error: "Pilih hasil pembinaan" }),
});

export const DURASI_PERTEMUAN = ["30", "45", "60", "90"] as const;

export const jadwalPertemuanSchema = z
  .object({
    anggotaId: uuid,
    mulai: teks.min(1, "Waktu pertemuan wajib diisi").transform((v, ctx) => {
      const w = parseWaktuWIB(v);
      if (!w) {
        ctx.addIssue({ code: "custom", message: "Isi waktu dengan format yang valid" });
        return z.NEVER;
      }
      return w;
    }),
    durasi: z.enum(DURASI_PERTEMUAN, { error: "Pilih durasi pertemuan" }),
    lokasi: kosongJadiNull(200),
    tautan: teks.max(300, "Maksimal 300 karakter").transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), z.string().url("Masukkan tautan yang valid, mis. https://meet.google.com/…")])),
    agenda: teks.min(3, "Agenda wajib diisi").max(1000, "Maksimal 1.000 karakter"),
  })
  .superRefine((v, ctx) => {
    if (!v.lokasi && !v.tautan) ctx.addIssue({ code: "custom", path: ["lokasi"], message: "Isi lokasi atau tautan pertemuan daring" });
  });

export const putusanPersetujuanSchema = z.object({
  id: uuid,
  keputusan: z.enum(["setujui", "tolak"], { error: "Pilih keputusan" }),
  catatan: teks.min(5, "Catatan keputusan wajib diisi (min. 5 karakter)").max(500, "Maksimal 500 karakter"),
});
