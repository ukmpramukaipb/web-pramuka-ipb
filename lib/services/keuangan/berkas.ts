/**
 * Penyimpanan bukti Modul Keuangan. Mode db: Supabase Storage (bucket `bukti`, unduhan lewat URL bertanda tangan).
 * Mode demo: berkas divalidasi lalu disimpan di memori proses sehingga tautan bukti dapat dibuka selama server hidup.
 */
import "server-only";
import { type BerkasMasuk, createSignedDownloadUrl, isiBerkas, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { MIME_BY_KIND, validateUpload } from "@/lib/validation/upload";
import { demoKeuangan } from "../demo/seed/keuangan";
import { AksiDitolakError } from "../errors";
import { usesDatabase } from "../mode";

/** Simpan bukti opsional; mengembalikan path untuk kolom `bukti_path`, atau null bila tidak ada berkas. */
export async function simpanBukti(file: BerkasMasuk | null, prefix: readonly string[], field = "bukti"): Promise<string | null> {
  if (!file || file.size === 0) return null;
  try {
    if (usesDatabase()) return (await uploadFile("bukti", file, prefix)).path;
    const bytes = await isiBerkas(file);
    const cek = validateUpload("bukti", { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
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
