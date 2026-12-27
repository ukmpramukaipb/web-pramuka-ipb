/** Skema Zod Modul Dokumen, Surat Keluar, dan Inventaris (Req 26, 27). Masukan berupa teks FormData. */
import { z } from "zod";
import { JENIS_DOKUMEN, TINGKAT_AKSES } from "@/lib/domain/dokumen";
import { KONDISI_BARANG } from "@/lib/domain/inventaris";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const kosongJadiNull = <T extends z.ZodType<unknown, string>>(inner: T) => teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));
const tanggal = (pesan: string) => teks.min(1, pesan).regex(/^\d{4}-\d{2}-\d{2}$/, "Isi tanggal dengan format yang valid");

const jenis = z.enum(JENIS_DOKUMEN, { error: "Pilih jenis dokumen" });
const tingkatAkses = z.enum(TINGKAT_AKSES, { error: "Pilih tingkat akses" });
const keterangan = kosongJadiNull(z.string().max(500, "Maksimal 500 karakter")).optional().default(null);

/** Unggah dokumen arsip: judul, jenis, Periode, dan tingkat akses wajib (Req 26.2). */
export const unggahDokumenSchema = z.object({
  judul: teks.min(3, "Judul wajib diisi (min. 3 karakter)").max(200, "Maksimal 200 karakter"),
  jenis,
  periodeId: teks.min(1, "Pilih Periode").pipe(z.string().uuid("Pilihan tidak valid")),
  bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")).optional().default(null),
  kegiatanId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")).optional().default(null),
  tingkatAkses,
  keterangan,
});
export type UnggahDokumenInput = z.output<typeof unggahDokumenSchema>;

/** Surat Keluar: nomor dibuat sistem, jadi hanya perihal, tujuan, dan tingkat akses yang diisi. */
export const suratKeluarSchema = z.object({
  perihal: teks.min(3, "Perihal wajib diisi (min. 3 karakter)").max(200, "Maksimal 200 karakter"),
  tujuan: teks.min(2, "Tujuan surat wajib diisi").max(160, "Maksimal 160 karakter"),
  bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")).optional().default(null),
  kegiatanId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")).optional().default(null),
  tingkatAkses: tingkatAkses.optional().default("Pengurus"),
  catatan: keterangan,
});

/** Surat Masuk dicatat tanpa penomoran otomatis; nomor dari pengirim bersifat opsional. */
export const suratMasukSchema = z.object({
  perihal: teks.min(3, "Perihal wajib diisi (min. 3 karakter)").max(200, "Maksimal 200 karakter"),
  pengirim: teks.min(2, "Pengirim wajib diisi").max(160, "Maksimal 160 karakter"),
  nomorAsal: kosongJadiNull(z.string().max(80, "Maksimal 80 karakter")).optional().default(null),
  tingkatAkses: tingkatAkses.optional().default("Pengurus"),
});

export const idDokumenSchema = z.object({ id: uuid });

/** LPJ untuk Tugas "Unggah LPJ Kegiatan/Delegasi" (Req 26.5). */
export const unggahLpjSchema = z.object({
  tugasId: uuid,
  keterangan,
});

const halaman = z.coerce.number().int().min(1).catch(1);
const opsional = <T extends z.ZodType>(inner: T) => z.union([inner, z.literal("").transform(() => undefined), z.undefined()]).catch(undefined);

/** Filter daftar/pencarian dokumen dari `searchParams`; nilai tak valid diabaikan. */
export const filterDokumenSchema = z.object({
  q: z.string().trim().max(120).catch("").optional().default(""),
  jenis: opsional(jenis),
  periodeId: opsional(z.string().uuid()),
  bidangId: opsional(z.string().uuid()),
  kegiatanId: opsional(z.string().uuid()),
  page: halaman,
});
export type FilterDokumenInput = z.output<typeof filterDokumenSchema>;

/* ---------------- Inventaris ---------------- */

const kondisi = z.enum(KONDISI_BARANG, { error: "Pilih kondisi barang" });

const angkaBulat = (nama: string, min: number, maks: number) =>
  teks
    .min(1, `${nama} wajib diisi`)
    .regex(/^\d{1,7}$/, `${nama} harus bilangan bulat`)
    .transform(Number)
    .pipe(z.number().int().min(min, `${nama} minimal ${min}`).max(maks, `${nama} maksimal ${maks.toLocaleString("id-ID")}`));

const barangDasar = {
  kode: teks
    .min(2, "Kode wajib diisi")
    .max(30, "Maksimal 30 karakter")
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/, "Kode hanya huruf, angka, dan tanda hubung")),
  nama: teks.min(2, "Nama barang wajib diisi").max(120, "Maksimal 120 karakter"),
  kategori: teks.min(2, "Kategori wajib diisi").max(60, "Maksimal 60 karakter"),
  jumlahTotal: angkaBulat("Jumlah", 0, 100_000),
  kondisi,
  lokasi: kosongJadiNull(z.string().max(120, "Maksimal 120 karakter")).optional().default(null),
};

export const barangBaruSchema = z.object(barangDasar);
export const ubahBarangSchema = z.object({ id: uuid, ...barangDasar });

/** Pengajuan pinjam: barang, jumlah, tanggal pinjam, tanggal kembali, dan keperluan wajib (Req 27.2). */
export const ajukanPinjamSchema = z.object({
  barangId: uuid,
  jumlah: angkaBulat("Jumlah", 1, 100_000),
  tglPinjam: tanggal("Tanggal pinjam wajib diisi"),
  tglKembali: tanggal("Tanggal kembali wajib diisi"),
  keperluan: teks.min(3, "Keperluan wajib diisi (min. 3 karakter)").max(300, "Maksimal 300 karakter"),
});

export const putusanPinjamSchema = z.object({ id: uuid, keputusan: z.enum(["setujui", "tolak"], { error: "Pilih keputusan" }) });
export const kembalikanSchema = z.object({ id: uuid });
