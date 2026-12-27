/** Skema Zod Modul Request Desain dan Konten Publik (Req 22–24, 28.2). Masukan berupa teks FormData. */
import { z } from "zod";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = (pesan: string) => teks.min(1, pesan).regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format yang valid");
const centang = teks
  .optional()
  .default("")
  .transform((v) => ["on", "1", "true"].includes(v.toLowerCase()));

export const JENIS_MATERI = ["poster", "feed_instagram", "story", "banner", "sertifikat", "video_pendek", "lainnya"] as const;
export type JenisMateri = (typeof JENIS_MATERI)[number];

export const LABEL_JENIS_MATERI: Record<JenisMateri, string> = {
  poster: "Poster",
  feed_instagram: "Feed Instagram",
  story: "Story",
  banner: "Banner",
  sertifikat: "Sertifikat",
  video_pendek: "Video pendek",
  lainnya: "Lainnya",
};

/** `bidang:<uuid>` atau `kegiatan:<uuid>`: pemohon bertindak atas nama salah satunya (Req 22.1). */
export const untukSchema = teks
  .min(1, "Pilih Bidang atau Kegiatan pemohon")
  .transform((v, ctx) => {
    const [jenis, id] = v.split(":");
    if ((jenis !== "bidang" && jenis !== "kegiatan") || !z.string().uuid().safeParse(id).success) {
      ctx.addIssue({ code: "custom", message: "Pilihan Bidang atau Kegiatan tidak valid" });
      return z.NEVER;
    }
    return { jenis, id: id! } as { jenis: "bidang" | "kegiatan"; id: string };
  });

export const requestBaruSchema = z.object({
  jenisMateri: z.enum(JENIS_MATERI, { error: "Pilih jenis materi" }),
  judul: teks.min(3, "Judul wajib diisi (min. 3 karakter)").max(150, "Maksimal 150 karakter"),
  untuk: untukSchema,
  isiTeks: teks.min(5, "Isi teks wajib diisi").max(5000, "Maksimal 5.000 karakter"),
  ukuranPlatform: teks.min(2, "Ukuran atau platform wajib diisi").max(120, "Maksimal 120 karakter"),
  tenggat: tanggal("Tenggat wajib diisi"),
  alasanMendesak: teks.max(500, "Maksimal 500 karakter").optional().default(""),
  tandaiMendesak: centang,
});
export type RequestBaruInput = z.output<typeof requestBaruSchema>;

const idSchema = z.object({ id: uuid });

export const terimaSchema = idSchema.extend({ pengerjaId: teks.min(1, "Tunjuk satu Staf Huminfo sebagai pengerja").uuid("Pilihan tidak valid") });
export const tolakSchema = idSchema.extend({ alasan: teks.min(3, "Alasan penolakan wajib diisi").max(500, "Maksimal 500 karakter") });
export const revisiSchema = idSchema.extend({ catatan: teks.min(3, "Catatan revisi wajib diisi").max(1000, "Maksimal 1.000 karakter") });
export const aksiSederhanaSchema = idSchema;
export const versiSchema = idSchema.extend({ catatan: teks.max(500, "Maksimal 500 karakter").optional().default("") });

/** Aksi lewat API HTTP (`POST /api/desain/[id]/aksi`). */
export const AKSI_API = ["terima", "tolak", "mulai", "minta_revisi", "setujui", "selesaikan"] as const;
export const aksiApiSchema = z.object({
  aksi: z.enum(AKSI_API, { error: "Aksi tidak dikenal" }),
  pengerjaId: teks.optional().default(""),
  alasan: teks.optional().default(""),
  catatan: teks.optional().default(""),
});

/* ---------------- Konten publik ---------------- */

export const JENIS_KONTEN = ["berita", "galeri"] as const;
export type JenisKonten = (typeof JENIS_KONTEN)[number];

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Judul → slug URL (huruf kecil, tanpa aksen, dipisah tanda hubung). */
export function buatSlug(judul: string): string {
  return judul
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** ID gambar konten (UUID unggahan, atau nama berkas lama tanpa ekstensi). */
export const ID_MEDIA_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

/** Satu foto dalam daftar urut editor; foto pertama menjadi sampul. */
export const mediaKontenSchema = z.object({
  id: z.string().regex(ID_MEDIA_REGEX, "Foto tidak valid"),
  path: z.string().min(1).max(300),
  pathKecil: z.string().max(300).optional(),
  nama: z.string().max(200).optional().default(""),
  keterangan: z.string().trim().max(300, "Keterangan foto maksimal 300 karakter").optional().default(""),
  lebar: z.number().int().positive().max(20000).optional(),
  tinggi: z.number().int().positive().max(20000).optional(),
});
export type MediaKontenInput = z.output<typeof mediaKontenSchema>;

/** Panjang teks yang terbaca (tanpa tag HTML) untuk aturan minimal isi. */
const panjangTeks = (isi: string) =>
  isi
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, " ")
    .trim().length;

/**
 * Simpan berita/galeri. `media` (JSON) = daftar foto lengkap sesuai urutan editor; bila tidak dikirim, foto lama
 * dipertahankan. `slug` hanya diisi bila pengguna mengubah alamat di "Pengaturan lanjutan"; kosong = otomatis.
 * `terbitPada` = jam dinding WIB `YYYY-MM-DDTHH:mm` (tanggal di masa depan = terjadwal). `versi` = `diperbaruiPada`
 * yang dimuat editor, untuk mencegah menimpa perubahan pengurus lain.
 */
export const kontenSchema = z
  .object({
    id: teks.optional().default(""),
    jenis: z.enum(JENIS_KONTEN, { error: "Pilih jenis konten" }),
    judul: teks.min(3, "Judul wajib diisi (min. 3 karakter)").max(150, "Maksimal 150 karakter"),
    slug: teks.max(90, "Maksimal 90 karakter").optional().default(""),
    isi: teks.max(100_000, "Isi terlalu panjang. Pecah menjadi dua berita.").optional().default(""),
    formatIsi: z.enum(["teks", "html"]).optional().default("teks"),
    terbit: centang,
    terbitPada: teks.optional().default(""),
    media: teks.optional(),
    versi: teks.optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.slug && !SLUG_REGEX.test(v.slug)) ctx.addIssue({ code: "custom", path: ["slug"], message: "Alamat hanya boleh berisi huruf kecil, angka, dan tanda hubung" });
    const panjang = v.formatIsi === "html" ? panjangTeks(v.isi) : v.isi.length;
    if (v.jenis === "berita" && panjang < 10) ctx.addIssue({ code: "custom", path: ["isi"], message: "Isi berita wajib diisi (min. 10 karakter)" });
    if (panjang > 20_000) ctx.addIssue({ code: "custom", path: ["isi"], message: "Isi maksimal 20.000 karakter. Pecah menjadi dua berita." });
    if (v.terbitPada && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v.terbitPada)) ctx.addIssue({ code: "custom", path: ["terbitPada"], message: "Isi tanggal dan jam terbit dengan benar" });
  })
  .transform((v, ctx) => {
    let media: MediaKontenInput[] | null = null;
    if (v.media !== undefined && v.media !== "") {
      let mentah: unknown;
      try {
        mentah = JSON.parse(v.media);
      } catch {
        mentah = null;
      }
      const hasil = z.array(mediaKontenSchema).max(50).safeParse(mentah);
      if (!hasil.success) {
        ctx.addIssue({ code: "custom", path: ["media"], message: "Daftar foto tidak terbaca. Muat ulang halaman lalu coba lagi." });
        return z.NEVER;
      }
      media = hasil.data;
    }
    return { ...v, id: v.id || null, slug: v.slug || null, media, versi: v.versi || null };
  });
export type KontenInput = z.output<typeof kontenSchema>;

/** Unggah satu foto konten (`POST /api/konten/gambar`). */
export const kontenGambarSchema = z.object({
  kontenId: uuid,
  nama: teks.max(200).optional().default(""),
  lebar: teks.regex(/^\d{1,5}$/, "Ukuran foto tidak valid").transform(Number),
  tinggi: teks.regex(/^\d{1,5}$/, "Ukuran foto tidak valid").transform(Number),
});
/** Buang foto yang baru diunggah tetapi belum tersimpan di konten (`DELETE /api/konten/gambar`). */
export const kontenGambarHapusSchema = z.object({ kontenId: uuid, id: z.string().regex(ID_MEDIA_REGEX, "Foto tidak valid") });

export const kontenIdSchema = z.object({ id: uuid });
export const kontenTerbitSchema = z.object({ id: uuid, terbit: centang });
export const kontenMediaSchema = z.object({ id: uuid, n: teks.regex(/^\d{1,3}$/, "Gambar tidak valid").transform(Number) });
