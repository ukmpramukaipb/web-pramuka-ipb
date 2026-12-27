/** Skema Zod wizard Ganti Kepengurusan. Rencana dikirim sebagai JSON di field `rencana`. */
import { z } from "zod";

const id = z.string().uuid("Pilihan orang tidak valid");
const tanggal = z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/, "Isi tanggal dengan format YYYY-MM-DD");

export const isiRencanaSchema = z.object({
  periode: z.object({
    nama: z.string().trim().max(40, "Nama periode maksimal 40 karakter"),
    mulai: tanggal,
    selesai: tanggal,
  }),
  inti: z.object({ Ketua_DR: id.nullable(), Pemangku_Adat: id.nullable(), Sekretaris: id.nullable(), Bendahara: id.nullable() }),
  bidang: z
    .array(
      z.object({
        kode: z
          .string()
          .trim()
          .max(30)
          .regex(/^[a-z0-9_]*$/, "Kode bidang tidak valid"),
        nama: z.string().trim().max(80, "Nama bidang maksimal 80 karakter"),
        kepala: id.nullable(),
        staf: z.array(id).max(150, "Terlalu banyak staf dalam satu bidang"),
      }),
    )
    .max(30, "Maksimal 30 bidang"),
  admin: z.object({ tambah: z.array(id).max(10), lepas: z.array(id).max(10) }),
});

export const rencanaFormSchema = z.object({
  rencana: z
    .string()
    .max(300_000, "Rencana terlalu besar")
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Data rencana rusak. Muat ulang halaman." });
        return z.NEVER;
      }
    })
    .pipe(isiRencanaSchema),
});
