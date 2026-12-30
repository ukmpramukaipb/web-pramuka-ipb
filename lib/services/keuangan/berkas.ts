/**
 * Penyimpanan bukti Modul Keuangan. Mode db: Supabase Storage (bucket `bukti`, unduhan lewat URL bertanda tangan).
 * Mode demo: berkas divalidasi lalu disimpan di memori proses sehingga tautan bukti dapat dibuka selama server hidup.
 */
import "server-only";
import { type BerkasMasuk, createSignedDownloadUrl, downloadBytes, isiBerkas, removeFile, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { MIME_BY_KIND, UPLOAD_RULES, validateUpload } from "@/lib/validation/upload";
import { demoKeuangan } from "../demo/seed/keuangan";
import { AksiDitolakError } from "../errors";
import { usesDatabase } from "../mode";

/** Kategori unggah yang disimpan di bucket `bukti`. */
type KategoriKeuangan = "bukti" | "qris";

/** Simpan bukti opsional; mengembalikan path untuk kolom `bukti_path`, atau null bila tidak ada berkas. */
export async function simpanBukti(file: BerkasMasuk | null, prefix: readonly string[], field = "bukti", kategori: KategoriKeuangan = "bukti"): Promise<string | null> {
  if (!file || file.size === 0) return null;
  try {
    if (usesDatabase()) return (await uploadFile(kategori, file, prefix)).path;
    const bytes = await isiBerkas(file);
    const cek = validateUpload(kategori, { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
    if (!cek.ok) throw new UploadRejectedError(cek.message);
    const path = `demo/${prefix.join("/")}/${crypto.randomUUID()}.${cek.kind}`;
    demoKeuangan().berkas.set(path, { mime: MIME_BY_KIND[cek.kind], bytes, nama: file.name });
    return path;
  } catch (error) {
    if (error instanceof UploadRejectedError) throw new AksiDitolakError(error.message, field);
    throw error;
  }
}

export type BerkasBukti = { jenis: "alihkan"; url: string } | { jenis: "isi"; mime: string; bytes: Uint8Array; nama: string } | { jenis: "contoh" };

/** Rujukan unduhan bukti: URL bertanda tangan (db), isi tersimpan (demo), atau "contoh" untuk data awal demo tanpa berkas. */
export async function ambilBukti(path: string): Promise<BerkasBukti> {
  if (usesDatabase()) return { jenis: "alihkan", url: await createSignedDownloadUrl("bukti", path) };
  const b = demoKeuangan().berkas.get(path);
  return b ? { jenis: "isi", mime: b.mime, bytes: b.bytes, nama: b.nama } : { jenis: "contoh" };
}

/**
 * Isi berkas di bucket `bukti` untuk disajikan ulang oleh rute yang bisa di-cache peramban (gambar QRIS).
 * null bila tidak ada (demo: data awal tanpa berkas).
 */
export async function isiBerkasBukti(path: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (usesDatabase()) return downloadBytes(UPLOAD_RULES.bukti.bucket, path);
  const b = demoKeuangan().berkas.get(path);
  return b ? { bytes: b.bytes, mime: b.mime } : null;
}

/**
 * Hapus berkas bukti yang tidak dipakai lagi (klaim dibatalkan atau ditolak, QRIS diganti). Dipanggil SETELAH
 * perubahan data tersimpan; kegagalan hanya dicatat ke log agar tidak menggagalkan aksi pengguna.
 */
export async function hapusBerkasBukti(paths: readonly (string | null | undefined)[]): Promise<void> {
  for (const path of new Set(paths.filter((p): p is string => Boolean(p)))) {
    try {
      if (usesDatabase()) await removeFile("bukti", path);
      else demoKeuangan().berkas.delete(path);
    } catch (error) {
      console.error("[keuangan] gagal menghapus berkas bukti", { path, error });
    }
  }
}
