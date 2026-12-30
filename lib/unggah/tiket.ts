/**
 * Tiket unggah langsung (murni; dipakai server dan diuji tanpa jaringan).
 *
 * Alur: peramban meminta tiket (`mintaTiketUnggah`) → mengunggah berkas langsung ke path sementara
 * `sementara/<userId>/<uuid>.<ext>` di bucket kategori (Supabase Storage lewat URL unggah bertanda tangan, atau
 * `/api/unggah/lokal` pada mode demo) → formulir mengirim tiketnya, bukan berkasnya → Server Action memeriksa tiket
 * dan isi berkas lalu memindahkannya ke path akhir (`lib/services/unggah.ts`). Badan permintaan ke Vercel jadi kecil
 * berapa pun ukuran berkasnya.
 *
 * Tiket = token HMAC (`lib/auth/signed-token.ts`) berisi kategori, bucket, path, pemilik, nama berkas yang sudah
 * dibersihkan, dan waktu kedaluwarsa (2 jam, sama dengan umur URL unggah bertanda tangan Supabase).
 */
import { signToken, verifyToken } from "@/lib/auth/signed-token";
import { bersihkanNamaBerkas, type FileKind, isUploadCategory, kindFromFilename, MIME_BY_KIND, periksaNamaUkuran, UPLOAD_RULES, type UploadCategory } from "@/lib/validation/upload";

export const AWALAN_SEMENTARA = "sementara";
export const TIKET_TTL_MS = 2 * 60 * 60 * 1000;
/** Berkas sementara yang lebih tua dari ini dibuang tugas harian (tiket sudah lama kedaluwarsa). */
export const UMUR_SEMENTARA_MS = 24 * 60 * 60 * 1000;

/** Penanda di formulir: unggahan masih berjalan / gagal (lihat `components/patterns/FileUploadLangsung.tsx`). */
export const PENANDA_BERJALAN = "__unggahBerjalan";
export const PENANDA_GAGAL = "__unggahGagal";

/** Segmen path aman (sama dengan `buildPath` di `lib/supabase/storage.ts`). */
const SEGMEN_AMAN = /^[A-Za-z0-9_-]{1,64}$/;
const POLA_PATH = new RegExp(`^${AWALAN_SEMENTARA}/([A-Za-z0-9_-]{1,64})/[A-Za-z0-9_-]{1,64}\\.([a-z]+)$`);

export interface TiketUnggah extends Record<string, unknown> {
  p: "unggah";
  kategori: UploadCategory;
  bucket: string;
  path: string;
  userId: string;
  /** Nama asli yang sudah dibersihkan (`bersihkanNamaBerkas`); ekstensinya menentukan jenis yang diharapkan. */
  nama: string;
  exp: number;
}

/** Hasil `mintaTiketUnggah` untuk peramban. `jenis` = Content-Type yang wajib dipakai saat PUT. */
export type HasilTiketUnggah =
  | { ok: true; tiket: string; unggah: { url: string; metode: "PUT"; jenis: string } }
  | { ok: false; pesan: string };

export type PermintaanTiket = { ok: true; kategori: UploadCategory; kind: FileKind; nama: string } | { ok: false; pesan: string };

/** Validasi permintaan tiket dari peramban: kategori dikenal, ekstensi diizinkan, 0 < ukuran ≤ batas. */
export function periksaPermintaanTiket(input: unknown): PermintaanTiket {
  const o = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (!isUploadCategory(o.kategori)) return { ok: false, pesan: "Jenis unggahan tidak dikenal. Muat ulang halaman lalu coba lagi." };
  if (typeof o.nama !== "string" || typeof o.ukuran !== "number" || !Number.isFinite(o.ukuran)) {
    return { ok: false, pesan: "Data berkas tidak lengkap. Pilih berkasnya lagi." };
  }
  const cek = periksaNamaUkuran(o.kategori, { name: o.nama, size: o.ukuran });
  if (!cek.ok) return { ok: false, pesan: cek.message };
  const bersih = bersihkanNamaBerkas(o.nama, `berkas.${cek.kind}`);
  // Jaga agar ekstensi nama tersimpan tetap sama dengan jenis yang diperiksa (dipakai lagi saat finalisasi).
  const nama = kindFromFilename(bersih) === cek.kind ? bersih : `${bersih}.${cek.kind}`;
  return { ok: true, kategori: o.kategori, kind: cek.kind, nama };
}

/** `sementara/<userId>/<uuid>.<ext>`; melempar bila ID tidak aman dipakai sebagai segmen path. */
export function pathSementara(userId: string, uuid: string, kind: FileKind): string {
  if (!SEGMEN_AMAN.test(userId) || !SEGMEN_AMAN.test(uuid)) throw new Error("ID tidak aman untuk path unggahan sementara.");
  return `${AWALAN_SEMENTARA}/${userId}/${uuid}.${kind}`;
}

export async function buatTiket(
  opsi: { kategori: UploadCategory; kind: FileKind; nama: string; userId: string; uuid: string },
  nowMs: number,
  secret: string,
): Promise<{ tiket: string; payload: TiketUnggah; jenis: string }> {
  const payload: TiketUnggah = {
    p: "unggah",
    kategori: opsi.kategori,
    bucket: UPLOAD_RULES[opsi.kategori].bucket,
    path: pathSementara(opsi.userId, opsi.uuid, opsi.kind),
    userId: opsi.userId,
    nama: opsi.nama,
    exp: nowMs + TIKET_TTL_MS,
  };
  return { tiket: await signToken(payload, secret), payload, jenis: MIME_BY_KIND[opsi.kind] };
}

export type CekTiket =
  | { ok: true; tiket: TiketUnggah }
  | { ok: false; alasan: "tidak-sah" | "kedaluwarsa" | "akun-lain" | "kategori-lain"; pesan: string };

const PESAN_TIKET: Record<Exclude<CekTiket, { ok: true }>["alasan"], string> = {
  "tidak-sah": "Tanda unggahan berkas tidak sah. Hapus berkasnya lalu unggah ulang.",
  kedaluwarsa: "Unggahan berkas sudah lewat 2 jam. Hapus berkasnya lalu unggah ulang.",
  "akun-lain": "Berkas ini diunggah dari akun lain. Unggah ulang berkasnya dari akun Anda.",
  "kategori-lain": "Berkas ini diunggah untuk formulir lain. Unggah ulang berkasnya di formulir ini.",
};

/**
 * Periksa tanda tangan, bentuk, kedaluwarsa, pemilik, dan (bila diberikan) kategori yang diharapkan pemanggil.
 * `kategori: null` = terima kategori apa pun yang tercatat di tiket (dipakai rute unggah lokal).
 */
export async function bacaTiket(token: string | null | undefined, harapan: { userId: string; kategori: UploadCategory | null }, nowMs: number, secret: string): Promise<CekTiket> {
  const gagal = (alasan: Exclude<CekTiket, { ok: true }>["alasan"]): CekTiket => ({ ok: false, alasan, pesan: PESAN_TIKET[alasan] });
  const t = await verifyToken<Partial<TiketUnggah>>(token, secret);
  if (
    !t ||
    t.p !== "unggah" ||
    !isUploadCategory(t.kategori) ||
    typeof t.bucket !== "string" ||
    typeof t.path !== "string" ||
    typeof t.userId !== "string" ||
    typeof t.nama !== "string" ||
    typeof t.exp !== "number"
  ) {
    return gagal("tidak-sah");
  }
  // Tiket hanya dibuat server, jadi ini pertahanan berlapis: path tetap di folder sementara milik pemiliknya,
  // dan ekstensi path, ekstensi nama, serta kategori saling cocok.
  const m = POLA_PATH.exec(t.path);
  const boleh: readonly FileKind[] = UPLOAD_RULES[t.kategori].kinds;
  if (t.bucket !== UPLOAD_RULES[t.kategori].bucket || !m || m[1] !== t.userId || !boleh.includes(m[2] as FileKind) || kindFromFilename(t.nama) !== m[2]) {
    return gagal("tidak-sah");
  }
  if (nowMs > t.exp) return gagal("kedaluwarsa");
  if (t.userId !== harapan.userId) return gagal("akun-lain");
  if (harapan.kategori !== null && t.kategori !== harapan.kategori) return gagal("kategori-lain");
  return { ok: true, tiket: t as TiketUnggah };
}

/** Entri hasil `storage.list()` Supabase (folder: `id` null). */
export interface EntriPenyimpanan {
  name: string;
  id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * Pilih berkas (bukan folder) yang dibuat lebih dari `umurMs` lalu. Entri tanpa waktu yang terbaca dibiarkan:
 * lebih aman menunggu daripada menghapus unggahan yang mungkin sedang dipakai.
 */
export function pilihSementaraUsang(entri: readonly EntriPenyimpanan[], nowMs: number, umurMs = UMUR_SEMENTARA_MS): string[] {
  const batas = nowMs - umurMs;
  return entri
    .filter((e) => Boolean(e.id))
    .filter((e) => {
      const t = Date.parse(e.created_at ?? e.updated_at ?? "");
      return Number.isFinite(t) && t < batas;
    })
    .map((e) => e.name);
}
