/**
 * Modul_Konten (tugas 18.5, Req 28.2): CMS berita dan galeri untuk Huminfo dan Admin_Sistem, serta pembacaan publik
 * yang dipakai landing page (`getBeritaTerbit`, `getBeritaBySlug`, `getGaleri`). Fungsi publik hanya mengembalikan
 * konten yang tampil pada saat itu: terbit dan `terbitPada <= now` (tanggal masa depan = terjadwal).
 *
 * Isi berita disimpan sebagai HTML yang disaring allow-list (`lib/services/konten/html.ts`) dan disaring ulang saat
 * dirender; isi lama berupa teks polos tetap tampil benar. Foto diunggah satu per satu lewat `POST /api/konten/gambar`
 * (sudah dikecilkan di peramban), lalu daftar urutnya ikut tersimpan bersama konten. Foto yang dibuang ikut dihapus
 * dari penyimpanan.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { kenaliGambar, MAKS_BYTE_BESAR, MAKS_BYTE_KECIL, MIME_GAMBAR } from "@/lib/gambar/jenis";
import { type JenisKonten, kontenGambarHapusSchema, kontenGambarSchema, kontenIdSchema, kontenMediaSchema, kontenSchema, kontenTerbitSchema, type MediaKontenInput } from "@/lib/validation/desain";
import { AksiDitolakError, InputTidakValidError, parseInput, TidakDitemukanError } from "../errors";
import {
  dateKeWaktuWib,
  hitungPertamaTerbit,
  JADWAL_MAKS_MS,
  jumlahHalaman,
  rencanakanSlug,
  SlugBentrokError,
  slugTerkunci,
  statusKonten,
  type StatusKonten,
  tampilPublik,
  UKURAN_HALAMAN_BERITA,
  waktuWibKeDate,
} from "../konten/aturan";
import { adaGambar, bacaGambar, type EkstensiGambar, hapusGambar, type IsiGambar, pathGambarBaru, pathMilikKonten, simpanGambar } from "../konten/gambar";
import { bersihkanHtml, htmlKeTeks, isiKeHtml, ringkasTeks } from "../konten/html";
import { withTransaction } from "../tx";
import { desainRepo } from "./repo";
import type { KontenRecord, MediaKonten } from "./types";

type Actor = SessionUser;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Maksimal foto per konten agar halaman publik tetap ringan. */
export const MAKS_MEDIA = 20;

/* ---------------- Foto ---------------- */

/** ID stabil sebuah foto: `id` unggahan editor, atau nama berkas lama tanpa ekstensi. */
export function idMedia(m: MediaKonten): string {
  if (m.id) return m.id;
  const dasar = (m.path.split("/").pop() ?? m.path).replace(/\.[^.]+$/, "");
  return dasar.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64) || "foto";
}

/** Alamat foto tanpa query string (next/image mensyaratkan pola untuk query di Next.js 16). */
const urlGambar = (kontenId: string, id: string, kecil = false) => `/api/konten/gambar/${kontenId}/${id}${kecil ? "-kecil" : ""}`;

/** Foto untuk editor dan daftar CMS. */
export interface FotoKonten {
  id: string;
  path: string;
  pathKecil?: string;
  nama: string;
  keterangan: string;
  lebar?: number;
  tinggi?: number;
  url: string;
  urlKecil: string;
}

function keFoto(kontenId: string, m: MediaKonten): FotoKonten {
  const id = idMedia(m);
  return {
    id,
    path: m.path,
    pathKecil: m.pathKecil,
    nama: m.nama,
    keterangan: m.keterangan ?? "",
    lebar: m.lebar,
    tinggi: m.tinggi,
    url: urlGambar(kontenId, id),
    urlKecil: m.pathKecil ? urlGambar(kontenId, id, true) : urlGambar(kontenId, id),
  };
}

/* ---------------- CMS ---------------- */

export interface KontenItem {
  id: string;
  jenis: JenisKonten;
  judul: string;
  slug: string;
  status: StatusKonten;
  terbit: boolean;
  /** ISO; tanggal yang tampil di berita (bisa di masa depan bila terjadwal). */
  terbitPada: string | null;
  dibuat: string;
  diperbarui: string;
  media: FotoKonten[];
}

function keItem(k: KontenRecord, now: Date): KontenItem {
  return {
    id: k.id,
    jenis: k.jenis,
    judul: k.judul,
    slug: k.slug,
    status: statusKonten(k, now),
    terbit: k.terbit,
    terbitPada: k.terbitPada?.toISOString() ?? null,
    dibuat: k.createdAt.toISOString(),
    diperbarui: k.diperbaruiPada.toISOString(),
    media: k.mediaPaths.map((m) => keFoto(k.id, m)),
  };
}

export async function daftarKonten(user: Actor, now = new Date()) {
  await authorize(user, "konten.kelola");
  const semua = (await desainRepo().listKonten()).sort((a, b) => b.diperbaruiPada.getTime() - a.diperbaruiPada.getTime()).map((k) => keItem(k, now));
  return {
    berita: semua.filter((k) => k.jenis === "berita"),
    galeri: semua.filter((k) => k.jenis === "galeri"),
  };
}

/** Data awal editor. `isi` berita selalu HTML (isi lama dikonversi); galeri berisi deskripsi teks polos. */
export interface KontenEditor {
  id: string;
  baru: boolean;
  jenis: JenisKonten;
  judul: string;
  isi: string;
  slug: string;
  slugLama: string[];
  slugTerkunci: boolean;
  status: StatusKonten;
  terbit: boolean;
  /** Jam dinding WIB `YYYY-MM-DDTHH:mm`, atau "" bila belum ditentukan. */
  terbitPada: string;
  media: FotoKonten[];
  /** `diperbaruiPada` (ISO) untuk mendeteksi suntingan pengurus lain; "" untuk konten baru. */
  versi: string;
}

/** Siapkan editor kosong; ID dibuat di depan agar foto bisa diunggah sebelum konten disimpan. */
export async function kontenBaruEditor(user: Actor, jenis: JenisKonten): Promise<KontenEditor> {
  await authorize(user, "konten.kelola");
  return { id: crypto.randomUUID(), baru: true, jenis, judul: "", isi: "", slug: "", slugLama: [], slugTerkunci: false, status: "draf", terbit: false, terbitPada: "", media: [], versi: "" };
}

export async function bukaKontenEditor(user: Actor, id: string, now = new Date()): Promise<KontenEditor> {
  await authorize(user, "konten.kelola");
  const k = UUID_REGEX.test(id) ? await desainRepo().getKonten(id) : null;
  if (!k) throw new TidakDitemukanError("Konten tidak ditemukan. Mungkin sudah dihapus.");
  return {
    id: k.id,
    baru: false,
    jenis: k.jenis,
    judul: k.judul,
    isi: k.jenis === "berita" ? isiKeHtml(k.isi, k.formatIsi) : (k.formatIsi === "html" ? htmlKeTeks(k.isi ?? "") : (k.isi ?? "")),
    slug: k.slug,
    slugLama: k.slugLama,
    slugTerkunci: slugTerkunci(k.pertamaTerbitPada, now),
    status: statusKonten(k, now),
    terbit: k.terbit,
    terbitPada: k.terbitPada ? dateKeWaktuWib(k.terbitPada) : "",
    media: k.mediaPaths.map((m) => keFoto(k.id, m)),
    versi: k.diperbaruiPada.toISOString(),
  };
}

/** Rakit daftar foto akhir dari urutan editor; hanya foto lama konten ini atau unggahan baru miliknya yang diterima. */
async function susunMedia(kontenId: string, masukan: MediaKontenInput[], sebelum: readonly MediaKonten[]): Promise<MediaKonten[]> {
  const lamaById = new Map(sebelum.map((m) => [idMedia(m), m]));
  const hasil: MediaKonten[] = [];
  const terpakai = new Set<string>();
  for (const m of masukan) {
    if (terpakai.has(m.id)) continue;
    terpakai.add(m.id);
    const lama = lamaById.get(m.id);
    if (lama && lama.path === m.path) {
      hasil.push({ ...lama, keterangan: m.keterangan });
      continue;
    }
    const sah = pathMilikKonten(m.path, kontenId, m.id, false) && (!m.pathKecil || pathMilikKonten(m.pathKecil, kontenId, m.id, true));
    if (!sah || !(await adaGambar(m.path))) {
      throw new AksiDitolakError("Ada foto yang belum selesai diunggah atau sudah terhapus. Hapus foto bertanda merah, lalu unggah ulang.", "media");
    }
    hasil.push({ id: m.id, path: m.path, pathKecil: m.pathKecil, nama: m.nama.slice(0, 200), keterangan: m.keterangan, lebar: m.lebar, tinggi: m.tinggi });
  }
  return hasil;
}

/** Berkas yang dikirim langsung ke `simpanKonten` (API lama dan uji): divalidasi lalu disimpan tanpa versi kecil. */
async function simpanBerkasLangsung(files: readonly File[], kontenId: string): Promise<MediaKonten[]> {
  const out: MediaKonten[] = [];
  for (const f of files.filter((x) => x && x.size > 0)) {
    if (f.size > 25 * 1024 * 1024) throw new AksiDitolakError("Foto terlalu besar. Ukuran maksimal 25 MB.", "media");
    const bytes = new Uint8Array(await f.arrayBuffer());
    const jenis = kenaliGambar(bytes.subarray(0, 16));
    if (!jenis || jenis === "heic") throw new AksiDitolakError("Foto harus berupa JPG, PNG, atau WebP.", "media");
    const id = crypto.randomUUID();
    const path = pathGambarBaru(kontenId, id, jenis);
    await simpanGambar(path, bytes, MIME_GAMBAR[jenis]);
    out.push({ id, path, nama: f.name.slice(0, 200) });
  }
  return out;
}

const pathsMedia = (m: MediaKonten) => [m.path, m.pathKecil ?? ""].filter(Boolean);

export interface HasilSimpanKonten {
  id: string;
  baru: boolean;
  jenis: JenisKonten;
  slug: string;
  slugLama: string[];
  status: StatusKonten;
  /** ISO. */
  terbitPada: string | null;
  slugTerkunci: boolean;
  /** Alamat berubah dan alamat lama kini dialihkan. */
  dialihkan: boolean;
  /** `diperbaruiPada` baru (ISO) untuk simpanan berikutnya dari editor yang sama. */
  versi: string;
}

/**
 * Buat atau ubah berita/galeri. `media` (JSON di input) menggantikan seluruh daftar foto sesuai urutan editor;
 * `files` (opsional) ditambahkan di belakang. Galeri terbit wajib memuat minimal satu foto.
 */
export async function simpanKonten(user: Actor, input: unknown, files: readonly File[] = [], now = new Date()): Promise<HasilSimpanKonten> {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenSchema, input);
  const repo = desainRepo();
  const sebelum = v.id ? await repo.getKonten(v.id) : null;
  if (v.id && !sebelum && v.versi) throw new TidakDitemukanError("Konten ini sudah dihapus pengurus lain. Salin tulisan Anda, lalu buat konten baru.");
  if (sebelum && sebelum.jenis !== v.jenis) throw new AksiDitolakError("Jenis konten tidak dapat diubah. Buat konten baru.", "jenis");
  if (sebelum && v.versi && sebelum.diperbaruiPada.toISOString() !== v.versi) {
    throw new AksiDitolakError("Konten ini baru saja diubah pengurus lain. Tulisan Anda tetap tersimpan di perangkat ini: salin dulu, muat ulang halaman, lalu tempel kembali.");
  }

  const kontenId = sebelum?.id ?? v.id ?? crypto.randomUUID();
  const dasarMedia = v.media === null ? (sebelum?.mediaPaths ?? []) : await susunMedia(kontenId, v.media, sebelum?.mediaPaths ?? []);
  const semuaMedia = [...dasarMedia, ...(await simpanBerkasLangsung(files, kontenId))];
  if (semuaMedia.length > MAKS_MEDIA) throw new AksiDitolakError(`Maksimal ${MAKS_MEDIA} foto per konten. Hapus sebagian foto.`, "media");
  if (v.terbit && v.jenis === "galeri" && semuaMedia.length === 0) throw new AksiDitolakError("Galeri yang diterbitkan harus memuat minimal satu foto.", "media");

  // Isi: berita dari editor disaring; deskripsi galeri dan isi lama tetap teks polos.
  const html = v.jenis === "berita" && v.formatIsi === "html";
  const isi = html ? bersihkanHtml(v.isi) : v.isi;
  if (v.jenis === "berita" && (html ? htmlKeTeks(isi) : isi).trim().length < 10) throw new InputTidakValidError({ isi: "Isi berita wajib diisi (min. 10 karakter)" });

  // Tanggal: kosong = saat diterbitkan (konten yang sudah tampil mempertahankan tanggalnya).
  let terbitPada: Date | null;
  if (v.terbitPada) {
    terbitPada = waktuWibKeDate(v.terbitPada);
    if (!terbitPada) throw new InputTidakValidError({ terbitPada: "Isi tanggal dan jam terbit dengan benar" });
    if (terbitPada.getTime() > now.getTime() + JADWAL_MAKS_MS) throw new InputTidakValidError({ terbitPada: "Jadwal terbit paling jauh satu tahun dari sekarang" });
    if (terbitPada.getFullYear() < 2000) throw new InputTidakValidError({ terbitPada: "Tahun terbit tidak valid" });
  } else if (v.terbit) {
    terbitPada = sebelum && statusKonten(sebelum, now) === "terbit" ? (sebelum.terbitPada ?? now) : now;
  } else {
    terbitPada = null;
  }
  const pertamaTerbitPada = hitungPertamaTerbit({ sebelum: sebelum?.pertamaTerbitPada ?? null, terbit: v.terbit, terbitPada, now });

  // Slug: otomatis dari judul sampai konten pernah tampil; sesudahnya terkunci, perubahan manual dialihkan.
  const lain = (await repo.listKonten()).filter((k) => k.id !== kontenId);
  const dipakai = new Set(lain.flatMap((k) => [k.slug, ...k.slugLama]));
  let rencana;
  try {
    rencana = rencanakanSlug({
      judul: v.judul,
      slugManual: v.slug,
      sebelum: sebelum ? { slug: sebelum.slug, slugLama: sebelum.slugLama, terkunci: slugTerkunci(sebelum.pertamaTerbitPada, now) } : null,
      dipakai: (s) => dipakai.has(s),
    });
  } catch (error) {
    if (error instanceof SlugBentrokError) throw new AksiDitolakError(error.message, "slug");
    throw error;
  }

  const data = {
    judul: v.judul,
    slug: rencana.slug,
    slugLama: rencana.slugLama,
    isi: isi || null,
    formatIsi: html ? ("html" as const) : ("teks" as const),
    mediaPaths: semuaMedia,
    terbit: v.terbit,
    terbitPada,
    pertamaTerbitPada,
  };
  const status = statusKonten(data, now);
  const hasil = await withTransaction(async (u) => {
    const r = desainRepo(u.db);
    if (sebelum) {
      await r.updateKonten(sebelum.id, { ...data, diperbaruiPada: now });
      await u.audit({
        pelakuId: user.id,
        aksi: "konten_diubah",
        entitas: "konten_publik",
        entitasId: sebelum.id,
        sebelum: { judul: sebelum.judul, slug: sebelum.slug, status: statusKonten(sebelum, now), terbitPada: sebelum.terbitPada?.toISOString() ?? null, jumlahMedia: sebelum.mediaPaths.length },
        sesudah: { judul: data.judul, slug: data.slug, status, terbitPada: terbitPada?.toISOString() ?? null, jumlahMedia: semuaMedia.length },
      });
      return { id: sebelum.id, baru: false };
    }
    const rec = await r.insertKonten({ id: kontenId, jenis: v.jenis, ...data, penulisId: user.id, diperbaruiPada: now });
    await u.audit({ pelakuId: user.id, aksi: "konten_dibuat", entitas: "konten_publik", entitasId: rec.id, sesudah: { jenis: v.jenis, judul: data.judul, slug: data.slug, status, terbitPada: terbitPada?.toISOString() ?? null, jumlahMedia: semuaMedia.length } });
    return { id: rec.id, baru: true };
  });

  // Foto yang dibuang dari konten ikut dihapus dari penyimpanan (setelah perubahan data berhasil).
  if (sebelum) {
    const tetap = new Set(semuaMedia.flatMap(pathsMedia));
    await hapusGambar(sebelum.mediaPaths.flatMap(pathsMedia).filter((p) => !tetap.has(p)));
  }
  return {
    ...hasil,
    jenis: v.jenis,
    slug: rencana.slug,
    slugLama: rencana.slugLama,
    slugTerkunci: slugTerkunci(pertamaTerbitPada, now),
    status,
    terbitPada: terbitPada?.toISOString() ?? null,
    dialihkan: rencana.dialihkan,
    versi: now.toISOString(),
  };
}

/** Terbitkan (memakai tanggal yang sudah dipilih, atau sekarang) atau tarik konten dari halaman publik. */
export async function ubahTerbitKonten(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenTerbitSchema, input);
  const k = await desainRepo().getKonten(v.id);
  if (!k) throw new TidakDitemukanError("Konten tidak ditemukan.");
  if (v.terbit && k.jenis === "galeri" && k.mediaPaths.length === 0) throw new AksiDitolakError("Galeri yang diterbitkan harus memuat minimal satu foto.");
  const terbitPada = v.terbit ? (k.terbitPada ?? now) : k.terbitPada;
  const pertamaTerbitPada = hitungPertamaTerbit({ sebelum: k.pertamaTerbitPada, terbit: v.terbit, terbitPada, now });
  const status = statusKonten({ terbit: v.terbit, terbitPada }, now);
  await withTransaction(async (u) => {
    await desainRepo(u.db).updateKonten(k.id, { terbit: v.terbit, terbitPada, pertamaTerbitPada, diperbaruiPada: now });
    await u.audit({ pelakuId: user.id, aksi: v.terbit ? "konten_diterbitkan" : "konten_ditarik", entitas: "konten_publik", entitasId: k.id, sebelum: { status: statusKonten(k, now) }, sesudah: { status } });
  });
  return { terbit: v.terbit, status, jenis: k.jenis, slug: k.slug, slugLama: k.slugLama, terbitPada: terbitPada?.toISOString() ?? null };
}

export async function hapusKonten(user: Actor, input: unknown) {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenIdSchema, input);
  const k = await desainRepo().getKonten(v.id);
  if (!k) throw new TidakDitemukanError("Konten tidak ditemukan.");
  await withTransaction(async (u) => {
    await desainRepo(u.db).deleteKonten(k.id);
    await u.audit({ pelakuId: user.id, aksi: "konten_dihapus", entitas: "konten_publik", entitasId: k.id, sebelum: { jenis: k.jenis, judul: k.judul, slug: k.slug, terbit: k.terbit, jumlahMedia: k.mediaPaths.length } });
  });
  await hapusGambar(k.mediaPaths.flatMap(pathsMedia));
  return { jenis: k.jenis, slug: k.slug, slugLama: k.slugLama };
}

/** Hapus satu gambar dari konten (indeks `n`). Dipertahankan untuk kompatibilitas; editor memakai `simpanKonten`. */
export async function hapusMediaKonten(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenMediaSchema, input);
  const k = await desainRepo().getKonten(v.id);
  if (!k) throw new TidakDitemukanError("Konten tidak ditemukan.");
  const hapus = k.mediaPaths[v.n];
  if (!hapus) throw new TidakDitemukanError("Gambar tidak ditemukan.");
  const sisa = k.mediaPaths.filter((_, i) => i !== v.n);
  if (k.terbit && k.jenis === "galeri" && sisa.length === 0) throw new AksiDitolakError("Galeri yang terbit harus menyisakan minimal satu foto. Tarik galeri dari publik lebih dulu.");
  await withTransaction(async (u) => {
    await desainRepo(u.db).updateKonten(k.id, { mediaPaths: sisa, diperbaruiPada: now });
    await u.audit({ pelakuId: user.id, aksi: "konten_media_dihapus", entitas: "konten_publik", entitasId: k.id, sebelum: { jumlahMedia: k.mediaPaths.length, nama: hapus.nama }, sesudah: { jumlahMedia: sisa.length } });
  });
  await hapusGambar(pathsMedia(hapus));
  return { jenis: k.jenis, slug: k.slug, slugLama: k.slugLama };
}

/* ---------------- Unggah foto (satu foto per permintaan) ---------------- */

async function cekBerkasGambar(f: File, maks: number): Promise<{ bytes: Uint8Array; ekstensi: EkstensiGambar }> {
  if (f.size <= 0) throw new AksiDitolakError("Berkas foto kosong. Pilih foto lain.", "foto");
  if (f.size > maks) throw new AksiDitolakError("Foto masih terlalu besar setelah dikecilkan. Pilih foto lain.", "foto");
  const bytes = new Uint8Array(await f.arrayBuffer());
  const jenis = kenaliGambar(bytes.subarray(0, 16));
  if (!jenis || jenis === "heic") throw new AksiDitolakError("Berkas ini bukan foto JPG, PNG, atau WebP.", "foto");
  return { bytes, ekstensi: jenis };
}

/**
 * Simpan satu foto hasil kecilkan peramban (besar ≤ 3 MB, kecil ≤ 600 KB). Foto belum menjadi bagian konten sampai
 * konten disimpan; `url`/`urlKecil` yang dikembalikan hanya bisa dibuka pengurus sampai saat itu.
 */
export async function unggahGambarKonten(user: Actor, input: unknown, besar: File | null, kecil: File | null): Promise<FotoKonten> {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenGambarSchema, input);
  if (!besar) throw new AksiDitolakError("Foto tidak terkirim. Coba lagi.", "foto");
  const b = await cekBerkasGambar(besar, MAKS_BYTE_BESAR);
  const k = kecil ? await cekBerkasGambar(kecil, MAKS_BYTE_KECIL) : null;
  const ada = await desainRepo().getKonten(v.kontenId);
  if (ada && ada.mediaPaths.length >= MAKS_MEDIA) throw new AksiDitolakError(`Konten ini sudah memuat ${MAKS_MEDIA} foto, batas maksimal.`, "foto");
  const id = crypto.randomUUID();
  const path = pathGambarBaru(v.kontenId, id, b.ekstensi);
  const pathKecil = k ? pathGambarBaru(v.kontenId, id, k.ekstensi, true) : undefined;
  await simpanGambar(path, b.bytes, MIME_GAMBAR[b.ekstensi]);
  if (k && pathKecil) await simpanGambar(pathKecil, k.bytes, MIME_GAMBAR[k.ekstensi]);
  const dasar = `/api/konten/gambar/${v.kontenId}/${id}`;
  return {
    id,
    path,
    pathKecil,
    nama: v.nama.slice(0, 200),
    keterangan: "",
    lebar: v.lebar || undefined,
    tinggi: v.tinggi || undefined,
    url: `${dasar}.${b.ekstensi}`,
    urlKecil: k ? `${dasar}-kecil.${k.ekstensi}` : `${dasar}.${b.ekstensi}`,
  };
}

const SEMUA_EKSTENSI: EkstensiGambar[] = ["webp", "jpg", "png"];

/** Buang foto yang sudah diunggah tetapi belum tersimpan di konten (mis. pengguna menekan Hapus sebelum menyimpan). */
export async function buangGambarKonten(user: Actor, input: unknown) {
  await authorize(user, "konten.kelola");
  const v = parseInput(kontenGambarHapusSchema, input);
  const k = await desainRepo().getKonten(v.kontenId);
  // Foto yang sudah menjadi bagian konten baru dihapus saat konten disimpan tanpa foto itu.
  if (k?.mediaPaths.some((m) => idMedia(m) === v.id)) return { dihapus: false };
  if (!UUID_REGEX.test(v.id)) return { dihapus: false };
  await hapusGambar(SEMUA_EKSTENSI.flatMap((e) => [pathGambarBaru(v.kontenId, v.id, e), pathGambarBaru(v.kontenId, v.id, e, true)]));
  return { dihapus: true };
}

/**
 * Isi foto untuk rute `GET /api/konten/gambar/[id]/[foto]`. `publik` = konten sedang tampil di situs (boleh di-cache
 * bersama). Konten belum tampil dan unggahan yang belum tersimpan hanya untuk pengurus (`staf`).
 */
export async function bukaGambarKonten(
  kontenId: string,
  idFoto: string,
  opsi: { kecil: boolean; ekstensi?: string | null; staf: () => Promise<boolean>; now?: Date },
): Promise<{ publik: boolean; isi: IsiGambar } | null> {
  const now = opsi.now ?? new Date();
  const k = await desainRepo().getKonten(kontenId);
  const m = k?.mediaPaths.find((x) => idMedia(x) === idFoto);
  if (k && m) {
    const publik = tampilPublik(k, now);
    if (!publik && !(await opsi.staf())) return null;
    const path = opsi.kecil && m.pathKecil ? m.pathKecil : m.path;
    const isi = await bacaGambar(path, Boolean(m.pathKecil));
    return isi ? { publik, isi } : null;
  }
  // Unggahan yang belum tersimpan (pratinjau di editor).
  const ekstensi = SEMUA_EKSTENSI.find((e) => e === opsi.ekstensi);
  if (!ekstensi || !UUID_REGEX.test(idFoto) || !(await opsi.staf())) return null;
  const isi = await bacaGambar(pathGambarBaru(kontenId, idFoto, ekstensi, opsi.kecil), true);
  return isi ? { publik: false, isi } : null;
}

/** Rute lama `GET /api/konten/media/[id]/[n]` (URL yang mungkin sudah dibagikan): foto ke-`n` menurut urutan. */
export async function bukaMediaKontenIndeks(kontenId: string, n: number, staf: () => Promise<boolean>) {
  const k = await desainRepo().getKonten(kontenId);
  const m = k?.mediaPaths[n];
  if (!k || !m) return null;
  return bukaGambarKonten(kontenId, idMedia(m), { kecil: false, staf });
}

/* ---------------- Pembacaan publik ---------------- */

export interface FotoPublik {
  url: string;
  urlKecil: string;
  /** Keterangan foto dari Huminfo (boleh kosong). */
  keterangan: string;
  /** Teks alternatif: keterangan, atau "<judul>, foto ke-n". */
  alt: string;
  lebar: number | null;
  tinggi: number | null;
}

export interface BeritaPublik {
  id: string;
  judul: string;
  slug: string;
  /** Awal isi, maksimal ±180 karakter, dipotong di batas kata. */
  ringkasan: string;
  /** Isi sebagai teks polos (paragraf dipisah baris kosong). */
  isi: string;
  /** Isi sebagai HTML yang sudah disaring, siap dirender. */
  isiHtml: string;
  /** ISO. */
  terbitPada: string;
  /** Sampul (foto pertama) ukuran besar. */
  gambarUrl: string | null;
  /** Sampul ukuran kecil untuk kartu. */
  gambarKecilUrl: string | null;
  /** Semua foto, sampul lebih dulu. */
  gambar: FotoPublik[];
}

export interface GaleriPublik {
  id: string;
  judul: string;
  slug: string;
  deskripsi: string;
  terbitPada: string;
  foto: (FotoPublik & { nama: string })[];
}

function keFotoPublik(k: KontenRecord): (FotoPublik & { nama: string })[] {
  return k.mediaPaths.map((m, i) => {
    const f = keFoto(k.id, m);
    const keterangan = (m.keterangan ?? "").trim();
    return { url: f.url, urlKecil: f.urlKecil, keterangan, alt: keterangan || `${k.judul}, foto ke-${i + 1}`, lebar: m.lebar ?? null, tinggi: m.tinggi ?? null, nama: keterangan || m.nama };
  });
}

function keBerita(k: KontenRecord): BeritaPublik {
  const isiHtml = isiKeHtml(k.isi, k.formatIsi);
  const isi = k.formatIsi === "html" ? htmlKeTeks(isiHtml) : (k.isi ?? "").replace(/\r\n?/g, "\n");
  const gambar: FotoPublik[] = keFotoPublik(k).map((f) => ({ url: f.url, urlKecil: f.urlKecil, keterangan: f.keterangan, alt: f.alt, lebar: f.lebar, tinggi: f.tinggi }));
  return {
    id: k.id,
    judul: k.judul,
    slug: k.slug,
    ringkasan: ringkasTeks(isi),
    isi,
    isiHtml,
    terbitPada: (k.terbitPada ?? k.createdAt).toISOString(),
    gambarUrl: gambar[0]?.url ?? null,
    gambarKecilUrl: gambar[0]?.urlKecil ?? null,
    gambar,
  };
}

function keGaleri(k: KontenRecord): GaleriPublik {
  return {
    id: k.id,
    judul: k.judul,
    slug: k.slug,
    deskripsi: k.formatIsi === "html" ? htmlKeTeks(k.isi ?? "") : (k.isi ?? "").replace(/\r\n?/g, "\n").trim(),
    terbitPada: (k.terbitPada ?? k.createdAt).toISOString(),
    foto: keFotoPublik(k),
  };
}

/** Berita yang tampil (terbit, tanggal terbit sudah lewat), terbaru lebih dulu. Tanpa otorisasi: data publik. */
export async function getBeritaTerbit(opsi: { limit?: number; offset?: number } = {}, now = new Date()): Promise<BeritaPublik[]> {
  return (await desainRepo().listKontenTerbit("berita", now, opsi)).map(keBerita);
}

export async function hitungBeritaTerbit(now = new Date()): Promise<number> {
  return desainRepo().hitungKontenTerbit("berita", now);
}

/** Satu halaman daftar berita (halaman 1 = terbaru). `halaman` di luar rentang menghasilkan daftar kosong. */
export async function getHalamanBerita(halaman: number, now = new Date()) {
  const total = await hitungBeritaTerbit(now);
  const jumlah = jumlahHalaman(total);
  const berita = halaman >= 1 && halaman <= jumlah ? await getBeritaTerbit({ limit: UKURAN_HALAMAN_BERITA, offset: (halaman - 1) * UKURAN_HALAMAN_BERITA }, now) : [];
  return { berita, total, halaman, jumlahHalaman: jumlah };
}

/** Satu berita yang tampil menurut slug; null bila tidak ada, belum terbit, atau masih terjadwal. */
export async function getBeritaBySlug(slug: string, now = new Date()): Promise<BeritaPublik | null> {
  const k = await desainRepo().findKontenBySlug(slug);
  return k && k.jenis === "berita" && tampilPublik(k, now) ? keBerita(k) : null;
}

/** Slug baru untuk alamat lama berita yang alamatnya pernah diubah; null bila bukan alamat lama berita yang tampil. */
export async function cariSlugBaru(slugLama: string, now = new Date()): Promise<string | null> {
  const k = await desainRepo().findKontenBySlugLama(slugLama);
  return k && k.jenis === "berita" && tampilPublik(k, now) ? k.slug : null;
}

/** Album galeri yang tampil, terbaru lebih dulu. */
export async function getGaleri(opsi: { limit?: number } = {}, now = new Date()): Promise<GaleriPublik[]> {
  return (await desainRepo().listKontenTerbit("galeri", now, opsi)).map(keGaleri);
}

/** Pratinjau konten apa pun statusnya, persis seperti di situs; hanya untuk pengelola konten. */
export async function getPratinjauKonten(user: Actor, id: string, now = new Date()) {
  await authorize(user, "konten.kelola");
  const k = UUID_REGEX.test(id) ? await desainRepo().getKonten(id) : null;
  if (!k) throw new TidakDitemukanError("Konten tidak ditemukan.");
  return { status: statusKonten(k, now), jenis: k.jenis, berita: keBerita(k), galeri: keGaleri(k) };
}
