import "server-only";
import type { EntriPenyimpanan } from "@/lib/unggah/tiket";
import { type FileKind, MIME_BY_KIND, UPLOAD_RULES, type UploadCategory, validateUpload } from "@/lib/validation/upload";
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
 * Berkas yang sudah diunggah peramban langsung ke path sementara dan sudah diperiksa server (ukuran asli dan
 * magic bytes, lihat `berkasDariForm` di `lib/services/unggah.ts`). `name`/`size`/`type` meniru `File` agar
 * service yang hanya membaca metadata tidak perlu dibedakan.
 */
export interface BerkasSementara {
  readonly sementara: true;
  readonly kategori: UploadCategory;
  readonly bucket: string;
  /** Path sementara `sementara/<userId>/<uuid>.<ext>`. */
  readonly path: string;
  readonly name: string;
  readonly size: number;
  readonly type: string;
  readonly kind: FileKind;
}

/** Berkas dari formulir: `File` (dikirim bersama formulir) atau berkas sementara hasil unggah langsung. */
export type BerkasMasuk = File | BerkasSementara;

export function isBerkasSementara(file: BerkasMasuk): file is BerkasSementara {
  return !(file instanceof File) && (file as Partial<BerkasSementara>).sementara === true;
}

/**
 * Isi berkas untuk cabang mode demo (disimpan di memori). Berkas sementara hanya muncul pada mode basis data,
 * jadi di sini dianggap kesalahan pemrograman.
 */
export async function isiBerkas(file: BerkasMasuk): Promise<Uint8Array> {
  if (isBerkasSementara(file)) throw new Error("Berkas sementara Storage tidak dapat dibaca pada mode demo.");
  return new Uint8Array(await file.arrayBuffer());
}

/**
 * Validasi lalu simpan. `prefix` contoh: ["transaksi", bukuKasId]. Mengembalikan path untuk disimpan di kolom
 * `*_path`. `File` diunggah; berkas sementara dipindahkan (`move`) tanpa mengunduh dan mengunggah ulang isinya.
 * Melempar UploadRejectedError dengan pesan Bahasa Indonesia.
 */
export async function uploadFile(category: UploadCategory, file: BerkasMasuk, prefix: readonly string[]): Promise<StoredFile> {
  if (isBerkasSementara(file)) return pindahkanSementara(category, file, prefix);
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

/** Pindahkan berkas sementara ke path akhir `buildPath(prefix, kind)` di bucket yang sama. */
async function pindahkanSementara(category: UploadCategory, berkas: BerkasSementara, prefix: readonly string[]): Promise<StoredFile> {
  const rule = UPLOAD_RULES[category];
  // Pertahanan berlapis: berkas sudah diperiksa `berkasDariForm` untuk kategori ini.
  if (berkas.kategori !== category || berkas.bucket !== rule.bucket) {
    throw new UploadRejectedError("Berkas ini diunggah untuk formulir lain. Unggah ulang berkasnya di formulir ini.");
  }
  const boleh: readonly FileKind[] = rule.kinds;
  if (!boleh.includes(berkas.kind) || berkas.size <= 0 || berkas.size > rule.maxBytes) {
    const check = validateUpload(category, berkas, new Uint8Array());
    throw new UploadRejectedError(check.ok ? "Berkas ditolak." : check.message);
  }
  const path = buildPath(prefix, berkas.kind);
  const { error } = await getSupabaseAdmin().storage.from(rule.bucket).move(berkas.path, path);
  if (error) throw new Error(`Gagal memindahkan berkas unggahan: ${error.message}`);
  return { bucket: rule.bucket, path, mime: MIME_BY_KIND[berkas.kind], size: berkas.size };
}

/** URL unggah bertanda tangan Supabase (berlaku 2 jam) untuk satu path; tidak menimpa berkas yang sudah ada. */
export async function buatUrlUnggah(bucket: string, path: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`Gagal membuat tautan unggah: ${error?.message ?? "tanpa data"}`);
  return data.signedUrl;
}

export interface AwalBerkas {
  /** Ukuran asli berkas di Storage (byte). */
  size: number;
  /** Paling banyak 16 byte pertama, untuk magic bytes. */
  head: Uint8Array;
  /** Content-Type tersimpan (tanpa parameter), atau null bila tidak dikirim Storage. */
  jenis: string | null;
}

const BYTE_AWAL = 16;

function galatTidakAda(error: unknown): boolean {
  const e = error as { statusCode?: unknown; status?: unknown; message?: unknown } | null;
  return String(e?.statusCode) === "404" || e?.status === 404 || /not.?found|tidak ditemukan/i.test(String(e?.message ?? ""));
}

function jenisDasar(nilai: string | null): string | null {
  const j = nilai?.split(";")[0]?.trim().toLowerCase();
  return j ? j : null;
}

/** Ukuran total dari `Content-Range: bytes 0-15/12345` (206) atau `Content-Length` (200 tanpa kompresi). */
export function ukuranDariRespons(res: Pick<Response, "status" | "headers">): number | null {
  if (res.status === 206) {
    const m = /\/\s*(\d+)\s*$/.exec(res.headers.get("content-range") ?? "");
    return m ? Number(m[1]) : null;
  }
  if (res.headers.get("content-encoding")) return null;
  const panjang = res.headers.get("content-length");
  return panjang !== null && /^\d+$/.test(panjang.trim()) ? Number(panjang) : null;
}

/**
 * Baca ukuran asli dan byte awal berkas tanpa mengunduh seluruhnya: URL bertanda tangan 60 detik dari klien service
 * role, lalu GET dengan `Range: bytes=0-15`. Bila Storage mengabaikan Range (200), hanya byte awal yang dibaca lalu
 * aliran dihentikan; bila ukuran tidak tercantum di header, byte dihitung sampai melewati `maksByte`.
 * `null` bila berkas tidak ada.
 */
export async function bacaAwalBerkas(bucket: string, path: string, maksByte: number): Promise<AwalBerkas | null> {
  const { data, error } = await getSupabaseAdmin().storage.from(bucket).createSignedUrl(path, 60);
  if (error || !data) {
    if (galatTidakAda(error)) return null;
    throw new Error(`Gagal membaca berkas unggahan: ${error?.message ?? "tanpa data"}`);
  }
  const res = await fetch(data.signedUrl, { headers: { Range: `bytes=0-${BYTE_AWAL - 1}` }, cache: "no-store" });
  const jenis = jenisDasar(res.headers.get("content-type"));
  if (res.status === 404 || res.status === 400) {
    await res.body?.cancel();
    return null;
  }
  // Range tidak terpenuhi hanya bila berkas kosong.
  if (res.status === 416) {
    await res.body?.cancel();
    return { size: 0, head: new Uint8Array(), jenis };
  }
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`Gagal membaca berkas unggahan: HTTP ${res.status}`);
  }
  const total = ukuranDariRespons(res);
  const head = new Uint8Array(BYTE_AWAL);
  let terisi = 0;
  let terbaca = 0;
  const reader = res.body?.getReader();
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const salin = value.subarray(0, Math.max(0, BYTE_AWAL - terisi));
        head.set(salin, terisi);
        terisi += salin.byteLength;
        terbaca += value.byteLength;
        // Cukup bila byte awal sudah ada dan ukuran diketahui, atau ukuran sudah pasti melewati batas.
        if ((terisi >= BYTE_AWAL && total !== null) || terbaca > maksByte) break;
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }
  return { size: total ?? terbaca, head: head.subarray(0, terisi), jenis };
}

/** Semua entri langsung di bawah `prefix` (folder: `id` null), dengan paginasi `list()`. */
export async function daftarIsiFolder(bucket: string, prefix: string, perHalaman = 100, maksHalaman = 100): Promise<EntriPenyimpanan[]> {
  const out: EntriPenyimpanan[] = [];
  for (let halaman = 0; halaman < maksHalaman; halaman++) {
    const { data, error } = await getSupabaseAdmin()
      .storage.from(bucket)
      .list(prefix, { limit: perHalaman, offset: halaman * perHalaman, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`Gagal membaca daftar berkas ${bucket}/${prefix}: ${error.message}`);
    const isi = data ?? [];
    out.push(...isi.map((e) => ({ name: e.name, id: e.id ?? null, created_at: e.created_at ?? null, updated_at: e.updated_at ?? null })));
    if (isi.length < perHalaman) break;
  }
  return out;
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
