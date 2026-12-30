/**
 * Unggah langsung, sisi server (lihat alur di `lib/unggah/tiket.ts`).
 *
 * - `terbitkanTiketUnggah`: tiket + URL unggah. Mode db: URL unggah bertanda tangan Supabase ke path sementara;
 *   mode demo: `/api/unggah/lokal` yang menyimpan isi berkas di memori proses (`terimaUnggahanLokal`).
 * - `berkasDariForm` / `banyakBerkasDariForm`: dipakai Server Action sebagai ganti `fd.get(nama) instanceof File`.
 *   Nilai berupa `File` diteruskan apa adanya; nilai berupa tiket diperiksa (tanda tangan, umur, pemilik, kategori),
 *   lalu ukuran asli dan magic bytes berkas sementara diperiksa. Ditolak → berkas sementara dihapus.
 * - `bersihkanUnggahanSementara`: langkah cron harian yang membuang berkas `sementara/` berumur > 24 jam.
 */
import "server-only";
import { ATURAN, kunciBatas } from "@/lib/auth/batas";
import { penyimpanBatas } from "@/lib/auth/batas-store";
import type { SessionUser } from "@/lib/authz/types";
import { authSecret } from "@/lib/env";
import { type AwalBerkas, bacaAwalBerkas, type BerkasMasuk, type BerkasSementara, buatUrlUnggah, daftarIsiFolder, removeFiles } from "@/lib/supabase/storage";
import {
  AWALAN_SEMENTARA,
  bacaTiket,
  buatTiket,
  type HasilTiketUnggah,
  PENANDA_BERJALAN,
  PENANDA_GAGAL,
  periksaPermintaanTiket,
  pilihSementaraUsang,
  type TiketUnggah,
  UMUR_SEMENTARA_MS,
} from "@/lib/unggah/tiket";
import { pesanTerlaluBesar, pesanTipeSalah, UPLOAD_RULES, type UploadCategory, validateUpload } from "@/lib/validation/upload";
import { defineDemoCollection } from "./demo/store";
import { AksiDitolakError } from "./errors";
import { usesDatabase } from "./mode";

type Pengguna = Pick<SessionUser, "id">;

export const PESAN_BATAS_UNGGAH = "Terlalu banyak unggahan dalam satu jam. Coba lagi nanti.";
const PESAN_SESI = "Sesi Anda berakhir. Masuk kembali untuk melanjutkan.";
const PESAN_HILANG = "Berkas yang diunggah tidak ditemukan lagi. Hapus berkasnya lalu unggah ulang.";
const PESAN_BERJALAN = "Tunggu sampai unggahan berkas selesai, lalu kirim lagi.";
const PESAN_GAGAL = "Unggahan berkas belum berhasil. Tekan tombol ulangi pada berkas, atau hapus berkasnya, lalu kirim lagi.";

/* ---------------- Penyimpanan sementara mode demo ---------------- */

interface UnggahanDemo {
  userId: string;
  bytes: Uint8Array<ArrayBuffer>;
  /** Content-Type kiriman peramban (tanpa parameter), null bila tidak ada. */
  jenis: string | null;
  waktu: number;
}

/** Isi berkas sementara demo (path → isi) selama server hidup. */
const unggahanDemo = defineDemoCollection("unggah-sementara", () => new Map<string, UnggahanDemo>());
/** Batas memori unggahan sementara demo; yang terlama dibuang lebih dulu. */
const BATAS_MEMORI_DEMO = 200 * 1024 * 1024;

function pangkasDemo(nowMs: number): void {
  const peta = unggahanDemo();
  for (const [k, v] of peta) if (v.waktu < nowMs - UMUR_SEMENTARA_MS) peta.delete(k);
  let total = 0;
  for (const v of peta.values()) total += v.bytes.byteLength;
  // Map menyimpan urutan sisip, jadi iterasi dimulai dari yang terlama.
  for (const [k, v] of peta) {
    if (total <= BATAS_MEMORI_DEMO) break;
    peta.delete(k);
    total -= v.bytes.byteLength;
  }
}

/* ---------------- Tiket ---------------- */

/**
 * Terbitkan tiket unggah untuk satu berkas. Validasi kategori, ekstensi, dan ukuran yang diakui peramban; isi berkas
 * baru diperiksa saat formulir dikirim. Dibatasi 60 tiket per akun per jam (`ATURAN.unggah`).
 */
export async function terbitkanTiketUnggah(user: Pengguna, input: unknown, now = new Date()): Promise<HasilTiketUnggah> {
  const minta = periksaPermintaanTiket(input);
  if (!minta.ok) return { ok: false, pesan: minta.pesan };
  const store = penyimpanBatas();
  const catatan = await store.catat(kunciBatas("unggah", user.id, authSecret()), ATURAN.unggah, now);
  if (!catatan.hasil.diizinkan) {
    await store.hapus(catatan.id);
    return { ok: false, pesan: PESAN_BATAS_UNGGAH };
  }
  const { tiket, payload, jenis } = await buatTiket({ kategori: minta.kategori, kind: minta.kind, nama: minta.nama, userId: user.id, uuid: crypto.randomUUID() }, now.getTime(), authSecret());
  if (!usesDatabase()) return { ok: true, tiket, unggah: { url: `/api/unggah/lokal?tiket=${encodeURIComponent(tiket)}`, metode: "PUT", jenis } };
  try {
    return { ok: true, tiket, unggah: { url: await buatUrlUnggah(payload.bucket, payload.path), metode: "PUT", jenis } };
  } catch (error) {
    console.error("[unggah] gagal membuat URL unggah", { bucket: payload.bucket, error });
    return { ok: false, pesan: "Penyimpanan berkas sedang bermasalah. Coba lagi beberapa saat lagi." };
  }
}

/* ---------------- Rute unggah lokal (mode demo) ---------------- */

async function bacaBadanTerbatas(body: ReadableStream<Uint8Array> | null, maks: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const potongan: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maks) return null;
      potongan.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const out = new Uint8Array(total);
  let posisi = 0;
  for (const p of potongan) {
    out.set(p, posisi);
    posisi += p.byteLength;
  }
  return out;
}

/**
 * `PUT /api/unggah/lokal?tiket=…` pada mode demo: pengganti URL unggah bertanda tangan Supabase. Tiket wajib milik
 * pengguna yang masuk; badan permintaan = isi berkas mentah, paling besar batas kategori tiket.
 */
export async function terimaUnggahanLokal(user: Pengguna | null, token: string | null, request: Request, now = new Date()): Promise<{ status: number; pesan: string }> {
  if (usesDatabase()) return { status: 404, pesan: "Tidak ditemukan." };
  if (!user) return { status: 401, pesan: PESAN_SESI };
  const cek = await bacaTiket(token, { userId: user.id, kategori: null }, now.getTime(), authSecret());
  if (!cek.ok) return { status: 403, pesan: cek.pesan };
  const t = cek.tiket;
  const maks = UPLOAD_RULES[t.kategori].maxBytes;
  const panjang = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(panjang) && panjang > maks) return { status: 413, pesan: pesanTerlaluBesar(t.kategori) };
  if (unggahanDemo().has(t.path)) return { status: 409, pesan: "Berkas ini sudah terunggah. Pilih berkasnya lagi bila ingin mengganti." };
  const bytes = await bacaBadanTerbatas(request.body, maks);
  if (!bytes) return { status: 413, pesan: pesanTerlaluBesar(t.kategori) };
  if (bytes.byteLength === 0) return { status: 400, pesan: "Berkas kosong. Pilih berkas lain." };
  pangkasDemo(now.getTime());
  const jenis = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() || null;
  unggahanDemo().set(t.path, { userId: user.id, bytes, jenis, waktu: now.getTime() });
  return { status: 200, pesan: "Berkas terunggah." };
}

/* ---------------- Finalisasi di Server Action ---------------- */

function cekPenanda(fd: FormData, field: string): void {
  if (fd.get(PENANDA_BERJALAN)) throw new AksiDitolakError(PESAN_BERJALAN, field);
  if (fd.get(PENANDA_GAGAL)) throw new AksiDitolakError(PESAN_GAGAL, field);
}

function awalDemo(t: TiketUnggah, user: Pengguna): AwalBerkas | null {
  const d = unggahanDemo().get(t.path);
  if (!d || d.userId !== user.id) return null;
  return { size: d.bytes.byteLength, head: d.bytes.subarray(0, 16), jenis: d.jenis };
}

async function buangSementara(t: TiketUnggah): Promise<void> {
  if (!usesDatabase()) {
    unggahanDemo().delete(t.path);
    return;
  }
  try {
    await removeFiles(t.bucket, [t.path]);
  } catch (error) {
    // Tidak menggagalkan penolakan; sisa berkas dibersihkan tugas harian.
    console.error("[unggah] gagal menghapus berkas sementara yang ditolak", { bucket: t.bucket, path: t.path, error });
  }
}

async function dariTiket(token: string, field: string, kategori: UploadCategory, user: Pengguna): Promise<BerkasMasuk> {
  const cek = await bacaTiket(token, { userId: user.id, kategori }, Date.now(), authSecret());
  if (!cek.ok) throw new AksiDitolakError(cek.pesan, field);
  const t = cek.tiket;
  const awal = usesDatabase() ? await bacaAwalBerkas(t.bucket, t.path, UPLOAD_RULES[kategori].maxBytes) : awalDemo(t, user);
  if (!awal) throw new AksiDitolakError(PESAN_HILANG, field);
  const isi = validateUpload(kategori, { name: t.nama, size: awal.size }, awal.head);
  // Content-Type tersimpan ikut dipakai saat berkas dibuka, jadi harus sama dengan jenis hasil magic bytes.
  const tolak = !isi.ok ? isi.message : awal.jenis !== null && awal.jenis !== isi.mime ? pesanTipeSalah(kategori) : null;
  if (tolak !== null || !isi.ok) {
    await buangSementara(t);
    throw new AksiDitolakError(tolak ?? pesanTipeSalah(kategori), field);
  }
  if (!usesDatabase()) {
    // Mode demo: service menyimpan isi berkas di memori seperti berkas yang dikirim bersama formulir.
    return new File([unggahanDemo().get(t.path)!.bytes], t.nama, { type: isi.mime });
  }
  return { sementara: true, kategori, bucket: t.bucket, path: t.path, name: t.nama, size: awal.size, type: isi.mime, kind: isi.kind } satisfies BerkasSementara;
}

async function keBerkas(nilai: FormDataEntryValue | null, field: string, kategori: UploadCategory, user: Pengguna): Promise<BerkasMasuk | null> {
  if (nilai instanceof File) return nilai.size > 0 ? nilai : null;
  if (typeof nilai !== "string" || nilai.trim() === "") return null;
  return dariTiket(nilai.trim(), field, kategori, user);
}

/**
 * Berkas satu field formulir: `File` (dikirim bersama formulir: uji, mode tanpa JS) diteruskan apa adanya; tiket
 * unggah langsung diperiksa lalu dijadikan berkas sementara (db) atau `File` dari memori (demo). Tanpa berkas → null.
 * Ditolak → AksiDitolakError pada `field`.
 */
export async function berkasDariForm(fd: FormData, field: string, kategori: UploadCategory, user: Pengguna): Promise<BerkasMasuk | null> {
  cekPenanda(fd, field);
  return keBerkas(fd.get(field), field, kategori, user);
}

/** Seperti `berkasDariForm` untuk field yang boleh berisi beberapa berkas (`fd.getAll`). */
export async function banyakBerkasDariForm(fd: FormData, field: string, kategori: UploadCategory, user: Pengguna): Promise<BerkasMasuk[]> {
  cekPenanda(fd, field);
  const out: BerkasMasuk[] = [];
  for (const nilai of fd.getAll(field)) {
    const b = await keBerkas(nilai, field, kategori, user);
    if (b) out.push(b);
  }
  return out;
}

/* ---------------- Pembersihan harian ---------------- */

export interface RingkasanBersihSementara {
  dihapus: number;
  gagal: number;
  perBucket: Record<string, number>;
}

const UKURAN_BATCH_HAPUS = 100;

/**
 * Langkah cron harian (mode db): hapus berkas di `sementara/` yang lebih tua dari 24 jam pada setiap bucket
 * `UPLOAD_RULES`. Kegagalan satu folder atau satu batch dicatat ke log dan dihitung, tidak menghentikan sisanya.
 */
export async function bersihkanUnggahanSementara(now: Date): Promise<RingkasanBersihSementara> {
  const hasil: RingkasanBersihSementara = { dihapus: 0, gagal: 0, perBucket: {} };
  if (!usesDatabase()) return hasil;
  const buckets = [...new Set(Object.values(UPLOAD_RULES).map((r) => r.bucket))];
  for (const bucket of buckets) {
    let dihapus = 0;
    try {
      const atas = await daftarIsiFolder(bucket, AWALAN_SEMENTARA);
      const usang = pilihSementaraUsang(atas, now.getTime()).map((n) => `${AWALAN_SEMENTARA}/${n}`);
      for (const folder of atas.filter((e) => !e.id).map((e) => e.name)) {
        try {
          const isi = await daftarIsiFolder(bucket, `${AWALAN_SEMENTARA}/${folder}`);
          usang.push(...pilihSementaraUsang(isi, now.getTime()).map((n) => `${AWALAN_SEMENTARA}/${folder}/${n}`));
        } catch (error) {
          hasil.gagal++;
          console.error("[cron] bersihkan_unggahan_sementara: gagal membaca folder", { bucket, folder, error });
        }
      }
      for (let i = 0; i < usang.length; i += UKURAN_BATCH_HAPUS) {
        const batch = usang.slice(i, i + UKURAN_BATCH_HAPUS);
        try {
          await removeFiles(bucket, batch);
          dihapus += batch.length;
        } catch (error) {
          hasil.gagal++;
          console.error("[cron] bersihkan_unggahan_sementara: gagal menghapus", { bucket, jumlah: batch.length, error });
        }
      }
    } catch (error) {
      hasil.gagal++;
      console.error("[cron] bersihkan_unggahan_sementara: gagal membaca bucket", { bucket, error });
    }
    hasil.perBucket[bucket] = dihapus;
    hasil.dihapus += dihapus;
  }
  console.info("[cron] bersihkan_unggahan_sementara", hasil);
  return hasil;
}
