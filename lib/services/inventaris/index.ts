/**
 * Service Modul_Inventaris (tugas 19.3, Req 27): data barang, pengajuan pinjam (menolak bila melebihi jumlah
 * tersedia), keputusan Sekretaris, pengembalian, dan foto barang.
 *
 * Stok dihitung oleh `lib/domain/inventaris.ts`: pengajuan yang menunggu juga memegang barang sehingga dua
 * pengajuan tidak dapat melebihi stok (Req 27.3, 27.5). Pada mode db baris barang dikunci selama transaksi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import { EntitasTidakValidError, StokTidakCukupError, ValidasiDomainError } from "@/lib/domain/errors";
import { ajukanPinjam, type Barang, jumlahDipinjam, jumlahTersedia, kembalikan, type Peminjaman as PeminjamanDomain } from "@/lib/domain/inventaris";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import { kirimNotifikasi } from "@/lib/notif";
import { ajukanPinjamSchema, barangBaruSchema, kembalikanSchema, putusanPinjamSchema, ubahBarangSchema } from "@/lib/validation/sekretariat";
import { ambilBerkas, type BerkasHasil, BUCKET_DOKUMEN, simpanBerkas } from "../dokumen/berkas";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { petaAnggota, userIdsDariAnggota } from "../rapat/konteks";
import { withTransaction } from "../tx";
import { inventarisRepo } from "./repo";
import type { BarangRecord, PeminjamanRecord } from "./types";

export * from "./types";

type Actor = SessionUser;

/** Awal hari WIB untuk tanggal pinjam; akhir hari WIB untuk tanggal kembali (barang masih dipegang sepanjang hari itu). */
const awalHari = (tgl: string) => new Date(`${tgl}T00:00:00+07:00`);
const akhirHari = (tgl: string) => new Date(`${tgl}T23:59:59.999+07:00`);

export function keDomain(p: PeminjamanRecord): PeminjamanDomain {
  return {
    id: p.id,
    barangId: p.barangId,
    peminjamId: p.peminjamId,
    jumlah: p.jumlah,
    tglPinjam: awalHari(p.tglPinjam),
    tglKembali: akhirHari(p.tglKembali),
    status: p.status,
    tglDikembalikan: p.tglDikembalikan ? awalHari(p.tglDikembalikan) : null,
  };
}

const keBarang = (b: BarangRecord): Barang => ({ id: b.id, jumlahTotal: b.jumlahTotal });

/** Penerima notifikasi pengelola inventaris: seluruh Sekretaris aktif. */
async function userIdsPengelola(): Promise<string[]> {
  const tanggal = hariIni();
  return [...new Set((await organisasiRepo().listPeran()).filter((p) => p.role === "Sekretaris" && peranBerlaku(p, tanggal)).map((p) => p.userId))];
}

/** Boleh melihat katalog: pengurus sekretariat atau Anggota berprofil. Selain itu ditolak dan dicatat. */
async function otorisasiLihat(user: Actor) {
  if (can(user, "sekretariat.baca")) return;
  await authorize(user, "inventaris.pinjam", { anggotaId: user.anggotaId });
}

export interface BarangItem extends BarangRecord {
  /** Jumlah sedang dipinjam hari ini (termasuk yang terlambat dan pengajuan yang menunggu). */
  dipinjam: number;
  tersedia: number;
  adaFoto: boolean;
  bisaDipinjam: boolean;
}

function itemBarang(b: BarangRecord, domain: readonly PeminjamanDomain[], now: Date): BarangItem {
  const barang = keBarang(b);
  const dipinjam = jumlahDipinjam(barang, domain, now);
  return { ...b, dipinjam, tersedia: jumlahTersedia(barang, domain, now), adaFoto: b.fotoPath !== null, bisaDipinjam: b.kondisi !== "Rusak_Berat" && b.jumlahTotal > 0 };
}

export interface PeminjamanItem extends PeminjamanRecord {
  barangKode: string;
  barangNama: string;
  peminjamNama: string;
  /** Hari lewat tanggal kembali (> 0 = terlambat). */
  hariTerlambat: number;
  bolehPutuskan: boolean;
  bolehKembalikan: boolean;
}

const HARI = 86_400_000;

function hariLewat(p: Pick<PeminjamanRecord, "tglKembali" | "status">, now: Date): number {
  if (p.status !== "Dipinjam" && p.status !== "Terlambat") return 0;
  return Math.max(0, Math.round((awalHari(kunciTanggalWIB(now)).getTime() - awalHari(p.tglKembali).getTime()) / HARI));
}

async function perkayaPeminjaman(user: Actor, daftar: readonly PeminjamanRecord[], now: Date): Promise<PeminjamanItem[]> {
  const [barang, anggota] = await Promise.all([inventarisRepo().listBarang(), petaAnggota()]);
  const petaBarang = new Map(barang.map((b) => [b.id, b]));
  const kelola = can(user, "inventaris.kelola");
  return daftar.map((p) => ({
    ...p,
    barangKode: petaBarang.get(p.barangId)?.kode ?? "—",
    barangNama: petaBarang.get(p.barangId)?.nama ?? "Barang",
    peminjamNama: anggota.get(p.peminjamId)?.nama ?? "Anggota",
    hariTerlambat: hariLewat(p, now),
    bolehPutuskan: kelola && p.status === "Diajukan",
    bolehKembalikan: kelola && (p.status === "Dipinjam" || p.status === "Terlambat"),
  }));
}

/** Katalog barang beserta jumlah tersedia hari ini dan riwayat peminjaman milik pengguna. */
export async function katalogInventaris(user: Actor, query: { q?: string } = {}, now = new Date()) {
  await otorisasiLihat(user);
  const [barang, semua, saya] = await Promise.all([
    inventarisRepo().listBarang(),
    inventarisRepo().listPeminjaman(),
    user.anggotaId ? inventarisRepo().listPeminjaman({ peminjamId: user.anggotaId }) : Promise.resolve([]),
  ]);
  const domain = semua.map(keDomain);
  const q = (query.q ?? "").trim().toLowerCase();
  const items = barang.filter((b) => !q || `${b.kode} ${b.nama} ${b.kategori} ${b.lokasi ?? ""}`.toLowerCase().includes(q)).map((b) => itemBarang(b, domain, now));
  return { items, saya: await perkayaPeminjaman(user, saya, now), bolehPinjam: Boolean(user.anggotaId) && can(user, "inventaris.pinjam", { anggotaId: user.anggotaId }), hariIni: kunciTanggalWIB(now) };
}

/** Halaman Inventaris pengurus: seluruh barang dengan jumlah dipinjam/tersedia (Req 27.5). */
export async function daftarInventaris(user: Actor, now = new Date()) {
  await authorize(user, "sekretariat.baca");
  const [barang, semua] = await Promise.all([inventarisRepo().listBarang(), inventarisRepo().listPeminjaman()]);
  const domain = semua.map(keDomain);
  const items = barang.map((b) => itemBarang(b, domain, now));
  return { items, bolehKelola: can(user, "inventaris.kelola"), kategori: [...new Set(barang.map((b) => b.kategori))].sort((a, b) => a.localeCompare(b, "id")) };
}

/** Halaman Peminjaman pengurus: pengajuan menunggu, sedang dipinjam/terlambat, dan riwayat. */
export async function daftarPeminjaman(user: Actor, now = new Date()) {
  await authorize(user, "sekretariat.baca");
  const items = await perkayaPeminjaman(user, await inventarisRepo().listPeminjaman(), now);
  return {
    menunggu: items.filter((p) => p.status === "Diajukan"),
    aktif: items.filter((p) => p.status === "Dipinjam" || p.status === "Terlambat").sort((a, b) => b.hariTerlambat - a.hariTerlambat || a.tglKembali.localeCompare(b.tglKembali)),
    riwayat: items.filter((p) => p.status === "Dikembalikan" || p.status === "Ditolak"),
    bolehKelola: can(user, "inventaris.kelola"),
  };
}

/* ---------------- Barang ---------------- */

async function simpanFoto(foto: BerkasMasuk | null): Promise<string | null> {
  if (!foto || foto.size === 0) return null;
  return (await simpanBerkas("inventaris", foto, ["inventaris"], "foto")).path;
}

/** Tambah barang (Req 27.1). Kode harus unik tanpa membedakan huruf besar/kecil. */
export async function tambahBarang(user: Actor, input: unknown, foto: BerkasMasuk | null) {
  await authorize(user, "inventaris.kelola");
  const v = parseInput(barangBaruSchema, input);
  if (await inventarisRepo().findBarangByKode(v.kode)) throw new AksiDitolakError(`Kode ${v.kode} sudah dipakai barang lain.`, "kode");
  const fotoPath = await simpanFoto(foto);
  return withTransaction(async (u) => {
    const rec = await inventarisRepo(u.db).insertBarang({ ...v, fotoPath });
    await u.audit({ pelakuId: user.id, aksi: "barang_ditambah", entitas: "barang_inventaris", entitasId: rec.id, sesudah: { ...v, fotoPath } });
    return rec;
  });
}

/** Ubah data barang. Jumlah total tidak boleh lebih kecil dari jumlah yang sedang dipinjam (Req 27.5). */
export async function ubahBarang(user: Actor, input: unknown, foto: BerkasMasuk | null, now = new Date()) {
  await authorize(user, "inventaris.kelola");
  const v = parseInput(ubahBarangSchema, input);
  const sebelum = await inventarisRepo().getBarang(v.id);
  if (!sebelum) throw new TidakDitemukanError("Barang tidak ditemukan.");
  const kembar = await inventarisRepo().findBarangByKode(v.kode);
  if (kembar && kembar.id !== v.id) throw new AksiDitolakError(`Kode ${v.kode} sudah dipakai barang lain.`, "kode");
  const aktif = (await inventarisRepo().listPeminjaman({ barangId: v.id })).map(keDomain);
  const dipinjam = jumlahDipinjam({ id: v.id, jumlahTotal: v.jumlahTotal }, aktif, now);
  if (v.jumlahTotal < dipinjam) throw new AksiDitolakError(`Jumlah tidak boleh di bawah ${dipinjam}, yaitu jumlah yang sedang dipinjam atau diajukan.`, "jumlahTotal");
  const fotoBaru = await simpanFoto(foto);
  return withTransaction(async (u) => {
    const { id, ...isi } = v;
    const patch = { ...isi, ...(fotoBaru ? { fotoPath: fotoBaru } : {}) };
    await inventarisRepo(u.db).updateBarang(id, patch);
    await u.audit({ pelakuId: user.id, aksi: "barang_diubah", entitas: "barang_inventaris", entitasId: id, sebelum: pick(sebelum, Object.keys(patch)), sesudah: patch });
  });
}

function pick(o: object, kunci: readonly string[]): Record<string, unknown> {
  const s = o as Record<string, unknown>;
  return Object.fromEntries(kunci.map((k) => [k, s[k]]));
}

/** Rujukan foto barang; tersedia bagi siapa pun yang boleh melihat katalog. */
export async function bukaFotoBarang(user: Actor, id: string): Promise<BerkasHasil & { judul: string }> {
  await otorisasiLihat(user);
  const b = await inventarisRepo().getBarang(id);
  if (!b?.fotoPath) throw new TidakDitemukanError("Foto barang tidak ditemukan.");
  return { ...(await ambilBerkas(BUCKET_DOKUMEN, b.fotoPath)), judul: b.nama };
}

/* ---------------- Peminjaman ---------------- */

/** Anggota mengajukan pinjam (Req 27.2). Melebihi jumlah tersedia pada rentang tanggal ditolak beserta jumlah tersedia (Req 27.3). */
export async function ajukanPeminjaman(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(ajukanPinjamSchema, input);
  await authorize(user, "inventaris.pinjam", { anggotaId: user.anggotaId });
  const peminjamId = user.anggotaId!;
  if (v.tglPinjam < kunciTanggalWIB(now)) throw new AksiDitolakError("Tanggal pinjam tidak boleh sebelum hari ini.", "tglPinjam");
  if (v.tglKembali < v.tglPinjam) throw new AksiDitolakError("Tanggal kembali tidak boleh sebelum tanggal pinjam.", "tglKembali");
  const pengelola = await userIdsPengelola();
  return withTransaction(async (u) => {
    const repo = inventarisRepo(u.db);
    const barang = await repo.getBarang(v.barangId, { kunci: true });
    if (!barang) throw new AksiDitolakError("Barang tidak ditemukan.", "barangId");
    if (barang.kondisi === "Rusak_Berat") throw new AksiDitolakError(`${barang.nama} rusak berat dan tidak dapat dipinjam.`, "barangId");
    const sekarang = (await repo.listPeminjaman({ barangId: barang.id })).map(keDomain);
    try {
      ajukanPinjam(keBarang(barang), sekarang, { id: "baru", peminjamId, jumlah: v.jumlah, tglPinjam: awalHari(v.tglPinjam), tglKembali: akhirHari(v.tglKembali) });
    } catch (error) {
      if (error instanceof StokTidakCukupError) {
        throw new AksiDitolakError(`Stok tidak cukup: ${barang.nama} yang tersedia pada ${v.tglPinjam} sampai ${v.tglKembali} hanya ${error.tersedia} dari ${error.diminta} yang diminta.`, "jumlah");
      }
      if (error instanceof ValidasiDomainError) throw new AksiDitolakError(error.message, error.field);
      throw error;
    }
    const rec = await repo.insertPeminjaman({ barangId: barang.id, peminjamId, jumlah: v.jumlah, tglPinjam: v.tglPinjam, tglKembali: v.tglKembali, keperluan: v.keperluan, status: "Diajukan" });
    await u.audit({ pelakuId: user.id, aksi: "peminjaman_diajukan", entitas: "peminjaman", entitasId: rec.id, sesudah: { barang: barang.kode, jumlah: v.jumlah, tglPinjam: v.tglPinjam, tglKembali: v.tglKembali, keperluan: v.keperluan } });
    await kirimNotifikasi({ userIds: pengelola, kategori: "inventaris", judul: `Pengajuan pinjam: ${barang.nama} ×${v.jumlah}`, isi: `${user.nama}, ${v.tglPinjam} sampai ${v.tglKembali}. ${v.keperluan}`, tautan: "/pengurus/sekretariat/peminjaman" }, { db: u.db, now });
    return { peminjaman: rec, barang };
  });
}

async function muatPeminjaman(id: string): Promise<{ p: PeminjamanRecord; barang: BarangRecord }> {
  const p = await inventarisRepo().getPeminjaman(id);
  if (!p) throw new TidakDitemukanError("Peminjaman tidak ditemukan.");
  const barang = await inventarisRepo().getBarang(p.barangId);
  if (!barang) throw new TidakDitemukanError("Barang tidak ditemukan.");
  return { p, barang };
}

/** Sekretaris menyetujui atau menolak pengajuan. Pengajuan yang ditolak melepas stok yang dipesannya. */
export async function putuskanPeminjaman(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "inventaris.kelola");
  const v = parseInput(putusanPinjamSchema, input);
  const { p, barang } = await muatPeminjaman(v.id);
  if (p.status !== "Diajukan") throw new AksiDitolakError("Hanya pengajuan yang menunggu yang dapat diputuskan.");
  const status = v.keputusan === "setujui" ? ("Dipinjam" as const) : ("Ditolak" as const);
  const penerima = await userIdsDariAnggota([p.peminjamId]);
  await withTransaction(async (u) => {
    await inventarisRepo(u.db).updatePeminjaman(p.id, { status });
    await u.audit({ pelakuId: user.id, aksi: status === "Dipinjam" ? "peminjaman_disetujui" : "peminjaman_ditolak", entitas: "peminjaman", entitasId: p.id, sebelum: { status: p.status }, sesudah: { status } });
    await kirimNotifikasi(
      { userIds: penerima, kategori: "inventaris", judul: status === "Dipinjam" ? `Peminjaman disetujui: ${barang.nama}` : `Peminjaman ditolak: ${barang.nama}`, isi: status === "Dipinjam" ? `Ambil di ${barang.lokasi ?? "sekretariat"} pada ${p.tglPinjam}; kembalikan paling lambat ${p.tglKembali}.` : null, tautan: "/anggota/inventaris" },
      { db: u.db, now },
    );
  });
  return { status, barang };
}

/** Catat pengembalian barang (Req 27.5): stok kembali tersedia. */
export async function kembalikanBarang(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "inventaris.kelola");
  const v = parseInput(kembalikanSchema, input);
  const { p, barang } = await muatPeminjaman(v.id);
  const tanggal = kunciTanggalWIB(now);
  if (p.status !== "Dipinjam" && p.status !== "Terlambat") throw new AksiDitolakError("Hanya barang yang sedang dipinjam yang dapat dikembalikan.");
  try {
    kembalikan([keDomain(p)], p.id, awalHari(tanggal));
  } catch (error) {
    if (error instanceof EntitasTidakValidError) throw new AksiDitolakError("Hanya barang yang sedang dipinjam yang dapat dikembalikan.");
    throw error;
  }
  const penerima = await userIdsDariAnggota([p.peminjamId]);
  await withTransaction(async (u) => {
    await inventarisRepo(u.db).updatePeminjaman(p.id, { status: "Dikembalikan", tglDikembalikan: tanggal });
    await u.audit({ pelakuId: user.id, aksi: "peminjaman_dikembalikan", entitas: "peminjaman", entitasId: p.id, sebelum: { status: p.status, tglDikembalikan: null }, sesudah: { status: "Dikembalikan", tglDikembalikan: tanggal } });
    await kirimNotifikasi({ userIds: penerima, kategori: "inventaris", judul: `Pengembalian dicatat: ${barang.nama}`, isi: "Barang sudah kembali ke inventaris.", tautan: "/anggota/inventaris" }, { db: u.db, now });
  });
  return { barang, terlambat: hariLewat(p, now) };
}
