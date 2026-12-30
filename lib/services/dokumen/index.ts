/**
 * Service Modul_Dokumen (tugas 19.1–19.2, Req 26): unggah dokumen, pengelompokan Periode/Bidang/Kegiatan/jenis,
 * pencarian kata kunci yang menghormati tingkat akses, Surat Keluar bernomor otomatis, dan unggah LPJ yang
 * menandai Tugas "Unggah LPJ" selesai menunggu verifikasi Sekretaris.
 *
 * Penyaringan tingkat akses terjadi di repositori (`tingkat` wajib), sebelum pencarian kata kunci, sehingga
 * dokumen di luar hak baca tidak pernah ikut diproses maupun dihitung.
 */
import "server-only";
import { writeAccessDenied } from "@/lib/audit";
import { can, ForbiddenError } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import {
  bolehBacaDokumen,
  cocokKataKunci,
  JENIS_DOKUMEN,
  type JenisDokumen,
  jenisLpjDariJudulTugas,
  LABEL_JENIS_DOKUMEN,
  LABEL_TINGKAT_AKSES,
  TINGKAT_AKSES,
  type TingkatAkses,
  tingkatTerlihat,
} from "@/lib/domain/dokumen";
import { FormatNomorTidakValidError } from "@/lib/domain/errors";
import { nomorSuratBerikut } from "@/lib/domain/penomoran";
import { tahunWIB } from "@/lib/domain/waktu";
import { kirimNotifikasi } from "@/lib/notif";
import { filterDokumenSchema, idDokumenSchema, suratKeluarSchema, suratMasukSchema, unggahDokumenSchema, unggahLpjSchema } from "@/lib/validation/sekretariat";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { kegiatanRepo } from "../kegiatan/repo";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { tugasRepo } from "../tugas/repo";
import { withTransaction } from "../tx";
import { ambilBerkas, type BerkasHasil, BUCKET_DOKUMEN, simpanBerkas } from "./berkas";
import { dokumenRepo, type DokumenRecord } from "./repo";

export { LABEL_JENIS_DOKUMEN, LABEL_TINGKAT_AKSES };
export type { DokumenRecord };

type Actor = SessionUser;

export const UKURAN_HALAMAN_DOKUMEN = 12;

export interface DokumenItem {
  id: string;
  judul: string;
  jenis: JenisDokumen;
  tingkatAkses: TingkatAkses;
  periodeNama: string;
  bidangNama: string | null;
  kegiatanNama: string | null;
  nomorSurat: string | null;
  keterangan: string | null;
  berkasNama: string | null;
  adaBerkas: boolean;
  pengunggahNama: string | null;
  createdAt: Date;
  /** Berkas surat belum diunggah dan pemanggil berhak melampirkannya. */
  bolehLampirkan: boolean;
}

async function petaNama() {
  const org = organisasiRepo();
  const [periode, kegiatan] = await Promise.all([org.listPeriode(), kegiatanRepo().listKegiatan()]);
  const bidang = new Map<string, string>();
  for (const p of periode) for (const b of await org.listBidang(p.id)) bidang.set(b.id, b.nama);
  return { periode: new Map(periode.map((p) => [p.id, p.nama])), bidang, kegiatan: new Map(kegiatan.map((k) => [k.id, k.nama])) };
}

async function jadikanItem(user: Actor, daftar: readonly DokumenRecord[]): Promise<DokumenItem[]> {
  const nama = await petaNama();
  const akun = new Map<string, string | null>();
  const org = organisasiRepo();
  for (const id of new Set(daftar.map((d) => d.diunggahOleh).filter((x): x is string => Boolean(x)))) akun.set(id, (await org.getAkun(id))?.nama ?? null);
  const bolehSurat = can(user, "surat.kelola");
  return daftar.map((d) => ({
    id: d.id,
    judul: d.judul,
    jenis: d.jenis,
    tingkatAkses: d.tingkatAkses,
    periodeNama: nama.periode.get(d.periodeId) ?? "—",
    bidangNama: d.bidangId ? (nama.bidang.get(d.bidangId) ?? null) : null,
    kegiatanNama: d.kegiatanId ? (nama.kegiatan.get(d.kegiatanId) ?? null) : null,
    nomorSurat: d.nomorSurat,
    keterangan: d.keterangan,
    berkasNama: d.berkasNama,
    adaBerkas: d.berkasPath !== null,
    pengunggahNama: d.diunggahOleh ? (akun.get(d.diunggahOleh) ?? null) : null,
    createdAt: d.createdAt,
    bolehLampirkan: bolehSurat && d.berkasPath === null && (d.jenis === "Surat_Keluar" || d.jenis === "Surat_Masuk"),
  }));
}

/** Konteks pencarian: nama Bidang, Kegiatan, dan Periode ikut menjadi metadata yang dicari. */
async function saringKataKunci(daftar: readonly DokumenRecord[], q: string): Promise<DokumenRecord[]> {
  if (!q.trim()) return [...daftar];
  const nama = await petaNama();
  return daftar.filter((d) =>
    cocokKataKunci(
      { judul: d.judul, nomorSurat: d.nomorSurat, keterangan: d.keterangan, jenis: d.jenis, konteks: [nama.periode.get(d.periodeId), d.bidangId ? nama.bidang.get(d.bidangId) : null, d.kegiatanId ? nama.kegiatan.get(d.kegiatanId) : null] },
      q,
    ),
  );
}

/** Pilihan formulir unggah: Periode, Bidang (Kepala_Bidang hanya bidangnya), Kegiatan, jenis, dan tingkat akses. */
export async function opsiDokumen(user: Actor) {
  const org = organisasiRepo();
  const [periode, aktif, kegiatan] = await Promise.all([org.listPeriode(), org.periodeAktif(), kegiatanRepo().listKegiatan()]);
  const bidangAktif = aktif ? await org.listBidang(aktif.id) : [];
  return {
    periode: periode.map((p) => ({ id: p.id, nama: p.nama, aktif: p.aktif })),
    periodeAktifId: aktif?.id ?? null,
    bidang: bidangAktif.filter((b) => can(user, "dokumen.kelola", { bidangId: b.id })).map((b) => ({ id: b.id, nama: b.nama })),
    bidangSemua: bidangAktif.map((b) => ({ id: b.id, nama: b.nama })),
    kegiatan: kegiatan.filter((k) => k.status !== "Dibatalkan").map((k) => ({ id: k.id, nama: k.nama, bidangId: k.bidangId })),
    /** Surat Keluar hanya lewat formulir bernomor otomatis. */
    jenis: JENIS_DOKUMEN.filter((j) => j !== "Surat_Keluar").map((j) => ({ value: j, label: LABEL_JENIS_DOKUMEN[j] })),
    tingkat: TINGKAT_AKSES.map((t) => ({ value: t, label: LABEL_TINGKAT_AKSES[t] })),
  };
}

/**
 * Daftar dokumen yang boleh dibaca pengguna (Req 26.1, 26.3): filter Periode/Bidang/Kegiatan/jenis dan
 * pencarian kata kunci pada judul serta metadata. Dokumen di luar tingkat akses tidak pernah dikembalikan.
 */
export async function daftarDokumen(user: Actor, query: unknown) {
  await authorize(user, "dokumen.baca");
  const f = filterDokumenSchema.parse(query ?? {});
  const tingkat = tingkatTerlihat(user.roles);
  const [terbaca, opsi] = await Promise.all([dokumenRepo().list({ tingkat, jenis: f.jenis, periodeId: f.periodeId, bidangId: f.bidangId, kegiatanId: f.kegiatanId }), opsiDokumen(user)]);
  const hasil = await saringKataKunci(terbaca, f.q);
  const total = hasil.length;
  const halaman = Math.min(f.page, Math.max(1, Math.ceil(total / UKURAN_HALAMAN_DOKUMEN)));
  const potong = hasil.slice((halaman - 1) * UKURAN_HALAMAN_DOKUMEN, halaman * UKURAN_HALAMAN_DOKUMEN);
  // Pengelompokan per jenis dihitung dari dokumen yang terbaca (tanpa filter jenis) agar angkanya tak membocorkan dokumen tertutup.
  const semuaJenis = f.jenis ? await dokumenRepo().list({ tingkat, periodeId: f.periodeId, bidangId: f.bidangId, kegiatanId: f.kegiatanId }) : terbaca;
  const sesuaiKata = await saringKataKunci(semuaJenis, f.q);
  const kelompok = JENIS_DOKUMEN.map((j) => ({ jenis: j, label: LABEL_JENIS_DOKUMEN[j], jumlah: sesuaiKata.filter((d) => d.jenis === j).length })).filter((k) => k.jumlah > 0);
  return {
    rows: await jadikanItem(user, potong),
    total,
    page: halaman,
    pageSize: UKURAN_HALAMAN_DOKUMEN,
    kelompok,
    filter: f,
    adaFilter: Boolean(f.q || f.jenis || f.periodeId || f.bidangId || f.kegiatanId),
    bolehUnggah: can(user, "dokumen.kelola"),
    opsi,
  };
}

function wajibBerkas(file: BerkasMasuk | null, field = "berkas"): BerkasMasuk {
  if (!file || file.size === 0) throw new AksiDitolakError("Pilih berkas yang akan diunggah.", field);
  return file;
}

async function periodeValid(periodeId: string) {
  const p = await organisasiRepo().getPeriode(periodeId);
  if (!p) throw new AksiDitolakError("Periode tidak ditemukan.", "periodeId");
  return p;
}

async function kegiatanValid(kegiatanId: string | null) {
  if (!kegiatanId) return null;
  const k = await kegiatanRepo().getKegiatan(kegiatanId);
  if (!k) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  return k;
}

/** Unggah dokumen arsip (Req 26.2, 26.6): judul, jenis, Periode, dan tingkat akses wajib; berkas ≤ 25 MB. */
export async function unggahDokumen(user: Actor, input: unknown, file: BerkasMasuk | null) {
  const v = parseInput(unggahDokumenSchema, input);
  await authorize(user, "dokumen.kelola", { bidangId: v.bidangId, kegiatanId: v.kegiatanId });
  if (v.jenis === "Surat_Keluar") throw new AksiDitolakError("Surat Keluar dibuat lewat formulir Surat Keluar agar nomornya otomatis.", "jenis");
  await periodeValid(v.periodeId);
  await kegiatanValid(v.kegiatanId);
  const berkas = wajibBerkas(file);
  const simpan = await simpanBerkas("dokumen", berkas, ["arsip", v.periodeId]);
  return withTransaction(async (u) => {
    const rec = await dokumenRepo(u.db).insert({
      judul: v.judul,
      jenis: v.jenis,
      periodeId: v.periodeId,
      bidangId: v.bidangId,
      kegiatanId: v.kegiatanId,
      tingkatAkses: v.tingkatAkses,
      berkasPath: simpan.path,
      berkasBucket: BUCKET_DOKUMEN,
      berkasNama: simpan.nama,
      keterangan: v.keterangan,
      nomorSurat: null,
      nomorUrut: null,
      tahunSurat: null,
      tugasId: null,
      diunggahOleh: user.id,
      sumber: null,
    });
    await u.audit({ pelakuId: user.id, aksi: "dokumen_diunggah", entitas: "dokumen", entitasId: rec.id, sesudah: { judul: rec.judul, jenis: rec.jenis, tingkatAkses: rec.tingkatAkses, periodeId: rec.periodeId, bidangId: rec.bidangId, kegiatanId: rec.kegiatanId, berkasNama: rec.berkasNama } });
    return rec;
  });
}

/** Akun yang memegang Peran tertentu hari ini (penerima notifikasi verifikasi). */
async function userIdsPeran(role: "Sekretaris"): Promise<string[]> {
  const tanggal = hariIni();
  return [...new Set((await organisasiRepo().listPeran()).filter((p) => p.role === role && peranBerlaku(p, tanggal)).map((p) => p.userId))];
}

/**
 * Unggah LPJ untuk Tugas "Unggah LPJ Kegiatan/Delegasi" (Req 26.5): dokumen diarsipkan dan Tugas berpindah ke
 * "selesai menunggu verifikasi". Hanya penerima Tugas. Sekretaris memverifikasi lewat halaman Tugas.
 */
export async function unggahLpj(user: Actor, input: unknown, file: BerkasMasuk | null, now = new Date()) {
  const v = parseInput(unggahLpjSchema, input);
  const tugas = await tugasRepo().get(v.tugasId);
  if (!tugas) throw new TidakDitemukanError("Tugas tidak ditemukan.");
  await authorize(user, "tugas.diri", { anggotaId: tugas.penerimaId });
  const jenis = jenisLpjDariJudulTugas(tugas.judul);
  if (!jenis) throw new AksiDitolakError("Tugas ini bukan tugas unggah LPJ.");
  if (tugas.status !== "Baru" && tugas.status !== "Terlambat") throw new AksiDitolakError("LPJ untuk tugas ini sudah diunggah.");
  const periode = await organisasiRepo().periodeAktif();
  if (!periode) throw new TidakDitemukanError("Periode aktif belum ditetapkan, LPJ tidak dapat diarsipkan.");
  const kegiatan = await kegiatanValid(tugas.kegiatanId);
  const berkas = wajibBerkas(file);
  const simpan = await simpanBerkas("dokumen", berkas, ["lpj", tugas.id]);
  const sekretaris = await userIdsPeran("Sekretaris");
  return withTransaction(async (u) => {
    const judul = tugas.judul.replace(/^Unggah\s+/i, "");
    const rec = await dokumenRepo(u.db).insert({
      judul,
      jenis,
      periodeId: periode.id,
      bidangId: tugas.bidangId ?? kegiatan?.bidangId ?? null,
      kegiatanId: tugas.kegiatanId,
      tingkatAkses: "Pengurus",
      berkasPath: simpan.path,
      berkasBucket: BUCKET_DOKUMEN,
      berkasNama: simpan.nama,
      keterangan: v.keterangan,
      nomorSurat: null,
      nomorUrut: null,
      tahunSurat: null,
      tugasId: tugas.id,
      diunggahOleh: user.id,
      sumber: `tugas:${tugas.id}`,
    });
    await tugasRepo(u.db).update(tugas.id, { status: "Selesai_menunggu_verifikasi", waktuSelesai: now });
    await u.audit({ pelakuId: user.id, aksi: "lpj_diunggah", entitas: "dokumen", entitasId: rec.id, sesudah: { judul: rec.judul, jenis: rec.jenis, tugasId: tugas.id } });
    await u.audit({ pelakuId: user.id, aksi: "tugas_ditandai_selesai", entitas: "tugas", entitasId: tugas.id, sebelum: { status: tugas.status }, sesudah: { status: "Selesai_menunggu_verifikasi", waktuSelesai: now, dokumenId: rec.id } });
    await kirimNotifikasi(
      { userIds: [...sekretaris, ...(tugas.pemberiId ? [tugas.pemberiId] : [])], kategori: "dokumen", judul: `LPJ menunggu verifikasi: ${judul}`, isi: `${user.nama} mengunggah LPJ untuk tugas ini.`, tautan: "/pengurus/program/tugas" },
      { db: u.db, now },
    );
    return { dokumen: rec, tugasId: tugas.id };
  });
}

/* ---------------- Surat ---------------- */

/** Daftar Surat Masuk dan Surat Keluar beserta pratinjau nomor berikutnya (Req 26.4). */
export async function daftarSurat(user: Actor, query: unknown, now = new Date()) {
  await authorize(user, "sekretariat.baca");
  const f = filterDokumenSchema.parse(query ?? {});
  const tingkat = tingkatTerlihat(user.roles);
  const [terbaca, pengaturan, urut, opsi] = await Promise.all([
    dokumenRepo().list({ tingkat, jenisIn: ["Surat_Masuk", "Surat_Keluar"], jenis: f.jenis === "Surat_Masuk" || f.jenis === "Surat_Keluar" ? f.jenis : undefined }),
    organisasiRepo().pengaturan(),
    dokumenRepo().urutTerakhir(tahunWIB(now)),
    opsiDokumen(user),
  ]);
  const hasil = await saringKataKunci(terbaca, f.q);
  const halaman = Math.min(f.page, Math.max(1, Math.ceil(hasil.length / UKURAN_HALAMAN_DOKUMEN)));
  let berikut: string | null = null;
  try {
    berikut = nomorSuratBerikut(pengaturan.formatNomorSurat, urut, now).nomor;
  } catch (error) {
    if (!(error instanceof FormatNomorTidakValidError)) throw error;
  }
  return {
    rows: await jadikanItem(user, hasil.slice((halaman - 1) * UKURAN_HALAMAN_DOKUMEN, halaman * UKURAN_HALAMAN_DOKUMEN)),
    total: hasil.length,
    page: halaman,
    pageSize: UKURAN_HALAMAN_DOKUMEN,
    adaFilter: Boolean(f.q || f.jenis),
    filter: f,
    nomorBerikut: berikut,
    formatNomor: pengaturan.formatNomorSurat,
    bolehBuat: can(user, "surat.kelola"),
    opsi,
  };
}

/**
 * Buat Surat Keluar dengan nomor urut otomatis sesuai format Admin_Sistem (Req 26.4). Urut terakhir dibaca
 * (kunci baris pada mode db) dan nomor disimpan dalam satu transaksi; indeks unik (tahun, urut) menjamin nomor unik.
 */
export async function buatSuratKeluar(user: Actor, input: unknown, file: BerkasMasuk | null, now = new Date()) {
  const v = parseInput(suratKeluarSchema, input);
  await authorize(user, "surat.kelola", { bidangId: v.bidangId, kegiatanId: v.kegiatanId });
  const periode = await organisasiRepo().periodeAktif();
  if (!periode) throw new TidakDitemukanError("Periode aktif belum ditetapkan.");
  await kegiatanValid(v.kegiatanId);
  const adaBerkas = Boolean(file && file.size > 0);
  const simpan = adaBerkas ? await simpanBerkas("dokumen", file!, ["surat-keluar", periode.id]) : null;
  const format = (await organisasiRepo().pengaturan()).formatNomorSurat;
  try {
    return await withTransaction(async (u) => {
      const repo = dokumenRepo(u.db);
      const tahun = tahunWIB(now);
      const { nomor, urut } = nomorSuratBerikut(format, await repo.urutTerakhir(tahun), now);
      const rec = await repo.insert({
        judul: v.perihal,
        jenis: "Surat_Keluar",
        periodeId: periode.id,
        bidangId: v.bidangId,
        kegiatanId: v.kegiatanId,
        tingkatAkses: v.tingkatAkses,
        berkasPath: simpan?.path ?? null,
        berkasBucket: BUCKET_DOKUMEN,
        berkasNama: simpan?.nama ?? null,
        keterangan: [`Kepada: ${v.tujuan}`, v.catatan].filter(Boolean).join(". "),
        nomorSurat: nomor,
        nomorUrut: urut,
        tahunSurat: tahun,
        tugasId: null,
        diunggahOleh: user.id,
        sumber: null,
      });
      await u.audit({ pelakuId: user.id, aksi: "surat_keluar_dibuat", entitas: "dokumen", entitasId: rec.id, sesudah: { nomorSurat: nomor, judul: rec.judul, tujuan: v.tujuan, tingkatAkses: rec.tingkatAkses } });
      return rec;
    });
  } catch (error) {
    if (error instanceof FormatNomorTidakValidError) throw new AksiDitolakError(`Format nomor surat belum valid: ${error.message} Hubungi Admin Sistem.`);
    throw error;
  }
}

/** Catat Surat Masuk beserta berkas pindaiannya (tanpa penomoran otomatis). */
export async function catatSuratMasuk(user: Actor, input: unknown, file: BerkasMasuk | null) {
  const v = parseInput(suratMasukSchema, input);
  await authorize(user, "surat.kelola");
  const periode = await organisasiRepo().periodeAktif();
  if (!periode) throw new TidakDitemukanError("Periode aktif belum ditetapkan.");
  const simpan = await simpanBerkas("dokumen", wajibBerkas(file), ["surat-masuk", periode.id]);
  return withTransaction(async (u) => {
    const rec = await dokumenRepo(u.db).insert({
      judul: `Surat Masuk: ${v.perihal}`,
      jenis: "Surat_Masuk",
      periodeId: periode.id,
      bidangId: null,
      kegiatanId: null,
      tingkatAkses: v.tingkatAkses,
      berkasPath: simpan.path,
      berkasBucket: BUCKET_DOKUMEN,
      berkasNama: simpan.nama,
      keterangan: [`Dari: ${v.pengirim}`, v.nomorAsal ? `Nomor asal ${v.nomorAsal}` : null].filter(Boolean).join(". "),
      nomorSurat: null,
      nomorUrut: null,
      tahunSurat: null,
      tugasId: null,
      diunggahOleh: user.id,
      sumber: null,
    });
    await u.audit({ pelakuId: user.id, aksi: "surat_masuk_dicatat", entitas: "dokumen", entitasId: rec.id, sesudah: { judul: rec.judul, pengirim: v.pengirim } });
    return rec;
  });
}

/** Lampirkan berkas pada surat yang sudah bernomor tetapi belum punya berkas. */
export async function lampirkanBerkasSurat(user: Actor, input: unknown, file: BerkasMasuk | null) {
  const v = parseInput(idDokumenSchema, input);
  await authorize(user, "surat.kelola");
  const d = await dokumenRepo().get(v.id);
  if (!d || (d.jenis !== "Surat_Keluar" && d.jenis !== "Surat_Masuk")) throw new TidakDitemukanError("Surat tidak ditemukan.");
  if (d.berkasPath) throw new AksiDitolakError("Surat ini sudah memiliki berkas.");
  const simpan = await simpanBerkas("dokumen", wajibBerkas(file), ["surat-keluar", d.periodeId]);
  await withTransaction(async (u) => {
    await dokumenRepo(u.db).setBerkas(d.id, { berkasPath: simpan.path, berkasBucket: BUCKET_DOKUMEN, berkasNama: simpan.nama });
    await u.audit({ pelakuId: user.id, aksi: "berkas_surat_dilampirkan", entitas: "dokumen", entitasId: d.id, sebelum: { berkasNama: null }, sesudah: { berkasNama: simpan.nama } });
  });
  return d;
}

/**
 * Rujukan unduhan berkas dokumen. Hak baca mengikuti tingkat akses; bila ditolak dicatat sebagai
 * `akses_ditolak` dan dilempar `ForbiddenError` (403), tidak membocorkan isi dokumen.
 */
export async function bukaBerkasDokumen(user: Actor, id: string): Promise<BerkasHasil & { judul: string }> {
  await authorize(user, "dokumen.baca");
  const d = await dokumenRepo().get(id);
  if (!d) throw new TidakDitemukanError("Dokumen tidak ditemukan.");
  if (!bolehBacaDokumen(user.roles, d.tingkatAkses)) {
    await writeAccessDenied({ pelakuId: user.id, permission: "dokumen.baca", scope: { dokumenId: d.id, tingkatAkses: d.tingkatAkses } });
    throw new ForbiddenError("dokumen.baca");
  }
  if (!d.berkasPath) throw new TidakDitemukanError("Dokumen ini belum memiliki berkas.");
  return { ...(await ambilBerkas(d.berkasBucket, d.berkasPath)), judul: d.berkasNama ?? d.judul };
}

export { JENIS_DOKUMEN };
