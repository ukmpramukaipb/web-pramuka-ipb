/**
 * Penyimpanan berkas Modul_Dokumen dan Inventaris. Memakai penyimpanan yang sama dengan Request_Desain:
 * mode db → Supabase Storage (bucket privat, URL bertanda tangan); mode demo → memori proses.
 */
import "server-only";
import { type BerkasMasuk, createSignedDownloadUrl } from "@/lib/supabase/storage";
import { UPLOAD_RULES, type UploadCategory } from "@/lib/validation/upload";
import { ambilBerkasDesain, type BerkasHasil, type BerkasTersimpan, simpanBerkasDesain } from "../desain/berkas";
import { usesDatabase } from "../mode";

export const BUCKET_DOKUMEN = "dokumen";
export const BUCKET_DESAIN = "desain";

export type { BerkasHasil, BerkasTersimpan };

/** Validasi (tipe dari magic bytes, ukuran) lalu simpan; melempar AksiDitolakError dengan pesan Bahasa Indonesia bila ditolak. */
export function simpanBerkas(category: UploadCategory, file: BerkasMasuk, prefix: readonly string[], field = "berkas"): Promise<BerkasTersimpan> {
  return simpanBerkasDesain(category, file, prefix, field);
}

/** Nama bucket → kategori unggah (nama bucket sama dengan kunci kategori). */
function kategoriDariBucket(bucket: string): UploadCategory | null {
  return Object.hasOwn(UPLOAD_RULES, bucket) ? (bucket as UploadCategory) : null;
}

/** Rujukan unduhan: URL bertanda tangan dari bucket yang tepat (db), isi tersimpan (demo), atau "contoh" bila tidak ada. */
export async function ambilBerkas(bucket: string, path: string): Promise<BerkasHasil> {
  if (usesDatabase()) {
    const kategori = kategoriDariBucket(bucket);
    if (!kategori) return { jenis: "contoh" };
    return { jenis: "alihkan", url: await createSignedDownloadUrl(kategori, path) };
  }
  return ambilBerkasDesain(path);
}
