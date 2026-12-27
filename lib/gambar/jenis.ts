/**
 * Jenis dan ukuran foto konten (modul murni; dipakai peramban sebelum mengecilkan foto dan server saat menerima unggahan).
 */

export type JenisGambar = "jpg" | "png" | "webp" | "heic";

export const MIME_GAMBAR: Record<Exclude<JenisGambar, "heic">, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Atribut `accept` input foto: JPG, PNG, WebP, dan HEIC/HEIF (foto iPhone). */
export const ACCEPT_FOTO = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

/** Sisi terpanjang foto besar dan foto kecil (kartu, kisi galeri, thumbnail editor). */
export const SISI_BESAR = 1920;
export const SISI_KECIL = 800;

/** Batas per berkas di server. Satu permintaan memuat satu foto besar + kecil, jauh di bawah batas Vercel 4,5 MB. */
export const MAKS_BYTE_BESAR = 3 * 1024 * 1024;
export const MAKS_BYTE_KECIL = 600 * 1024;
/** Target hasil kompresi di peramban. */
export const TARGET_BYTE = 900 * 1024;
/** Foto asli yang lebih besar dari ini ditolak sebelum diproses (melindungi memori ponsel). */
export const MAKS_BYTE_ASLI = 40 * 1024 * 1024;

/** Tebak jenis dari byte awal (minimal 12 byte). */
export function kenaliGambar(head: Uint8Array): JenisGambar | null {
  const sama = (sig: number[], dari = 0) => sig.every((b, i) => head[dari + i] === b);
  if (sama([0xff, 0xd8, 0xff])) return "jpg";
  if (sama([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  // RIFF....WEBP
  if (sama([0x52, 0x49, 0x46, 0x46]) && sama([0x57, 0x45, 0x42, 0x50], 8)) return "webp";
  // ISO BMFF: ....ftyp + merek HEIC/HEIF
  if (sama([0x66, 0x74, 0x79, 0x70], 4)) {
    const merek = String.fromCharCode(...head.subarray(8, 12));
    if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"].includes(merek)) return "heic";
  }
  return null;
}

/** Nama berkas atau MIME menunjukkan HEIC/HEIF (foto bawaan iPhone). */
export function tampakHeic(nama: string, mime: string): boolean {
  return /\.(heic|heif)$/i.test(nama) || /image\/hei[cf]/i.test(mime);
}

/** Ukuran baru dengan sisi terpanjang paling besar `maks`; foto kecil tidak diperbesar. */
export function hitungUkuran(lebar: number, tinggi: number, maks: number): { lebar: number; tinggi: number } {
  if (lebar <= 0 || tinggi <= 0) return { lebar: 0, tinggi: 0 };
  const skala = Math.min(1, maks / Math.max(lebar, tinggi));
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

/** "2,4 MB", "640 KB". */
export function formatByte(byte: number): string {
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 * 1024) return `${Math.round(byte / 1024).toLocaleString("id-ID")} KB`;
  return `${(byte / (1024 * 1024)).toLocaleString("id-ID", { maximumFractionDigits: 1 })} MB`;
}
