/**
 * Penyimpanan foto berita/galeri.
 * - Mode db: bucket privat `desain`, path `konten/<kontenId>/<idFoto>[-kecil].<ext>`. Foto disajikan ulang oleh rute
 *   `/api/konten/gambar/...` dengan Cache-Control panjang, sehingga peramban dan CDN Vercel menyimpan salinannya dan
 *   Supabase tidak dipanggil di setiap kunjungan.
 * - Mode demo: isi berkas di memori proses selama server hidup.
 * Pemanggil WAJIB sudah menjalankan `authorize()` untuk tulis/hapus.
 */
import "server-only";
import { createSignedViewUrl, downloadBytes, removeFiles, uploadBytes } from "@/lib/supabase/storage";
import { ambilBerkasDesain } from "../desain/berkas";
import { defineDemoCollection } from "../demo/store";
import { usesDatabase } from "../mode";

const BUCKET = "desain";

const gambarDemo = defineDemoCollection("konten-gambar", () => new Map<string, { mime: string; bytes: Uint8Array }>());

export type EkstensiGambar = "webp" | "jpg" | "png";

/** Path penyimpanan untuk foto baru. */
export function pathGambarBaru(kontenId: string, idFoto: string, ekstensi: EkstensiGambar, kecil = false): string {
  return `${usesDatabase() ? "" : "demo/"}konten/${kontenId}/${idFoto}${kecil ? "-kecil" : ""}.${ekstensi}`;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Path foto baru yang sah untuk konten ini (mencegah konten merujuk berkas lain di bucket). */
export function pathMilikKonten(path: string, kontenId: string, idFoto: string, kecil: boolean): boolean {
  if (!new RegExp(`^${UUID}$`, "i").test(kontenId) || !new RegExp(`^${UUID}$`, "i").test(idFoto)) return false;
  const pola = new RegExp(`^(demo/)?konten/${kontenId}/${idFoto}${kecil ? "-kecil" : ""}\\.(webp|jpg|png)$`, "i");
  return pola.test(path);
}

export async function simpanGambar(path: string, bytes: Uint8Array, mime: string): Promise<void> {
  if (usesDatabase()) {
    await uploadBytes(BUCKET, path, bytes, mime);
    return;
  }
  gambarDemo().set(path, { mime, bytes });
}

/** Berkas benar-benar ada (mode db mengandalkan pola path dan otorisasi unggah). */
export async function adaGambar(path: string): Promise<boolean> {
  if (usesDatabase()) return true;
  return gambarDemo().has(path);
}

export type IsiGambar = { jenis: "isi"; mime: string; bytes: Uint8Array } | { jenis: "alihkan"; url: string };

/**
 * Baca foto. `langsung` = berkas kecil hasil editor (disajikan ulang agar bisa di-cache); berkas lama yang mungkin
 * besar (hingga 25 MB) dialihkan ke URL bertanda tangan agar tidak melewati batas respons fungsi.
 */
export async function bacaGambar(path: string, langsung: boolean): Promise<IsiGambar | null> {
  if (usesDatabase()) {
    if (!langsung) return { jenis: "alihkan", url: await createSignedViewUrl(BUCKET, path) };
    const b = await downloadBytes(BUCKET, path);
    return b ? { jenis: "isi", mime: b.mime, bytes: b.bytes } : null;
  }
  const g = gambarDemo().get(path);
  if (g) return { jenis: "isi", mime: g.mime, bytes: g.bytes };
  // Media lama (sebelum CMS baru) tersimpan lewat berkas desain.
  const lama = await ambilBerkasDesain(path);
  return lama.jenis === "isi" ? { jenis: "isi", mime: lama.mime, bytes: lama.bytes } : null;
}

/** Hapus berkas tanpa menggagalkan aksi pengguna; kegagalan hanya dicatat di log server. */
export async function hapusGambar(paths: readonly string[]): Promise<void> {
  const daftar = paths.filter(Boolean);
  if (daftar.length === 0) return;
  if (!usesDatabase()) {
    for (const p of daftar) gambarDemo().delete(p);
    return;
  }
  try {
    await removeFiles(BUCKET, daftar);
  } catch (error) {
    console.error("[konten] gagal menghapus berkas foto", { jumlah: daftar.length, error });
  }
}
