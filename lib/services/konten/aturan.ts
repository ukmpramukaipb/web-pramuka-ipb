/**
 * Aturan murni Modul_Konten: status Draf/Terjadwal/Terbit, penjadwalan, slug otomatis, kunci slug dan pengalihan
 * alamat lama. Tanpa I/O agar mudah diuji.
 */
import { buatSlug, SLUG_REGEX } from "@/lib/validation/desain";

export type StatusKonten = "draf" | "terjadwal" | "terbit";

export const LABEL_STATUS_KONTEN: Record<StatusKonten, string> = { draf: "Draf", terjadwal: "Terjadwal", terbit: "Terbit" };

interface JadwalKonten {
  terbit: boolean;
  terbitPada: Date | null;
}

/** Draf = belum diterbitkan; Terjadwal = diterbitkan dengan tanggal di masa depan; Terbit = tampil di situs. */
export function statusKonten(k: JadwalKonten, now: Date): StatusKonten {
  if (!k.terbit) return "draf";
  return k.terbitPada && k.terbitPada.getTime() > now.getTime() ? "terjadwal" : "terbit";
}

/** Konten tampil di situs publik pada `now`. */
export function tampilPublik(k: JadwalKonten, now: Date): boolean {
  return statusKonten(k, now) === "terbit";
}

/** Batas penjadwalan: paling jauh satu tahun ke depan. */
export const JADWAL_MAKS_MS = 366 * 24 * 3_600_000;

/** `YYYY-MM-DDTHH:mm` (jam dinding WIB dari input `datetime-local`) → Date. */
export function waktuWibKeDate(nilai: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(nilai);
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → `YYYY-MM-DDTHH:mm` jam dinding WIB (nilai awal input `datetime-local`). */
export function dateKeWaktuWib(d: Date): string {
  return new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
}

/**
 * Pertama kali tampil publik. Diisi saat diterbitkan (paling cepat `now`, atau tanggal jadwal bila di masa depan);
 * dikosongkan lagi bila konten ditarik sebelum sempat tampil.
 */
export function hitungPertamaTerbit(o: { sebelum: Date | null; terbit: boolean; terbitPada: Date | null; now: Date }): Date | null {
  const sudahTampil = o.sebelum !== null && o.sebelum.getTime() <= o.now.getTime();
  if (sudahTampil) return o.sebelum;
  if (!o.terbit) return null;
  const jadwal = o.terbitPada?.getTime() ?? o.now.getTime();
  return new Date(Math.max(jadwal, o.now.getTime()));
}

/** Slug terkunci (tidak lagi mengikuti judul) sejak konten pernah tampil publik. */
export function slugTerkunci(pertamaTerbitPada: Date | null, now: Date): boolean {
  return pertamaTerbitPada !== null && pertamaTerbitPada.getTime() <= now.getTime();
}

/** Segmen yang dipakai rute lain di bawah `/kegiatan/` sehingga tidak boleh menjadi slug. */
export const SLUG_CADANGAN: ReadonlySet<string> = new Set(["halaman", "pratinjau", "baru", "galeri", "kegiatan"]);

/** `dasar`, lalu `dasar-2`, `dasar-3`, … sampai tidak bentrok. */
export function slugUnik(dasar: string, dipakai: (slug: string) => boolean): string {
  const awal = (dasar || "konten").slice(0, 80).replace(/-+$/g, "") || "konten";
  const bebas = (s: string) => !dipakai(s) && !SLUG_CADANGAN.has(s);
  if (bebas(awal)) return awal;
  for (let i = 2; i < 1000; i++) {
    const calon = `${awal.slice(0, 76)}-${i}`;
    if (bebas(calon)) return calon;
  }
  return `${awal.slice(0, 60)}-${Date.now().toString(36)}`;
}

export class SlugBentrokError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlugBentrokError";
  }
}

export interface RencanaSlug {
  slug: string;
  slugLama: string[];
  /** Slug berubah untuk konten yang sudah pernah tampil (alamat lama dialihkan). */
  dialihkan: boolean;
}

/**
 * Tentukan slug akhir.
 * - Slug diisi manual (Pengaturan lanjutan): dipakai apa adanya bila sah dan belum dipakai konten lain.
 * - Konten yang pernah tampil publik: slug tetap (terkunci), tidak mengikuti perubahan judul.
 * - Selain itu: dibuat dari judul, diberi akhiran -2, -3 bila bentrok.
 * Bila slug konten yang pernah tampil berubah, slug lama disimpan agar dialihkan ke slug baru.
 * `dipakai(slug)` = slug (atau slug lama) sudah dipakai konten LAIN.
 */
export function rencanakanSlug(o: {
  judul: string;
  slugManual: string | null;
  sebelum: { slug: string; slugLama: readonly string[]; terkunci: boolean } | null;
  dipakai: (slug: string) => boolean;
}): RencanaSlug {
  let slug: string;
  if (o.slugManual) {
    if (!SLUG_REGEX.test(o.slugManual)) throw new SlugBentrokError("Alamat hanya boleh berisi huruf kecil, angka, dan tanda hubung.");
    if (SLUG_CADANGAN.has(o.slugManual)) throw new SlugBentrokError("Alamat ini dipakai halaman lain di situs. Pilih alamat lain.");
    if (o.dipakai(o.slugManual)) throw new SlugBentrokError("Alamat ini sudah dipakai berita atau galeri lain. Pilih alamat lain.");
    slug = o.slugManual;
  } else if (o.sebelum?.terkunci) {
    slug = o.sebelum.slug;
  } else {
    slug = slugUnik(buatSlug(o.judul), o.dipakai);
  }
  const lama = new Set(o.sebelum?.slugLama ?? []);
  const dialihkan = Boolean(o.sebelum?.terkunci && o.sebelum.slug !== slug);
  if (dialihkan && o.sebelum) lama.add(o.sebelum.slug);
  lama.delete(slug);
  return { slug, slugLama: [...lama], dialihkan };
}

export const UKURAN_HALAMAN_BERITA = 12;

/** Jumlah halaman daftar berita (minimal 1). */
export function jumlahHalaman(total: number, ukuran = UKURAN_HALAMAN_BERITA): number {
  return Math.max(1, Math.ceil(total / ukuran));
}
