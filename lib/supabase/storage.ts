import "server-only";
import { UPLOAD_RULES, type UploadCategory, validateUpload } from "@/lib/validation/upload";
import { getSupabaseAdmin } from "./admin";

/**
 * Penyimpanan berkas di Supabase Storage (bucket privat). Unggah melalui server dengan
 * validasi tipe (magic bytes) dan ukuran; unduhan hanya lewat URL bertanda tangan berumur
 * pendek. Pemanggil WAJIB memanggil `authorize()` lebih dulu — modul ini memakai service role.
 */

export class UploadRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadRejectedError";
  }
}

/** Segmen path aman: huruf, angka, `-`, `_`; mencegah traversal (`..`, `/` liar). */
const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,64}$/;

function buildPath(prefix: readonly string[], ext: string): string {
  for (const seg of prefix) {
    if (!SAFE_SEGMENT.test(seg)) throw new UploadRejectedError("Path penyimpanan tidak valid.");
  }
  return [...prefix, `${crypto.randomUUID()}.${ext}`].join("/");
}

export interface StoredFile {
  bucket: string;
  path: string;
  mime: string;
  size: number;
}

/**
 * Validasi lalu unggah. `prefix` contoh: ["transaksi", bukuKasId]. Mengembalikan path untuk
 * disimpan di kolom `*_path`. Melempar UploadRejectedError dengan pesan Bahasa Indonesia.
 */
export async function uploadFile(category: UploadCategory, file: File, prefix: readonly string[]): Promise<StoredFile> {
  const rule = UPLOAD_RULES[category];
  // Tolak ukuran sebelum membaca seluruh isi ke memori.
  if (file.size > rule.maxBytes) {
    const check = validateUpload(category, file, new Uint8Array());
    throw new UploadRejectedError(check.ok ? "Berkas ditolak." : check.message);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = validateUpload(category, { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
  if (!check.ok) throw new UploadRejectedError(check.message);

  const path = buildPath(prefix, check.kind);
  const { error } = await getSupabaseAdmin().storage.from(rule.bucket).upload(path, bytes, {
    contentType: check.mime,
    upsert: false,
  });
  if (error) throw new Error(`Gagal mengunggah berkas: ${error.message}`);
  return { bucket: rule.bucket, path, mime: check.mime, size: bytes.byteLength };
}

/** URL unduhan bertanda tangan (bawaan 5 menit). */
export async function createSignedDownloadUrl(category: UploadCategory, path: string, expiresInSeconds = 300): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .storage.from(UPLOAD_RULES[category].bucket)
    .createSignedUrl(path, expiresInSeconds, { download: true });
  if (error || !data) throw new Error(`Gagal membuat tautan unduhan: ${error?.message ?? "tanpa data"}`);
  return data.signedUrl;
}

export async function removeFile(category: UploadCategory, path: string): Promise<void> {
  await removeFiles(UPLOAD_RULES[category].bucket, [path]);
}

/** Hapus beberapa berkas sekaligus dari satu bucket (path yang tidak ada diabaikan oleh Supabase). */
export async function removeFiles(bucket: string, paths: readonly string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await getSupabaseAdmin().storage.from(bucket).remove([...paths]);
  if (error) throw new Error(`Gagal menghapus berkas: ${error.message}`);
}

/**
 * Unggah byte yang sudah divalidasi pemanggil ke path yang ditentukan pemanggil (mis. foto konten
 * `konten/<id>/<uuid>.webp`). `cacheControl` dalam detik untuk berkas yang isinya tidak pernah berubah.
 */
export async function uploadBytes(bucket: string, path: string, bytes: Uint8Array, mime: string, cacheControlSeconds = 31_536_000): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .storage.from(bucket)
    .upload(path, bytes, { contentType: mime, upsert: false, cacheControl: String(cacheControlSeconds) });
  if (error) throw new Error(`Gagal mengunggah berkas: ${error.message}`);
}

/** Unduh isi berkas lewat service role (untuk disajikan ulang oleh rute yang bisa di-cache). null bila tidak ada. */
export async function downloadBytes(bucket: string, path: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const { data, error } = await getSupabaseAdmin().storage.from(bucket).download(path);
  if (error || !data) return null;
  return { bytes: new Uint8Array(await data.arrayBuffer()), mime: data.type || "application/octet-stream" };
}

/** URL bertanda tangan untuk ditampilkan langsung (bukan unduhan). */
export async function createSignedViewUrl(bucket: string, path: string, expiresInSeconds = 3600): Promise<string> {
  const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  if (error || !data) throw new Error(`Gagal membuat tautan: ${error?.message ?? "tanpa data"}`);
  return data.signedUrl;
}
