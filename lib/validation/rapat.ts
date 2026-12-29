/** Skema Zod formulir Modul Rapat & Presensi (Req 5–9). Masukan berupa teks FormData. */
import { z } from "zod";
import { butuhBidang, JENIS_RAPAT } from "@/lib/domain/rapat";

const teks = z.string().trim();
const uuid = teks.uuid("Pilihan tidak valid");
const kosongJadiNull = <T extends z.ZodType<unknown, string>>(inner: T) => teks.transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), inner]));

/** `datetime-local` (YYYY-MM-DDTHH:mm) dibaca sebagai waktu WIB (UTC+7). */
export function parseWaktuWIB(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  // Dibangun sebagai jam dinding WIB di UTC, diperiksa agar tidak melimpah (mis. 31 Februari), lalu digeser −7 jam.
  const dinding = new Date(Date.UTC(y, mo - 1, d, h, mi));
  if (dinding.getUTCFullYear() !== y || dinding.getUTCMonth() !== mo - 1 || dinding.getUTCDate() !== d || dinding.getUTCHours() !== h || dinding.getUTCMinutes() !== mi) return null;
  return new Date(dinding.getTime() - 7 * 3_600_000);
}

/** Format Date → nilai `datetime-local` dalam WIB. */
export function keInputWaktuWIB(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

const waktu = (pesan: string) =>
  teks
    .min(1, pesan)
    .transform((v, ctx) => {
      const w = parseWaktuWIB(v);
      if (!w) {
        ctx.addIssue({ code: "custom", message: "Isi waktu dengan format yang valid" });
        return z.NEVER;
      }
      return w;
    });

const rapatDasar = {
  jenisRapat: z.enum(JENIS_RAPAT, { error: "Pilih jenis rapat" }),
  judul: teks.min(3, "Judul wajib diisi (min. 3 karakter)").max(160, "Maksimal 160 karakter"),
  mulai: waktu("Waktu mulai wajib diisi"),
  selesai: waktu("Waktu selesai wajib diisi"),
  lokasi: kosongJadiNull(z.string().max(200, "Maksimal 200 karakter")),
  tautan: kosongJadiNull(z.string().url("Masukkan tautan yang valid, mis. https://meet.google.com/…").max(300)),
  agenda: teks.min(3, "Agenda wajib diisi").max(2000, "Maksimal 2.000 karakter"),
  bidangId: kosongJadiNull(z.string().uuid("Pilihan tidak valid")),
};

type RapatDasar = { jenisRapat: (typeof JENIS_RAPAT)[number]; mulai: Date; selesai: Date; lokasi: string | null; tautan: string | null; bidangId: string | null };

function periksaRapat(v: RapatDasar, ctx: z.RefinementCtx) {
  if (v.selesai.getTime() <= v.mulai.getTime()) ctx.addIssue({ code: "custom", path: ["selesai"], message: "Waktu selesai harus setelah waktu mulai" });
  if (!v.lokasi && !v.tautan) ctx.addIssue({ code: "custom", path: ["lokasi"], message: "Isi lokasi atau tautan rapat daring" });
  if (butuhBidang(v.jenisRapat) && !v.bidangId) ctx.addIssue({ code: "custom", path: ["bidangId"], message: "Pilih bidang untuk Rapat Bidang" });
}

export const rapatBaruSchema = z.object(rapatDasar).superRefine(periksaRapat);
export const ubahRapatSchema = z.object({ id: uuid, ...rapatDasar }).superRefine(periksaRapat);

export const batalkanRapatSchema = z.object({
  id: uuid,
  alasan: teks.min(5, "Tuliskan alasan pembatalan (min. 5 karakter)").max(300, "Maksimal 300 karakter"),
});

export const rapatIdSchema = z.object({ rapatId: uuid });

/** Presensi lewat kode (token QR atau 6 karakter). */
export const kodePresensiSchema = z.object({
  kode: teks.min(1, "Masukkan kode presensi").max(400, "Kode terlalu panjang"),
  rapatId: z.string().uuid().optional(),
});

export const koreksiPresensiSchema = z.object({
  rapatId: uuid,
  anggotaId: uuid,
  status: z.enum(["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"], { error: "Pilih status presensi" }),
  alasan: teks.min(5, "Alasan koreksi wajib diisi (min. 5 karakter)").max(300, "Maksimal 300 karakter"),
});

export const izinSchema = z.object({
  rapatId: uuid,
  jenis: z.enum(["Izin", "Sakit"], { error: "Pilih jenis izin" }),
  alasan: teks.min(5, "Tuliskan alasan (min. 5 karakter)").max(500, "Maksimal 500 karakter"),
});

export const keputusanIzinSchema = z
  .object({
    izinId: uuid,
    keputusan: z.enum(["setujui", "tolak"]),
    alasanTolak: teks.max(300, "Maksimal 300 karakter").optional().default(""),
  })
  .superRefine((v, ctx) => {
    if (v.keputusan === "tolak" && v.alasanTolak.length < 5) ctx.addIssue({ code: "custom", path: ["alasanTolak"], message: "Alasan penolakan wajib diisi (min. 5 karakter)" });
  });

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
export const butirTindakLanjutSchema = z.object({
  uraian: teks.min(3, "Uraian tindak lanjut wajib diisi").max(200, "Maksimal 200 karakter"),
  penanggungJawabId: uuid,
  tenggat: teks.regex(TANGGAL, "Isi tenggat dengan format YYYY-MM-DD"),
});

/** Kotak centang/Switch FormData: "on" (atau "true"/"1") = dicentang; tidak terkirim = tidak. */
const centang = z
  .union([z.literal("on"), z.literal("true"), z.literal("1"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true" || v === "1");

export const PESAN_RISALAH_KOSONG = "Tulis isi risalah atau lampirkan berkas notulensi.";

/**
 * Risalah boleh berupa teks saja, berkas notulensi saja, atau keduanya. `adaLampiran` = lampiran yang tersisa
 * setelah disimpan (berkas baru, atau berkas lama yang tidak dihapus). Tanpa lampiran, teks minimal 10 karakter.
 * Mengembalikan pesan galat untuk field `isi`, atau null bila sah.
 */
export function periksaIsiRisalah(isi: string, adaLampiran: boolean): string | null {
  if (adaLampiran) return null;
  if (isi.trim() === "") return PESAN_RISALAH_KOSONG;
  if (isi.trim().length < 10) return "Risalah wajib diisi (min. 10 karakter)";
  return null;
}

export const risalahSchema = z.object({
  rapatId: uuid,
  /** Boleh kosong bila ada lampiran notulensi; aturan "isi atau lampiran" di `periksaIsiRisalah`. */
  isi: teks.max(20000, "Maksimal 20.000 karakter").optional().default(""),
  /** Hapus lampiran notulensi yang ada (diabaikan bila berkas baru ikut dikirim, karena berkas baru menggantikannya). */
  hapusLampiran: centang,
  /** JSON array butir tindak lanjut BARU; setiap butir menjadi satu Tugas. */
  tindakLanjut: teks
    .optional()
    .default("[]")
    .transform((v, ctx) => {
      try {
        const data: unknown = JSON.parse(v || "[]");
        const hasil = z.array(butirTindakLanjutSchema).max(20, "Maksimal 20 butir per penyimpanan").safeParse(data);
        if (!hasil.success) {
          ctx.addIssue({ code: "custom", message: hasil.error.issues[0]?.message ?? "Butir tindak lanjut tidak valid" });
          return z.NEVER;
        }
        return hasil.data;
      } catch {
        ctx.addIssue({ code: "custom", message: "Butir tindak lanjut tidak valid" });
        return z.NEVER;
      }
    }),
  terbitkan: centang,
});

export type RapatBaruInput = z.output<typeof rapatBaruSchema>;
export type RisalahInput = z.output<typeof risalahSchema>;
