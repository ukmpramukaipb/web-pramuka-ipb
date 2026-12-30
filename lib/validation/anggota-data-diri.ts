/**
 * Data diri tambahan Anggota (fitur "Lengkapi data diri"): pilihan, label, batas, dan skema Zod per kolom.
 * Dipakai formulir Anggota sendiri di Profil dan formulir buku induk Sekretaris agar aturannya sama.
 * Hanya impor relatif (tanpa alias `@/`) sehingga aman dimuat Client Component maupun skrip.
 */
import { z } from "zod";

/** Nilai sama dengan label agama pada rincian SKU butir 1 (`RINCIAN_KEAGAMAAN_SKU`); "Protestan" tampil "Kristen Protestan". */
export const AGAMA = ["Islam", "Protestan", "Katolik", "Hindu", "Buddha", "Konghucu"] as const;
export type Agama = (typeof AGAMA)[number];
export const LABEL_AGAMA: Record<Agama, string> = {
  Islam: "Islam",
  Protestan: "Kristen Protestan",
  Katolik: "Katolik",
  Hindu: "Hindu",
  Buddha: "Buddha",
  Konghucu: "Konghucu",
};

export const GOLONGAN_DARAH = ["A", "B", "AB", "O", "tidak_tahu"] as const;
export type GolonganDarah = (typeof GOLONGAN_DARAH)[number];
export const LABEL_GOLONGAN_DARAH: Record<GolonganDarah, string> = { A: "A", B: "B", AB: "AB", O: "O", tidak_tahu: "Belum tahu" };

export const BATAS_DATA_DIRI = {
  tempatLahir: 80,
  alamatDomisili: 300,
  kontakDaruratNama: 120,
  kontakDaruratHubungan: 40,
  telepon: 20,
  catatanKesehatan: 500,
} as const;

export const USIA_MIN = 15;
export const USIA_MAKS = 80;

export const PESAN_DATA_DIRI = {
  telepon: "Isi nomor telepon Indonesia yang valid, mis. 0812 3456 7890",
  whatsapp: "Isi nomor WhatsApp yang valid, mis. 0812 3456 7890",
  tanggalLahir: "Isi tanggal lahir yang benar",
  tanggalLahirDepan: "Tanggal lahir tidak boleh di masa depan",
  usia: `Periksa tahun lahir: usia harus antara ${USIA_MIN} dan ${USIA_MAKS} tahun`,
  agama: "Pilih agama dari daftar",
  golonganDarah: "Pilih golongan darah dari daftar",
  daruratNama: "Isi juga nama kontak darurat",
  daruratTelepon: "Isi juga nomor telepon kontak darurat",
  nimTerkunci: "NIM Anda sudah tercatat dan tidak bisa diubah sendiri. Minta Sekretaris bila NIM salah.",
  nimDipakai: "NIM ini sudah tercatat atas nama anggota lain. Periksa kembali, atau hubungi Sekretaris.",
} as const;

/** Hari ini menurut WIB (UTC+7), `YYYY-MM-DD`; sama dengan `hariIni()` di lib/services/organisasi/types. */
function hariIniWib(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

function tanggalAda(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Usia genap (tahun) pada tanggal `hari` untuk orang yang lahir `lahir`; keduanya `YYYY-MM-DD`. */
export function usiaPada(lahir: string, hari: string): number {
  const [ly, lm, ld] = lahir.split("-").map(Number) as [number, number, number];
  const [hy, hm, hd] = hari.split("-").map(Number) as [number, number, number];
  return hy - ly - (hm < lm || (hm === lm && hd < ld) ? 1 : 0);
}

/** Buang spasi, tanda hubung, titik, dan kurung sebelum nomor telepon diperiksa. */
export const rapikanTelepon = (v: string) => v.replace(/[\s().-]/g, "");
/** Telepon Indonesia (HP atau rumah): awalan 0, 62, atau +62, lalu 8–13 angka. */
export const TELEPON_REGEX = /^(?:\+62|62|0)[1-9][0-9]{7,12}$/;
/** Nomor HP/WhatsApp Indonesia: 08…, 628…, atau +628…; 10–13 angka bila berawalan 0. */
export const WHATSAPP_REGEX = /^(?:\+62|62|0)8[1-9][0-9]{7,10}$/;

const teks = z.string().trim();
const maks = (n: number) => z.string().max(n, `Maksimal ${n} karakter`);

/**
 * Kolom opsional formulir: tidak dikirim → `undefined` (nilai lama tidak diubah), dikirim kosong → `null`
 * (dikosongkan). Formulir yang menyembunyikan kolom (mis. data kesehatan) tidak menghapus isinya.
 */
const opsional = <T extends z.ZodType<unknown, string>>(inner: T) =>
  teks
    .transform((v) => (v === "" ? null : v))
    .pipe(z.union([z.null(), inner]))
    .optional();

export const teleponSchema = maks(BATAS_DATA_DIRI.telepon).refine((v) => TELEPON_REGEX.test(rapikanTelepon(v)), PESAN_DATA_DIRI.telepon);
export const whatsappSchema = teks
  .min(1, "Kolom wajib kosong")
  .max(BATAS_DATA_DIRI.telepon, `Maksimal ${BATAS_DATA_DIRI.telepon} karakter`)
  .refine((v) => WHATSAPP_REGEX.test(rapikanTelepon(v)), PESAN_DATA_DIRI.whatsapp);

/** Tanggal lahir: tanggal yang ada, tidak di masa depan, dan usia wajar (15–80 tahun) menurut hari ini WIB. */
export const tanggalLahirSchema = z.string().superRefine((v, ctx) => {
  if (!tanggalAda(v)) {
    ctx.addIssue({ code: "custom", message: PESAN_DATA_DIRI.tanggalLahir });
    return;
  }
  const hari = hariIniWib();
  if (v > hari) {
    ctx.addIssue({ code: "custom", message: PESAN_DATA_DIRI.tanggalLahirDepan });
    return;
  }
  const usia = usiaPada(v, hari);
  if (usia < USIA_MIN || usia > USIA_MAKS) ctx.addIssue({ code: "custom", message: PESAN_DATA_DIRI.usia });
});

/** Kolom data diri tambahan; semuanya opsional dan boleh diisi bertahap. */
export const fieldDataDiriTambahan = {
  tempatLahir: opsional(maks(BATAS_DATA_DIRI.tempatLahir)),
  tanggalLahir: opsional(tanggalLahirSchema),
  agama: opsional(z.enum(AGAMA, { error: PESAN_DATA_DIRI.agama })),
  alamatDomisili: opsional(maks(BATAS_DATA_DIRI.alamatDomisili)),
  kontakDaruratNama: opsional(maks(BATAS_DATA_DIRI.kontakDaruratNama)),
  kontakDaruratHubungan: opsional(maks(BATAS_DATA_DIRI.kontakDaruratHubungan)),
  kontakDaruratTelepon: opsional(teleponSchema),
  golonganDarah: opsional(z.enum(GOLONGAN_DARAH, { error: PESAN_DATA_DIRI.golonganDarah })),
  catatanKesehatan: opsional(maks(BATAS_DATA_DIRI.catatanKesehatan)),
};

/** Nama dan nomor kontak darurat saling melengkapi. Kolom yang tidak dikirim (`undefined`) tidak diperiksa. */
export function cekKontakDarurat(v: { kontakDaruratNama?: string | null; kontakDaruratTelepon?: string | null }, ctx: z.RefinementCtx): void {
  if (v.kontakDaruratNama && v.kontakDaruratTelepon === null) ctx.addIssue({ code: "custom", path: ["kontakDaruratTelepon"], message: PESAN_DATA_DIRI.daruratTelepon });
  if (v.kontakDaruratTelepon && v.kontakDaruratNama === null) ctx.addIssue({ code: "custom", path: ["kontakDaruratNama"], message: PESAN_DATA_DIRI.daruratNama });
}
