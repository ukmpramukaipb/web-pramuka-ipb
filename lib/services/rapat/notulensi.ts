/**
 * Lampiran notulensi Risalah_Rapat: satu berkas PDF, DOCX, JPG, atau PNG ≤ 4 MB per risalah (kategori `notulensi`).
 * - Mode db: Supabase Storage, bucket privat `dokumen`, path `notulensi/<rapatId>/<uuid>.<ext>`. Isi berkas disajikan
 *   ulang oleh `GET /api/rapat/notulensi` setelah otorisasi, tanpa membagikan URL bertanda tangan.
 * - Mode demo: berkas divalidasi (ukuran + magic bytes) lalu disimpan di memori proses selama server hidup, sama
 *   seperti berkas Modul Dokumen dan Request Desain.
 * Pemanggil tulis/hapus WAJIB sudah menjalankan `authorize()`.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { type BerkasMasuk, downloadBytes, isiBerkas, removeFile, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { bersihkanNamaBerkas, type FileKind, kindFromFilename, MIME_BY_KIND, UPLOAD_RULES, validateUpload } from "@/lib/validation/upload";
import { defineDemoCollection } from "../demo/store";
import { AksiDitolakError, TidakDitemukanError } from "../errors";
import { usesDatabase } from "../mode";
import { bolehBukaNotulensi } from "./index";
import { rapatRepo } from "./repo";

type Actor = SessionUser;

/** Isi berkas notulensi demo selama server hidup (path → isi). */
const berkasDemo = defineDemoCollection("rapat-notulensi", () => new Map<string, { mime: string; bytes: Uint8Array }>());

export interface LampiranTersimpan {
  path: string;
  /** Nama asli yang sudah dibersihkan, untuk ditampilkan dan sebagai nama unduhan. */
  nama: string;
  ukuran: number;
}

const JENIS_NOTULENSI: readonly FileKind[] = UPLOAD_RULES.notulensi.kinds;

function namaTampil(asli: string, kind: FileKind): string {
  return bersihkanNamaBerkas(asli, `notulensi.${kind}`);
}

/**
 * Validasi lalu simpan berkas notulensi baru. Input file tanpa pilihan (ukuran 0) → null.
 * Ditolak (tipe/ukuran) → AksiDitolakError pada field `lampiran`.
 */
export async function simpanNotulensi(rapatId: string, file: BerkasMasuk | null): Promise<LampiranTersimpan | null> {
  if (!file || file.size === 0) return null;
  try {
    if (usesDatabase()) {
      const s = await uploadFile("notulensi", file, ["notulensi", rapatId]);
      return { path: s.path, nama: namaTampil(file.name, kindFromFilename(s.path) ?? "pdf"), ukuran: s.size };
    }
    // Tolak ukuran sebelum membaca isi ke memori (sama dengan `uploadFile`).
    if (file.size > UPLOAD_RULES.notulensi.maxBytes) {
      const cek = validateUpload("notulensi", file, new Uint8Array());
      throw new UploadRejectedError(cek.ok ? "Berkas ditolak." : cek.message);
    }
    const bytes = await isiBerkas(file);
    const cek = validateUpload("notulensi", { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
    if (!cek.ok) throw new UploadRejectedError(cek.message);
    const path = `demo/notulensi/${rapatId}/${crypto.randomUUID()}.${cek.kind}`;
    berkasDemo().set(path, { mime: cek.mime, bytes });
    return { path, nama: namaTampil(file.name, cek.kind), ukuran: bytes.byteLength };
  } catch (error) {
    if (error instanceof UploadRejectedError) throw new AksiDitolakError(error.message, "lampiran");
    throw error;
  }
}

/** Hapus berkas notulensi tanpa menggagalkan aksi pengguna; kegagalan hanya dicatat di log server. */
export async function hapusNotulensi(path: string | null | undefined): Promise<void> {
  if (!path) return;
  if (!usesDatabase()) {
    berkasDemo().delete(path);
    return;
  }
  try {
    await removeFile("notulensi", path);
  } catch (error) {
    console.error("[rapat] gagal menghapus berkas notulensi", { path, error });
  }
}

async function bacaNotulensi(path: string): Promise<Uint8Array | null> {
  if (usesDatabase()) return (await downloadBytes(UPLOAD_RULES.notulensi.bucket, path))?.bytes ?? null;
  return berkasDemo().get(path)?.bytes ?? null;
}

export interface BerkasNotulensi {
  bytes: Uint8Array;
  mime: string;
  nama: string;
  /** PDF dan gambar dibuka di peramban; DOCX diunduh. */
  disposisi: "inline" | "attachment";
}

/**
 * Isi lampiran notulensi untuk diunduh. Pengelola rapat boleh kapan pun; Peserta_Wajib hanya setelah risalah terbit
 * (`bolehBukaNotulensi`). Ditolak → ForbiddenError (403) dan dicatat di Log Audit; tidak ada lampiran → TidakDitemukanError.
 * Jenis berkas diambil dari ekstensi path tersimpan (sudah diverifikasi dari magic bytes saat unggah).
 */
export async function bukaNotulensi(user: Actor, rapatId: string): Promise<BerkasNotulensi> {
  const repo = rapatRepo();
  const rapat = await repo.get(rapatId);
  if (!rapat) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  const [risalah, pesertaIds] = await Promise.all([repo.getRisalah(rapatId), repo.pesertaIds(rapatId)]);
  // Bukan pengelola dan bukan peserta yang berhak: `authorize` mencatat penolakan lalu melempar ForbiddenError.
  if (!bolehBukaNotulensi(user, rapat, risalah, pesertaIds)) await authorize(user, "rapat.kelola", { bidangId: rapat.bidangId, kegiatanId: rapat.kegiatanId });
  if (!risalah?.lampiranPath) throw new TidakDitemukanError("Risalah ini belum memiliki lampiran notulensi.");
  const kind = kindFromFilename(risalah.lampiranPath);
  if (!kind || !JENIS_NOTULENSI.includes(kind)) throw new TidakDitemukanError("Lampiran notulensi tidak ditemukan.");
  const bytes = await bacaNotulensi(risalah.lampiranPath);
  if (!bytes) throw new TidakDitemukanError("Berkas notulensi tidak ditemukan di penyimpanan.");
  return { bytes, mime: MIME_BY_KIND[kind], nama: risalah.lampiranNama || `notulensi.${kind}`, disposisi: kind === "docx" ? "attachment" : "inline" };
}

/** RFC 5987: `encodeURIComponent` masih menyisakan `'()*`, yang bukan attr-char. */
function encodeRfc5987(s: string): string {
  return encodeURIComponent(s).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Header `Content-Disposition` yang aman: tanda kutip, CR/LF, dan garis miring terbalik diganti `_`. Nama non-ASCII
 * dikirim lewat `filename*` (UTF-8, RFC 5987) dengan cadangan ASCII di `filename` (nilai header wajib ASCII).
 */
export function contentDisposition(jenis: "inline" | "attachment", nama: string): string {
  const aman = nama.replace(/["\r\n\\]/g, "_");
  const ascii = aman.replace(/[^\x20-\x7e]/g, "_");
  if (ascii === aman) return `${jenis}; filename="${ascii}"`;
  return `${jenis}; filename="${ascii}"; filename*=UTF-8''${encodeRfc5987(aman)}`;
}
