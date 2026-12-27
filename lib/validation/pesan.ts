/** Skema Zod Modul_Pesan (Req 16.1–16.3). Masukan berupa teks FormData. */
import { z } from "zod";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");

/** Daftar ID Anggota sebagai JSON array (formulir massal) atau satu ID biasa. */
const daftarAnggota = teks.transform((v, ctx) => {
  let data: unknown;
  try {
    data = v.startsWith("[") ? JSON.parse(v) : [v];
  } catch {
    ctx.addIssue({ code: "custom", message: "Daftar penerima tidak valid" });
    return z.NEVER;
  }
  const hasil = z.array(z.string().uuid()).min(1, "Pilih minimal satu penerima").max(50, "Maksimal 50 penerima sekali kirim").safeParse(data);
  if (!hasil.success) {
    ctx.addIssue({ code: "custom", message: hasil.error.issues[0]?.message ?? "Daftar penerima tidak valid" });
    return z.NEVER;
  }
  return [...new Set(hasil.data)];
});

export const kirimPesanSchema = z.object({
  anggotaIds: daftarAnggota,
  judul: teks.min(3, "Subjek wajib diisi (min. 3 karakter)").max(120, "Maksimal 120 karakter"),
  isi: teks.min(3, "Isi pesan wajib diisi").max(2000, "Maksimal 2.000 karakter"),
});

export const balasPesanSchema = z.object({
  percakapanId: uuid,
  isi: teks.min(1, "Tulis balasan terlebih dahulu").max(2000, "Maksimal 2.000 karakter"),
});
