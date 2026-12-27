/** Skema Zod Modul Keuangan (Req 17–21). Masukan berupa teks FormData; nominal rupiah bulat. */
import { z } from "zod";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const tanggal = (pesan: string) => teks.min(1, pesan).regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format yang valid");
const kosongJadiNull = <T extends z.ZodType<unknown, string>>(inner: T) => teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));

/** Batas atas nominal: 13 digit (< 2^53) agar aman sebagai bilangan bulat JS. */
const MAKS_DIGIT = 13;

/** "Rp 1.500.000" / "1500000" → bilangan bulat rupiah. `minimal` = batas bawah nilai. */
export function rupiahInput(nama: string, minimal = 1, pesanMinimal?: string) {
  return teks
    .min(1, `${nama} wajib diisi`)
    .transform((v, ctx) => {
      const digit = v.replace(/[Rp\s.]/gi, "");
      if (!new RegExp(`^\\d{1,${MAKS_DIGIT}}$`).test(digit)) {
        ctx.addIssue({ code: "custom", message: `Isi ${nama.toLowerCase()} dengan angka rupiah bulat, tanpa koma` });
        return z.NEVER;
      }
      const n = Number(digit);
      if (n < minimal) {
        ctx.addIssue({ code: "custom", message: pesanMinimal ?? `${nama} minimal ${minimal.toLocaleString("id-ID")} rupiah` });
        return z.NEVER;
      }
      return n;
    });
}

/** Kotak centang HTML: "on" / "1" / "true" → true, selain itu false. */
const centang = teks
  .optional()
  .default("")
  .transform((v) => ["on", "1", "true"].includes(v.toLowerCase()));

export const JENIS_TRANSAKSI = ["Pemasukan", "Pengeluaran"] as const;

/** Kategori Pemasukan/Pengeluaran yang dapat dipilih Bendahara. "Iuran" sengaja tidak ada: hanya lewat modul Iuran (Req 20.4). */
export const KATEGORI_PEMASUKAN = ["Donasi", "Hibah", "Sponsor", "Pendaftaran Kegiatan", "Lainnya"] as const;
export const KATEGORI_PENGELUARAN = [
  "Konsumsi",
  "Transport",
  "Akomodasi",
  "ATK & Cetak",
  "Perlengkapan",
  "Publikasi",
  "Sewa & Utilitas",
  "Langganan & Domain",
  "Rapat",
  "Lainnya",
] as const;

const kategori = teks.min(2, "Pilih kategori").max(60, "Maksimal 60 karakter");
const keterangan = teks.min(3, "Keterangan wajib diisi (min. 3 karakter)").max(300, "Maksimal 300 karakter");
const alasan = (pesan: string) => teks.min(3, pesan).max(500, "Maksimal 500 karakter");

export const transaksiBaruSchema = z
  .object({
    bukuKasId: uuid,
    tanggal: tanggal("Tanggal wajib diisi"),
    jenis: z.enum(JENIS_TRANSAKSI, { error: "Pilih jenis transaksi" }),
    nominal: rupiahInput("Nominal"),
    kategori,
    keterangan,
    kegiatanId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
    konfirmasiNegatif: centang,
  })
  .superRefine((v, ctx) => {
    if (v.kategori === "Iuran") ctx.addIssue({ code: "custom", path: ["kategori"], message: "Catat iuran lewat halaman Iuran agar identitas pembayar terlindungi" });
  });

export const ubahTransaksiSchema = z
  .object({
    id: uuid,
    tanggal: tanggal("Tanggal wajib diisi"),
    nominal: rupiahInput("Nominal"),
    kategori,
    keterangan,
    kegiatanId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
    alasan: alasan("Alasan perubahan wajib diisi (min. 3 karakter)"),
    konfirmasiNegatif: centang,
  })
  .superRefine((v, ctx) => {
    if (v.kategori === "Iuran") ctx.addIssue({ code: "custom", path: ["kategori"], message: "Catat iuran lewat halaman Iuran agar identitas pembayar terlindungi" });
  });

export const batalTransaksiSchema = z.object({ id: uuid, alasan: alasan("Alasan pembatalan wajib diisi (min. 3 karakter)") });
export const buktiTransaksiSchema = z.object({ id: uuid });

/* ---------------- Anggaran dan Pengajuan_Dana ---------------- */

export const anggaranSchema = z.object({ kegiatanId: uuid, nominal: rupiahInput("Anggaran", 0) });

const posBiayaSchema = z.object({
  pos: z.string().trim().min(2, "Nama pos biaya wajib diisi").max(120, "Maksimal 120 karakter"),
  nominal: z.number({ error: "Nominal pos biaya wajib angka" }).int("Nominal pos biaya harus bilangan bulat").positive("Nominal pos biaya harus lebih dari 0").max(10 ** MAKS_DIGIT - 1),
});

/** JSON `[{pos, nominal}]` dari editor rincian pos biaya. */
const rincianPos = teks
  .optional()
  .default("[]")
  .transform((v, ctx) => {
    try {
      const hasil = z.array(posBiayaSchema).min(1, "Tambahkan minimal satu pos biaya").max(30, "Maksimal 30 pos biaya").safeParse(JSON.parse(v || "[]"));
      if (!hasil.success) {
        ctx.addIssue({ code: "custom", message: hasil.error.issues[0]?.message ?? "Rincian pos biaya tidak valid" });
        return z.NEVER;
      }
      return hasil.data;
    } catch {
      ctx.addIssue({ code: "custom", message: "Rincian pos biaya tidak valid" });
      return z.NEVER;
    }
  });

export const pengajuanBaruSchema = z.object({
  kegiatanId: uuid,
  posBiaya: rincianPos,
  tanggalDibutuhkan: tanggal("Tanggal dibutuhkan wajib diisi"),
});

export const putusPengajuanSchema = z
  .object({
    id: uuid,
    keputusan: z.enum(["setujui", "tolak"], { error: "Pilih keputusan" }),
    alasanTolak: teks.max(500, "Maksimal 500 karakter").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.keputusan === "tolak" && v.alasanTolak.length < 3) ctx.addIssue({ code: "custom", path: ["alasanTolak"], message: "Alasan penolakan wajib diisi" });
  });

export const cairkanPengajuanSchema = z.object({
  id: uuid,
  bukuKasId: uuid,
  tanggal: tanggal("Tanggal pencairan wajib diisi"),
  konfirmasiNegatif: centang,
});

/* ---------------- Iuran ---------------- */

export const NOMINAL_IURAN_MINIMAL = 1_000;

export const nominalIuranSchema = z.object({ nominal: rupiahInput("Nominal iuran", NOMINAL_IURAN_MINIMAL, "Nominal iuran minimal Rp1.000") });
export const bayarIuranSchema = z.object({ id: uuid });
export const verifikasiIuranSchema = z
  .object({
    id: uuid,
    keputusan: z.enum(["terima", "tolak"], { error: "Pilih keputusan" }),
    alasanTolak: teks.max(500, "Maksimal 500 karakter").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.keputusan === "tolak" && v.alasanTolak.length < 3) ctx.addIssue({ code: "custom", path: ["alasanTolak"], message: "Alasan penolakan wajib diisi" });
  });
export const buktiIuranSchema = z.object({ id: uuid });

/* ---------------- Laporan ---------------- */

export const laporanQuerySchema = z
  .object({
    dari: tanggal("Tanggal awal wajib diisi"),
    sampai: tanggal("Tanggal akhir wajib diisi"),
    buku: kosongJadiNull(z.string().uuid("Pilihan tidak valid")).optional().default(null),
  })
  .superRefine((v, ctx) => {
    if (v.sampai < v.dari) ctx.addIssue({ code: "custom", path: ["sampai"], message: "Tanggal akhir tidak boleh sebelum tanggal awal" });
  });

export const laporanKegiatanQuerySchema = z.object({ kegiatan: uuid });

/* ---------------- Filter Transparansi ---------------- */

/** Parameter URL halaman transparansi; nilai tak dikenal dibuang, bukan menjadi galat. */
export function bacaFilterTransparansi(q: Record<string, string | string[] | undefined>) {
  const satu = (k: string) => {
    const v = q[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s && s.trim() ? s.trim() : undefined;
  };
  const bulan = satu("bulan");
  const halaman = Number(satu("page"));
  return {
    bulan: bulan && /^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) ? bulan : undefined,
    kategori: satu("kategori")?.slice(0, 60),
    bukuKas: satu("buku")?.slice(0, 64),
    kegiatan: satu("kegiatan")?.slice(0, 64),
    halaman: Number.isInteger(halaman) && halaman >= 1 ? halaman : 1,
  };
}

export type FilterTransparansi = ReturnType<typeof bacaFilterTransparansi>;
