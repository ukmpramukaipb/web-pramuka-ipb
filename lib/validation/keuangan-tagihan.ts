/** Skema Zod Tagihan (QRIS statis, verifikasi manual Bendahara). Masukan berupa teks FormData; nominal rupiah bulat. */
import { z } from "zod";
import { rupiahInput } from "./keuangan";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = (pesan: string) => teks.min(1, pesan).regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format yang valid");
/** Teks opsional: kosong → null. */
const opsional = (maks: number) =>
  teks
    .max(maks, `Maksimal ${maks.toLocaleString("id-ID")} karakter`)
    .optional()
    .default("")
    .transform((v) => (v === "" ? null : v));

export const NOMINAL_TAGIHAN_MINIMAL = 1_000;
/** Batas penerima satu tagihan pilihan (cukup untuk seluruh racana). */
export const MAKS_PENERIMA_PILIHAN = 500;

export const SASARAN_TAGIHAN = ["semua", "jenjang", "pilihan"] as const;
const STATUS_BARIS = ["belum_bayar", "menunggu_verifikasi", "lunas", "dibebaskan"] as const;
export const JENJANG_TAGIHAN = ["tamu", "calon_pandega", "pandega"] as const;

const judul = teks.min(3, "Judul wajib diisi (min. 3 karakter)").max(100, "Maksimal 100 karakter");
const nominal = rupiahInput("Nominal", NOMINAL_TAGIHAN_MINIMAL, "Nominal tagihan minimal Rp1.000");

/** Daftar ID Anggota sebagai JSON array (pemilih banyak orang). Kosong → []. */
const daftarAnggota = teks
  .optional()
  .default("")
  .transform((v, ctx) => {
    if (v === "") return [] as string[];
    let data: unknown;
    try {
      data = JSON.parse(v);
    } catch {
      ctx.addIssue({ code: "custom", message: "Daftar anggota tidak valid" });
      return z.NEVER;
    }
    const hasil = z.array(z.string().uuid()).max(MAKS_PENERIMA_PILIHAN, `Maksimal ${MAKS_PENERIMA_PILIHAN} anggota`).safeParse(data);
    if (!hasil.success) {
      ctx.addIssue({ code: "custom", message: hasil.error.issues[0]?.message ?? "Daftar anggota tidak valid" });
      return z.NEVER;
    }
    return [...new Set(hasil.data)];
  });

export const buatTagihanSchema = z
  .object({
    judul,
    keterangan: opsional(500),
    nominal,
    tenggat: tanggal("Tenggat wajib diisi"),
    bukuKasId: uuid,
    sasaran: z.enum(SASARAN_TAGIHAN, { error: "Pilih siapa yang ditagih" }),
    jenjang: teks.optional().default(""),
    anggotaIds: daftarAnggota,
  })
  .superRefine((v, ctx) => {
    if (v.sasaran === "jenjang" && !(JENJANG_TAGIHAN as readonly string[]).includes(v.jenjang)) ctx.addIssue({ code: "custom", path: ["jenjang"], message: "Pilih jenjang" });
    if (v.sasaran === "pilihan" && v.anggotaIds.length === 0) ctx.addIssue({ code: "custom", path: ["anggotaIds"], message: "Pilih minimal satu anggota" });
  })
  .transform((v) => ({ ...v, jenjang: v.sasaran === "jenjang" ? (v.jenjang as (typeof JENJANG_TAGIHAN)[number]) : null }));

export const ubahTagihanSchema = z.object({
  id: uuid,
  judul,
  keterangan: opsional(500),
  nominal,
  tenggat: tanggal("Tenggat wajib diisi"),
  bukuKasId: uuid,
});

export const idTagihanSchema = z.object({ id: uuid });
export const statusTagihanSchema = z.object({ id: uuid, aksi: z.enum(["tutup", "buka"], { error: "Aksi tidak dikenal" }) });

/** Klaim "Saya sudah bayar" oleh Anggota; `id` = baris tagihan_anggota. */
export const klaimTagihanSchema = z.object({ id: uuid, catatan: opsional(300) });

export const verifikasiTagihanSchema = z
  .object({
    id: uuid,
    keputusan: z.enum(["terima", "tolak"], { error: "Pilih keputusan" }),
    bukuKasId: teks.optional().default(""),
    alasanTolak: teks.max(500, "Maksimal 500 karakter").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.keputusan === "terima" && !z.string().uuid().safeParse(v.bukuKasId).success) ctx.addIssue({ code: "custom", path: ["bukuKasId"], message: "Pilih buku kas" });
    if (v.keputusan === "tolak" && v.alasanTolak.length < 3) ctx.addIssue({ code: "custom", path: ["alasanTolak"], message: "Alasan penolakan wajib diisi" });
  });

/** Bendahara mencatat Lunas tanpa klaim (mis. bayar tunai). */
export const lunasTanpaKlaimSchema = z.object({ id: uuid, bukuKasId: uuid, catatan: opsional(300) });

export const bebaskanTagihanSchema = z.object({ id: uuid, alasan: teks.min(3, "Alasan wajib diisi (min. 3 karakter)").max(300, "Maksimal 300 karakter") });

/** Teks pendamping gambar QRIS. Gambar dikirim lewat field berkas `qris`. */
export const qrisSchema = z.object({ namaPenerima: opsional(80), catatan: opsional(300) });

/** Parameter URL halaman rincian tagihan; nilai tak dikenal dibuang. */
export function bacaFilterRincian(q: Record<string, string | string[] | undefined>) {
  const satu = (k: string) => {
    const v = q[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s && s.trim() ? s.trim() : undefined;
  };
  const status = satu("status");
  const dikenal = (s: string | undefined): s is (typeof STATUS_BARIS)[number] => (STATUS_BARIS as readonly (string | undefined)[]).includes(s);
  return {
    status: dikenal(status) ? status : undefined,
    q: satu("q")?.slice(0, 60),
  };
}
