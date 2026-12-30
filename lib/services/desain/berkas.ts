/**
 * Penyimpanan berkas Modul Request Desain (lampiran referensi, versi desain, media konten).
 * Mode db: Supabase Storage (bucket `desain`, unduhan lewat URL bertanda tangan).
 * Mode demo: berkas divalidasi lalu disimpan di memori proses selama server hidup.
 */
import "server-only";
import { type BerkasMasuk, createSignedDownloadUrl, isiBerkas, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { MIME_BY_KIND, type UploadCategory, validateUpload } from "@/lib/validation/upload";
import { defineDemoCollection } from "../demo/store";
import { AksiDitolakError } from "../errors";
import { usesDatabase } from "../mode";

interface BerkasMemori {
  mime: string;
  bytes: Uint8Array;
  nama: string;
}

/** Isi berkas demo (lampiran/versi/media) selama server hidup. */
const berkasDemo = defineDemoCollection("desain-berkas", () => new Map<string, BerkasMemori>());

export interface BerkasTersimpan {
  path: string;
  nama: string;
}

/** Validasi + simpan satu berkas pada kategori upload tertentu; melempar AksiDitolakError bila ditolak. */
export async function simpanBerkasDesain(category: UploadCategory, file: BerkasMasuk, prefix: readonly string[], field = "berkas"): Promise<BerkasTersimpan> {
  try {
    if (usesDatabase()) {
      const stored = await uploadFile(category, file, prefix);
      return { path: stored.path, nama: file.name };
    }
    const bytes = await isiBerkas(file);
    const cek = validateUpload(category, { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
    if (!cek.ok) throw new UploadRejectedError(cek.message);
    const path = `demo/${prefix.join("/")}/${crypto.randomUUID()}.${cek.kind}`;
    berkasDemo().set(path, { mime: MIME_BY_KIND[cek.kind], bytes, nama: file.name });
    return { path, nama: file.name };
  } catch (error) {
    if (error instanceof UploadRejectedError) throw new AksiDitolakError(error.message, field);
    throw error;
  }
}

/** Simpan beberapa lampiran opsional; berkas kosong dilewati. */
export async function simpanLampiran(files: readonly BerkasMasuk[], prefix: readonly string[]): Promise<BerkasTersimpan[]> {
  const out: BerkasTersimpan[] = [];
  for (const f of files) {
    if (!f || f.size === 0) continue;
    out.push(await simpanBerkasDesain("desain", f, prefix, "lampiran"));
  }
  return out;
}

export type BerkasHasil = { jenis: "alihkan"; url: string } | { jenis: "isi"; mime: string; bytes: Uint8Array; nama: string } | { jenis: "contoh" };

/** Rujukan unduhan berkas: URL bertanda tangan (db), isi tersimpan (demo), atau "contoh" bila tak ada. */
export async function ambilBerkasDesain(path: string): Promise<BerkasHasil> {
  if (usesDatabase()) return { jenis: "alihkan", url: await createSignedDownloadUrl("desain", path) };
  const b = berkasDemo().get(path);
  return b ? { jenis: "isi", mime: b.mime, bytes: b.bytes, nama: b.nama } : { jenis: "contoh" };
}
