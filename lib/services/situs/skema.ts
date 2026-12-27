/**
 * Validasi isian Pengaturan Situs (Zod). Masukan = objek teks dari FormData; daftar (tonggak, misi,
 * unsur lambang) dikirim sebagai JSON dalam satu field tersembunyi. Galat per butir memakai kunci
 * `nama.indeks.field` (mis. `tonggak.2.tahun`) agar formulir dapat menandai baris yang tepat.
 */
import { z } from "zod";
import { mediaSosialSchema } from "@/lib/validation/admin";
import type { MediaSosial } from "../organisasi/types";
import { InputTidakValidError } from "../errors";
import { normalisasiBaris, normalisasiTautanPeta, normalisasiWhatsApp, rapikanTelepon, teleponSah, tautanSematPeta } from "./teks";
import { BATAS, type BagianSitus, type IsiSitus, type Tonggak, type UnsurLambang } from "./types";

function teks(label: string, maks: number, wajib = true) {
  const isi = z.string().max(maks, `${label} terlalu panjang. Paling banyak ${maks} karakter.`);
  return z
    .string({ error: `${label} wajib diisi.` })
    .transform((v) => normalisasiBaris(v).trim())
    .pipe(wajib ? isi.min(1, `${label} wajib diisi.`) : isi);
}

/** Teks satu baris: baris baru diganti spasi (judul, nama, tombol). */
function teksBaris(label: string, maks: number, wajib = true) {
  const isi = z.string().max(maks, `${label} terlalu panjang. Paling banyak ${maks} karakter.`);
  return z
    .string({ error: `${label} wajib diisi.` })
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(wajib ? isi.min(1, `${label} wajib diisi.`) : isi);
}

const identitasSchema = z.object({
  namaSitus: teksBaris("Nama situs", BATAS.namaSitus),
  tagline: teksBaris("Keterangan di bawah nama", BATAS.tagline),
  racanaPutra: teksBaris("Nama racana putra", BATAS.racana),
  racanaPutri: teksBaris("Nama racana putri", BATAS.racana),
  gugusdepan: teksBaris("Nomor Gugusdepan", BATAS.gugusdepan),
});

const berandaSchema = z.object({
  judulHero: teksBaris("Judul besar", BATAS.judulHero),
  paragrafHero: teks("Paragraf pembuka", BATAS.paragrafHero),
  tombolAjakan: teksBaris("Teks tombol", BATAS.tombolAjakan),
  judulAjakan: teksBaris("Judul ajakan", BATAS.judulAjakan),
  ajakanDibuka: teks("Ajakan saat pendaftaran dibuka", BATAS.ajakan),
  ajakanDitutup: teks("Ajakan saat pendaftaran ditutup", BATAS.ajakan),
  tamuLama: teksBaris("Lama masa Tamu Racana", BATAS.jenjangLama),
  tamuIsi: teks("Penjelasan Tamu Racana", BATAS.jenjangIsi),
  calonLama: teksBaris("Lama masa Calon Pandega", BATAS.jenjangLama),
  calonIsi: teks("Penjelasan Calon Pandega", BATAS.jenjangIsi),
  pandegaLama: teksBaris("Keterangan masa Pandega", BATAS.jenjangLama),
  pandegaIsi: teks("Penjelasan Pandega", BATAS.jenjangIsi),
});

const tentangSchema = z.object({
  judul: teksBaris("Judul halaman", BATAS.judulHalaman),
  ringkasan: teks("Ringkasan", BATAS.ringkasan),
  artiPutra: teksBaris("Arti nama racana putra", BATAS.arti),
  artiPutri: teksBaris("Arti nama racana putri", BATAS.arti),
  keteranganStruktur: teks("Keterangan struktur", BATAS.keteranganStruktur, false),
});

const sejarahSchema = z.object({
  pengantar: teks("Pengantar", BATAS.pengantar, false),
  kisah: teks("Kisah racana", BATAS.kisah, false),
});

const tonggakSchema = z.object({
  tahun: teksBaris("Tahun", BATAS.tahun),
  judul: teksBaris("Judul peristiwa", BATAS.judulTonggak),
  keterangan: teks("Keterangan", BATAS.keteranganTonggak, false),
});

const visiMisiSchema = z.object({
  pengantar: teks("Pengantar", BATAS.pengantar, false),
  visi: teks("Visi", BATAS.visi),
});

const misiSchema = z.object({ teks: teks("Butir misi", BATAS.butirMisi) });

const lambangSchema = z.object({
  pengantar: teks("Pengantar", BATAS.pengantar, false),
  uraianLogo: teks("Uraian logo", BATAS.uraian, false),
  uraianAdat: teks("Uraian lambang menurut Adat", BATAS.uraian, false),
});

const unsurSchema = z.object({
  nama: teksBaris("Nama unsur", BATAS.namaUnsur),
  makna: teks("Makna", BATAS.maknaUnsur),
});

const kontakSchema = z.object({
  alamatJalan: teksBaris("Alamat", BATAS.alamatJalan),
  kota: teksBaris("Kota atau kabupaten", BATAS.kota, false),
  provinsi: teksBaris("Provinsi", BATAS.provinsi, false),
  whatsapp: z
    .string()
    .default("")
    .transform((v, ctx) => {
      const n = normalisasiWhatsApp(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: "Nomor WhatsApp belum benar. Tulis nomor ponsel Indonesia, mis. 0812-3456-7890." });
        return z.NEVER;
      }
      return n;
    }),
  telepon: z
    .string()
    .default("")
    .refine(teleponSah, "Nomor telepon hanya boleh berisi angka, spasi, tanda +, dan tanda hubung (6 sampai 15 angka).")
    .transform(rapikanTelepon)
    .pipe(z.string().max(BATAS.telepon, `Nomor telepon paling banyak ${BATAS.telepon} karakter.`)),
  jamLayanan: teks("Jam layanan", BATAS.jamLayanan, false),
  tautanPeta: z
    .string()
    .default("")
    .pipe(z.string().max(BATAS.tautanPeta, "Tautan peta terlalu panjang."))
    .transform((v, ctx) => {
      const n = normalisasiTautanPeta(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: "Tempel tautan dari Google Maps (tombol Bagikan → Salin link), mis. https://maps.app.goo.gl/…" });
        return z.NEVER;
      }
      return n;
    }),
  tampilkanPeta: z
    .string()
    .optional()
    .transform((v) => v === "ya" || v === "on" || v === "true"),
});

const footerSchema = z.object({ teks: teks("Teks kaki halaman", BATAS.footer) });
const seoSchema = z.object({ deskripsi: teksBaris("Deskripsi situs", BATAS.seo) });

/* ---------------- Daftar (JSON) ---------------- */

function kumpulkanGalat(error: z.ZodError, awalan = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const kunci = `${awalan}${issue.path.map(String).join(".") || "_form"}`;
    out[kunci] ??= issue.message;
  }
  return out;
}

const PESAN_DAFTAR_RUSAK = "Daftar tidak terbaca. Muat ulang halaman, lalu coba lagi.";

/**
 * Validasi daftar butir. Butir yang semua isiannya kosong dilewati (baris yang ditambah lalu tidak diisi);
 * indeks galat memakai posisi asli agar cocok dengan baris di layar.
 */
function parseDaftar<S extends z.ZodType<Record<string, string>>>(
  mentah: string | undefined,
  nama: string,
  maks: number,
  skema: S,
  galat: Record<string, string>,
): z.output<S>[] {
  let data: unknown;
  try {
    data = JSON.parse(mentah ?? "[]");
  } catch {
    galat[nama] = PESAN_DAFTAR_RUSAK;
    return [];
  }
  if (!Array.isArray(data)) {
    galat[nama] = PESAN_DAFTAR_RUSAK;
    return [];
  }
  const hasil: z.output<S>[] = [];
  data.forEach((butir, i) => {
    const obj = typeof butir === "string" ? { teks: butir } : butir;
    if (typeof obj !== "object" || obj === null) return;
    const nilai = Object.values(obj as Record<string, unknown>);
    if (nilai.every((v) => typeof v !== "string" || v.trim() === "")) return;
    const r = skema.safeParse(obj);
    if (r.success) hasil.push(r.data);
    else Object.assign(galat, kumpulkanGalat(r.error, `${nama}.${i}.`));
  });
  if (hasil.length > maks) galat[nama] = `Paling banyak ${maks} butir. Hapus beberapa butir lalu simpan lagi.`;
  return hasil;
}

/* ---------------- Pintu masuk ---------------- */

export interface HasilParse<K extends BagianSitus> {
  data: IsiSitus[K];
  /** Hanya untuk bagian Kontak: email publik dan media sosial (disimpan di kunci `media_sosial`). */
  mediaSosial?: MediaSosial;
}

function datar<S extends z.ZodType>(skema: S, input: Record<string, string>, galat: Record<string, string>): z.output<S> | null {
  const r = skema.safeParse(input);
  if (r.success) return r.data;
  Object.assign(galat, kumpulkanGalat(r.error));
  return null;
}

/** Validasi satu bagian; melempar `InputTidakValidError` berisi galat per isian. */
export function parseBagianSitus<K extends BagianSitus>(kunci: K, input: Record<string, string>): HasilParse<K> {
  const galat: Record<string, string> = {};
  const selesai = <T>(v: T | null): T => {
    if (Object.keys(galat).length > 0 || v === null) throw new InputTidakValidError(galat);
    return v;
  };

  switch (kunci) {
    case "identitas":
      return { data: selesai(datar(identitasSchema, input, galat)) as IsiSitus[K] };
    case "beranda":
      return { data: selesai(datar(berandaSchema, input, galat)) as IsiSitus[K] };
    case "tentang":
      return { data: selesai(datar(tentangSchema, input, galat)) as IsiSitus[K] };
    case "footer":
      return { data: selesai(datar(footerSchema, input, galat)) as IsiSitus[K] };
    case "seo":
      return { data: selesai(datar(seoSchema, input, galat)) as IsiSitus[K] };
    case "sejarah": {
      const v = datar(sejarahSchema, input, galat);
      const tonggak: Tonggak[] = parseDaftar(input.tonggak, "tonggak", BATAS.jumlahTonggak, tonggakSchema, galat);
      return { data: selesai(v ? { ...v, tonggak } : null) as IsiSitus[K] };
    }
    case "visiMisi": {
      const v = datar(visiMisiSchema, input, galat);
      const misi = parseDaftar(input.misi, "misi", BATAS.jumlahMisi, misiSchema, galat).map((m) => m.teks);
      return { data: selesai(v ? { ...v, misi } : null) as IsiSitus[K] };
    }
    case "lambang": {
      const v = datar(lambangSchema, input, galat);
      const unsur: UnsurLambang[] = parseDaftar(input.unsur, "unsur", BATAS.jumlahUnsur, unsurSchema, galat);
      return { data: selesai(v ? { ...v, unsur } : null) as IsiSitus[K] };
    }
    case "kontak": {
      const v = datar(kontakSchema, input, galat);
      const media = datar(mediaSosialSchema, input, galat);
      if (v && v.tampilkanPeta && !tautanSematPeta(v)) galat.tampilkanPeta = "Isi alamat atau tautan Google Maps agar peta bisa ditampilkan.";
      const data = selesai(v);
      return { data: data as IsiSitus[K], mediaSosial: selesai(media) };
    }
    default:
      throw new InputTidakValidError({ _form: "Bagian pengaturan tidak dikenal." });
  }
}
