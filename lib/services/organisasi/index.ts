/**
 * Service Admin Sistem (tugas 9.1): pengguna & Peran, Periode, Bidang, pengaturan sistem.
 * Setiap aksi tulis: `authorize("akun.kelola")` → validasi Zod → repositori dalam transaksi →
 * Log_Audit (atomik) → notifikasi ke akun yang terdampak.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import { ROLE_LABELS, type Role } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import { validasiBobot } from "@/lib/domain/keaktifan";
import { FormatNomorTidakValidError } from "@/lib/domain/errors";
import { validasiFormatSurat } from "@/lib/domain/penomoran";
import { kirimNotifikasi } from "@/lib/notif";
import {
  cabutPeranSchema,
  mediaSosialSchema,
  nomorSuratSchema,
  pengaturanKeaktifanSchema,
  periodeSchema,
  statusAkunSchema,
  ubahBidangSchema,
} from "@/lib/validation/admin";
import { akunSchema, beriPeranLengkapSchema, bidangBaruSchema, tambahPenggunaSchema } from "@/lib/validation/akun";
import { catatAnggotaDanBuatAkun, type HasilAkunAnggota, buatAkunAnggota } from "../anggota/akun";
import { anggotaRepo } from "../anggota/repo";
import { recomputeKeaktifan } from "../keaktifan";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { withTransaction, type UnitOfWork } from "../tx";
import { namaAnggota, organisasiRepo } from "./repo";
import { type AkunRecord, type BidangRecord, hariIni, PERAN_LINTAS_PERIODE, type PeranRecord, peranBerlaku } from "./types";
import { kirimTautanAturUlang, kirimUlangUndangan, undangAkunBaru } from "./undangan";

export * from "./types";

type Actor = SessionUser;

/** Kode sistem yang dipakai aturan hak akses (`lib/authz/can.ts`); tidak boleh berubah. */
export const KODE_BIDANG_SISTEM = ["huminfo"] as const;

/** Jumlah akun aktif yang memegang Peran Admin Sistem pada `tanggal`. */
export function hitungAdminAktif(peran: readonly PeranRecord[], akun: readonly Pick<AkunRecord, "id" | "status">[], tanggal: string): string[] {
  const aktif = new Set(akun.filter((a) => a.status === "aktif").map((a) => a.id));
  return [...new Set(peran.filter((p) => p.role === "Admin_Sistem" && peranBerlaku(p, tanggal) && aktif.has(p.userId)).map((p) => p.userId))];
}

/* ---------------- Pembacaan (halaman Admin) ---------------- */

export interface PenggunaView extends AkunRecord {
  peran: (PeranRecord & { bidangNama: string | null })[];
  /** Data Anggota yang tertaut (null = akun tanpa buku induk). */
  anggotaId: string | null;
}

export interface BidangOpsi {
  value: string;
  label: string;
  /** Nama kepala bidang saat ini (untuk peringatan "akan diganti"). */
  kepalaNama: string | null;
}

export async function daftarPengguna(user: Actor): Promise<{ pengguna: PenggunaView[]; bidangAktif: BidangOpsi[]; jumlahAdmin: number }> {
  await authorize(user, "akun.kelola");
  const repo = organisasiRepo();
  const [akun, peran, aktif, semuaAnggota] = await Promise.all([repo.listAkun(), repo.listPeran(), repo.periodeAktif(), anggotaRepo().listAll({})]);
  const bidangAktif = aktif ? await repo.listBidang(aktif.id) : [];
  const semuaBidang = new Map<string, BidangRecord>();
  for (const p of peran) {
    if (p.bidangId && !semuaBidang.has(p.bidangId)) {
      const b = await repo.getBidang(p.bidangId);
      if (b) semuaBidang.set(b.id, b);
    }
  }
  const anggotaPerUser = new Map(semuaAnggota.filter((a) => a.userId).map((a) => [a.userId!, a.id]));
  const namaKepala = await namaAnggota(bidangAktif.flatMap((b) => (b.kepalaAnggotaId ? [b.kepalaAnggotaId] : [])));
  const today = hariIni();
  const pengguna = akun
    .map((a) => ({
      ...a,
      anggotaId: anggotaPerUser.get(a.id) ?? null,
      peran: peran
        .filter((p) => p.userId === a.id && peranBerlaku(p, today))
        .map((p) => ({ ...p, bidangNama: p.bidangId ? (semuaBidang.get(p.bidangId)?.nama ?? null) : null })),
    }))
    .sort((x, y) => x.nama.localeCompare(y.nama, "id"));
  return {
    pengguna,
    bidangAktif: bidangAktif.map((b) => ({ value: b.id, label: b.nama, kepalaNama: b.kepalaAnggotaId ? (namaKepala.get(b.kepalaAnggotaId) ?? null) : null })),
    jumlahAdmin: hitungAdminAktif(peran, akun, today).length,
  };
}

/** Anggota buku induk yang belum punya akun, untuk pencarian di "Tambah pengguna". */
export async function kandidatAkunAnggota(user: Actor) {
  await authorize(user, "akun.kelola");
  const rows = await anggotaRepo().listAll({ status: ["aktif", "nonaktif"] });
  return rows.filter((a) => !a.userId).map((a) => ({ id: a.id, nama: a.nama, nim: a.nim, email: a.email }));
}

/** Pemegang setiap Peran saat ini (halaman "Tentang Peran"). */
export async function pemegangPeran(user: Actor): Promise<Record<Role, string[]>> {
  await authorize(user, "akun.kelola");
  const repo = organisasiRepo();
  const [akun, peran] = await Promise.all([repo.listAkun(), repo.listPeran()]);
  const nama = new Map(akun.filter((a) => a.status === "aktif").map((a) => [a.id, a.nama]));
  const today = hariIni();
  const out = {} as Record<Role, string[]>;
  for (const r of Object.keys(ROLE_LABELS) as Role[]) {
    out[r] = [...new Set(peran.filter((p) => p.role === r && peranBerlaku(p, today) && nama.has(p.userId)).map((p) => nama.get(p.userId)!))].sort((a, b) =>
      a.localeCompare(b, "id"),
    );
  }
  return out;
}

export async function daftarPeriode(user: Actor) {
  await authorize(user, "akun.kelola");
  const repo = organisasiRepo();
  const periode = await repo.listPeriode();
  const jumlahBidang = new Map<string, number>();
  for (const p of periode) jumlahBidang.set(p.id, (await repo.listBidang(p.id)).length);
  return periode.map((p) => ({ ...p, jumlahBidang: jumlahBidang.get(p.id) ?? 0 }));
}

export async function daftarBidang(user: Actor, periodeId?: string) {
  await authorize(user, "akun.kelola");
  const repo = organisasiRepo();
  const periode = await repo.listPeriode();
  const dipilih = periode.find((p) => p.id === periodeId) ?? periode.find((p) => p.aktif) ?? periode[0] ?? null;
  const bidang = dipilih ? await repo.listBidang(dipilih.id) : [];
  const nama = await namaAnggota(bidang.flatMap((b) => (b.kepalaAnggotaId ? [b.kepalaAnggotaId] : [])));
  const kandidat = await anggotaRepo().listAll({ status: ["aktif"] });
  return {
    periode,
    dipilih,
    bidang: bidang.map((b) => ({
      ...b,
      kepalaNama: b.kepalaAnggotaId ? (nama.get(b.kepalaAnggotaId) ?? null) : null,
      kodeSistem: (KODE_BIDANG_SISTEM as readonly string[]).includes(b.kode),
    })),
    /** Calon kepala bidang: Anggota aktif berjenjang Calon Pandega/Pandega. */
    kandidatKepala: kandidat
      .filter((a) => a.jenjang !== "tamu")
      .map((a) => ({ id: a.id, nama: a.nama, punyaAkun: a.userId !== null })),
  };
}

/** Pengaturan sistem; dibaca juga oleh modul lain (keaktifan, penomoran, portal publik). */
export async function ambilPengaturan() {
  return organisasiRepo().pengaturan();
}

export async function ambilPeriodeAktif() {
  return organisasiRepo().periodeAktif();
}

export async function bidangPeriodeAktif(): Promise<BidangRecord[]> {
  const repo = organisasiRepo();
  const aktif = await repo.periodeAktif();
  return aktif ? repo.listBidang(aktif.id) : [];
}

/* ---------------- Pengguna & Peran ---------------- */

export interface HasilTambahPengguna {
  nama: string;
  email: string;
  /** Akun langsung mendapat Peran Anggota dan tertaut ke buku induk. */
  anggota: boolean;
  jenis: "dibuat" | "ditautkan";
  terkirim: boolean;
  galat: string | null;
  demo: boolean;
}

function dariHasilAnggota(r: HasilAkunAnggota): HasilTambahPengguna {
  return { nama: r.nama, email: r.email, anggota: true, jenis: r.jenis, terkirim: r.terkirim, galat: r.galat, demo: r.jalur === "demo" };
}

/**
 * Tambah pengguna: (1) Anggota buku induk yang belum punya akun, (2) orang baru yang sekaligus dicatat
 * di buku induk, atau (3) orang luar buku induk (Pembina, pengelola). (1) dan (2) otomatis berPeran Anggota.
 */
export async function tambahPengguna(user: Actor, input: unknown): Promise<HasilTambahPengguna> {
  await authorize(user, "akun.kelola");
  const v = parseInput(tambahPenggunaSchema, input);
  if (v.jenis === "anggota") return dariHasilAnggota(await buatAkunAnggota(user, { anggotaId: v.anggotaId, email: v.email }));
  if (v.jenis === "baru") return dariHasilAnggota(await catatAnggotaDanBuatAkun(user, v));
  const akun = await buatAkunLuar(user, v);
  return { nama: akun.nama, email: akun.email, anggota: false, jenis: "dibuat", terkirim: akun.terkirim, galat: akun.galat, demo: akun.demo };
}

async function buatAkunLuar(user: Actor, v: { nama: string; email: string }) {
  const repo = organisasiRepo();
  if (await repo.findAkunByEmail(v.email)) throw new AksiDitolakError("Email ini sudah dipakai akun lain. Cari namanya di daftar pengguna.", "email");
  const undang = await undangAkunBaru(v);
  const akun: AkunRecord = { id: undang.userId, email: v.email, nama: v.nama, status: "aktif" };
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).insertAkun(akun);
    await u.audit({ pelakuId: user.id, aksi: "akun_dibuat", entitas: "akun", entitasId: akun.id, sesudah: { ...akun, undangan: undang.terkirim ? "terkirim" : undang.jalur } });
  });
  return { ...akun, terkirim: undang.terkirim, galat: undang.galat, demo: undang.jalur === "demo" };
}

/** Kompatibel dengan formulir lama: akun tanpa data Anggota. */
export async function buatAkun(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(tambahPenggunaSchema, { ...(input as object), jenis: "luar" });
  if (v.jenis !== "luar") throw new AksiDitolakError("Jenis pengguna tidak dikenal.");
  return buatAkunLuar(user, v);
}

async function akunUntukAksi(user: Actor, input: unknown): Promise<AkunRecord> {
  await authorize(user, "akun.kelola");
  const { userId } = parseInput(akunSchema, input);
  const akun = await organisasiRepo().getAkun(userId);
  if (!akun) throw new TidakDitemukanError("Akun tidak ditemukan.");
  if (akun.status === "nonaktif") throw new AksiDitolakError(`Akun ${akun.nama} sedang nonaktif. Aktifkan dulu sebelum mengirim email.`);
  return akun;
}

/** "Kirim ulang undangan": untuk orang yang belum pernah masuk atau kehilangan email undangannya. */
export async function kirimUlangUndanganAkun(user: Actor, input: unknown) {
  const akun = await akunUntukAksi(user, input);
  const r = await kirimUlangUndangan({ email: akun.email, nama: akun.nama });
  await withTransaction(async (u) => {
    await u.audit({ pelakuId: user.id, aksi: "undangan_dikirim_ulang", entitas: "akun", entitasId: akun.id, sesudah: { jalur: r.jalur, menjadiAturUlang: r.menjadiAturUlang ?? false } });
  });
  return { ...r, nama: akun.nama, email: akun.email };
}

/** "Kirim tautan atur ulang sandi": untuk orang yang lupa kata sandinya. */
export async function kirimAturUlangSandi(user: Actor, input: unknown) {
  const akun = await akunUntukAksi(user, input);
  const r = await kirimTautanAturUlang({ email: akun.email, nama: akun.nama });
  await withTransaction(async (u) => {
    await u.audit({ pelakuId: user.id, aksi: "tautan_atur_ulang_dikirim", entitas: "akun", entitasId: akun.id, sesudah: { jalur: r.jalur } });
  });
  return { ...r, nama: akun.nama, email: akun.email };
}

export async function ubahStatusAkun(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(statusAkunSchema, input);
  if (v.userId === user.id && v.status === "nonaktif") throw new AksiDitolakError("Anda tidak dapat menonaktifkan akun Anda sendiri.");
  const repo = organisasiRepo();
  const sebelum = await repo.getAkun(v.userId);
  if (!sebelum) throw new TidakDitemukanError("Akun tidak ditemukan.");
  if (v.status === "nonaktif") {
    const [akun, peran] = await Promise.all([repo.listAkun(), repo.listPeran()]);
    const sisa = hitungAdminAktif(peran, akun.map((a) => (a.id === v.userId ? { ...a, status: "nonaktif" as const } : a)), hariIni());
    if (sisa.length === 0) throw new AksiDitolakError("Akun ini Admin Sistem terakhir. Beri Peran Admin Sistem kepada orang lain dulu.");
  }
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).setStatusAkun(v.userId, v.status);
    await u.audit({ pelakuId: user.id, aksi: v.status === "aktif" ? "akun_diaktifkan" : "akun_dinonaktifkan", entitas: "akun", entitasId: v.userId, sebelum: { status: sebelum.status }, sesudah: { status: v.status } });
  });
  return { ...sebelum, status: v.status };
}

/**
 * Tetapkan kepala sebuah Bidang Periode aktif dan samakan Peran Kepala Bidang: kepala lama kehilangan
 * Peran Kepala Bidang untuk bidang ini, kepala baru (bila punya akun) mendapatkannya. Dipakai oleh
 * "Beri Peran", halaman Bidang, dan Ganti Kepengurusan sehingga struktur dan hak akses selalu sama.
 */
export async function setelKepalaBidang(
  u: UnitOfWork,
  b: BidangRecord,
  anggotaIdBaru: string | null,
  ctx: { pelakuId: string | null; tanggal: string; periodeAktifId: string | null },
): Promise<{ lamaNama: string | null; baruTanpaAkun: boolean; peranDiberikan: PeranRecord | null }> {
  const o = organisasiRepo(u.db);
  const ar = anggotaRepo(u.db);
  const out = { lamaNama: null as string | null, baruTanpaAkun: false, peranDiberikan: null as PeranRecord | null };
  const lamaId = b.kepalaAnggotaId;
  if (lamaId !== anggotaIdBaru) {
    await o.updateBidang(b.id, { kepalaAnggotaId: anggotaIdBaru });
    await u.audit({ pelakuId: ctx.pelakuId, aksi: "bidang_diubah", entitas: "bidang", entitasId: b.id, sebelum: { kepalaAnggotaId: lamaId }, sesudah: { kepalaAnggotaId: anggotaIdBaru } });
  }
  if (b.periodeId !== ctx.periodeAktifId) return out;
  if (lamaId && lamaId !== anggotaIdBaru) {
    const lama = await ar.get(lamaId);
    out.lamaNama = lama?.nama ?? null;
    if (lama?.userId) {
      for (const p of (await o.listPeran(lama.userId)).filter((p) => p.role === "Kepala_Bidang" && p.bidangId === b.id && peranBerlaku(p, ctx.tanggal))) {
        await o.akhiriPeran(p.id, ctx.tanggal);
        await u.audit({ pelakuId: ctx.pelakuId, aksi: "peran_dicabut", entitas: "peran_assignment", entitasId: p.id, sebelum: p, sesudah: { ...p, selesai: ctx.tanggal } });
        await kirimNotifikasi({ userIds: [lama.userId], kategori: "sistem", judul: `Peran Kepala Bidang ${b.nama} Anda telah berakhir`, isi: null, tautan: null }, { db: u.db });
      }
    }
  }
  if (anggotaIdBaru) {
    const baru = await ar.get(anggotaIdBaru);
    if (!baru?.userId) {
      out.baruTanpaAkun = true;
      return out;
    }
    const sudah = (await o.listPeran(baru.userId)).some((p) => p.role === "Kepala_Bidang" && p.bidangId === b.id && peranBerlaku(p, ctx.tanggal));
    if (!sudah) {
      const rec = await o.insertPeran({ userId: baru.userId, role: "Kepala_Bidang", bidangId: b.id, periodeId: b.periodeId, mulai: ctx.tanggal, selesai: null });
      await u.audit({ pelakuId: ctx.pelakuId, aksi: "peran_diberikan", entitas: "peran_assignment", entitasId: rec.id, sesudah: rec });
      await kirimNotifikasi(
        { userIds: [baru.userId], kategori: "sistem", judul: `Anda menjadi Kepala Bidang ${b.nama}`, isi: "Hak akses baru berlaku mulai halaman berikutnya yang Anda buka.", tautan: null },
        { db: u.db },
      );
      out.peranDiberikan = rec;
    }
  }
  return out;
}

export interface HasilBeriPeran {
  peran: PeranRecord;
  /** Kepala bidang sebelumnya yang diganti (Kepala_Bidang). */
  menggantikan: string | null;
  /** Akun tidak tertaut ke buku induk, jadi struktur bidang tidak diperbarui. */
  tanpaBukuInduk: boolean;
}

export async function beriPeran(user: Actor, input: unknown): Promise<HasilBeriPeran> {
  await authorize(user, "akun.kelola");
  const v = parseInput(beriPeranLengkapSchema, input);
  const repo = organisasiRepo();
  const [akun, aktif] = await Promise.all([repo.getAkun(v.userId), repo.periodeAktif()]);
  if (!akun) throw new TidakDitemukanError("Akun tidak ditemukan.");
  const lintas = PERAN_LINTAS_PERIODE.includes(v.role);
  if (!lintas && !aktif) throw new AksiDitolakError("Belum ada Periode aktif. Buat kepengurusan terlebih dahulu di Ganti Kepengurusan.");
  const bidangId = v.role === "Kepala_Bidang" ? v.bidangId : null;
  const b = bidangId ? await repo.getBidang(bidangId) : null;
  if (bidangId && (!b || b.periodeId !== aktif?.id)) throw new AksiDitolakError("Bidang harus berasal dari Periode aktif.", "bidangId");
  const today = hariIni();
  const sudah = (await repo.listPeran(v.userId)).some((p) => p.role === v.role && p.bidangId === bidangId && peranBerlaku(p, today));
  if (sudah) throw new AksiDitolakError(`${akun.nama} sudah memiliki Peran ${ROLE_LABELS[v.role]}${b ? ` ${b.nama}` : ""}.`, "role");
  const profil = b ? await anggotaRepo().findByUserId(v.userId) : null;

  return withTransaction(async (u) => {
    if (b && profil) {
      const r = await setelKepalaBidang(u, b, profil.id, { pelakuId: user.id, tanggal: today, periodeAktifId: aktif?.id ?? null });
      return { peran: r.peranDiberikan!, menggantikan: r.lamaNama, tanpaBukuInduk: false };
    }
    const rec = await organisasiRepo(u.db).insertPeran({ userId: v.userId, role: v.role, bidangId, periodeId: lintas ? null : aktif!.id, mulai: today, selesai: null });
    await u.audit({ pelakuId: user.id, aksi: "peran_diberikan", entitas: "peran_assignment", entitasId: rec.id, sesudah: rec });
    await kirimNotifikasi(
      { userIds: [v.userId], kategori: "sistem", judul: `Anda mendapat Peran ${ROLE_LABELS[v.role]}`, isi: "Hak akses baru berlaku mulai halaman berikutnya yang Anda buka.", tautan: null },
      { db: u.db },
    );
    return { peran: rec, menggantikan: null, tanpaBukuInduk: Boolean(b) };
  });
}

export async function cabutPeran(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(cabutPeranSchema, input);
  const repo = organisasiRepo();
  const semua = await repo.listPeran();
  const peran = semua.find((p) => p.id === v.peranId);
  const today = hariIni();
  if (!peran || !peranBerlaku(peran, today)) throw new TidakDitemukanError("Peran tidak ditemukan atau sudah berakhir.");
  if (peran.userId === user.id && peran.role === "Admin_Sistem") {
    throw new AksiDitolakError("Anda tidak dapat mencabut Peran Admin Sistem milik sendiri. Serahkan lewat Ganti Kepengurusan atau minta Admin Sistem lain.");
  }
  if (peran.role === "Admin_Sistem" && hitungAdminAktif(semua.filter((p) => p.id !== peran.id), await repo.listAkun(), today).length === 0) {
    throw new AksiDitolakError("Ini Admin Sistem terakhir. Beri Peran Admin Sistem kepada orang lain dulu.");
  }
  const b = peran.role === "Kepala_Bidang" && peran.bidangId ? await repo.getBidang(peran.bidangId) : null;
  const profil = b ? await anggotaRepo().findByUserId(peran.userId) : null;
  await withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    await o.akhiriPeran(peran.id, today);
    await u.audit({ pelakuId: user.id, aksi: "peran_dicabut", entitas: "peran_assignment", entitasId: peran.id, sebelum: peran, sesudah: { ...peran, selesai: today } });
    // Struktur bidang ikut dikosongkan agar halaman Struktur dan hak akses tetap sama.
    if (b && profil && b.kepalaAnggotaId === profil.id) {
      await o.updateBidang(b.id, { kepalaAnggotaId: null });
      await u.audit({ pelakuId: user.id, aksi: "bidang_diubah", entitas: "bidang", entitasId: b.id, sebelum: { kepalaAnggotaId: profil.id }, sesudah: { kepalaAnggotaId: null } });
    }
    await kirimNotifikasi({ userIds: [peran.userId], kategori: "sistem", judul: `Peran ${ROLE_LABELS[peran.role]} Anda telah berakhir`, isi: null, tautan: null }, { db: u.db });
  });
}

/* ---------------- Periode & Bidang ---------------- */

/**
 * Cara lanjutan: buat Periode baru tanpa menyusun pengurus (Req 2.5). Periode baru menjadi aktif,
 * Peran kepengurusan yang masih berlaku diakhiri hari ini (Anggota, Pembina, dan Admin_Sistem
 * dipertahankan), dan Bidang Periode lama disalin tanpa kepala. Cara utama: Ganti Kepengurusan.
 */
export async function buatPeriode(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(periodeSchema, input);
  const repo = organisasiRepo();
  const [semua, lama] = await Promise.all([repo.listPeriode(), repo.periodeAktif()]);
  if (semua.some((p) => p.nama.toLowerCase() === v.nama.toLowerCase())) throw new AksiDitolakError("Nama periode sudah dipakai.", "nama");
  if (lama && v.mulai <= lama.mulai) throw new AksiDitolakError(`Tanggal mulai harus setelah mulai Periode ${lama.nama} (${lama.mulai}).`, "mulai");
  const bidangLama = lama ? await repo.listBidang(lama.id) : [];
  const today = hariIni();

  return withTransaction(async (u) => {
    const r = organisasiRepo(u.db);
    const baru = await r.insertPeriode({ ...v, aktif: false });
    await r.aktifkanPeriode(baru.id);
    for (const b of bidangLama) await r.insertBidang({ periodeId: baru.id, kode: b.kode, nama: b.nama, kepalaAnggotaId: null });
    const diakhiri = await r.akhiriPeranKecuali(PERAN_LINTAS_PERIODE, today);
    await u.audit({
      pelakuId: user.id,
      aksi: "periode_dibuat",
      entitas: "periode",
      entitasId: baru.id,
      sebelum: lama ? { periodeAktif: lama } : null,
      sesudah: { periode: { ...baru, aktif: true }, bidangDisalin: bidangLama.length, peranDiakhiri: diakhiri.length },
    });
    for (const p of diakhiri) {
      await u.audit({ pelakuId: user.id, aksi: "peran_diakhiri_periode", entitas: "peran_assignment", entitasId: p.id, sebelum: { ...p, selesai: null }, sesudah: p });
    }
    const userIds = [...new Set(diakhiri.map((p) => p.userId))];
    await kirimNotifikasi(
      { userIds, kategori: "sistem", judul: `Periode ${baru.nama} dimulai`, isi: "Peran kepengurusan Periode sebelumnya telah berakhir. Peran Anggota Anda tetap berlaku.", tautan: null },
      { db: u.db },
    );
    return { periode: baru, peranDiakhiri: diakhiri.length, bidangDisalin: bidangLama.length };
  });
}

/** Kode bidang dari nama: "Rumah Tangga" → "rumah_tangga"; unik di Periode tersebut. */
export function kodeDariNama(nama: string, terpakai: readonly string[]): string {
  const dasar =
    nama
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[0-9_]+/, "")
      .slice(0, 24) || "bidang";
  let kode = dasar.length >= 2 ? dasar : `bidang_${dasar}`;
  for (let i = 2; terpakai.includes(kode); i++) kode = `${dasar}_${i}`;
  return kode;
}

export async function tambahBidang(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(bidangBaruSchema, input);
  const repo = organisasiRepo();
  const [p, aktif] = await Promise.all([repo.getPeriode(v.periodeId), repo.periodeAktif()]);
  if (!p) throw new TidakDitemukanError("Periode tidak ditemukan.");
  const ada = await repo.listBidang(v.periodeId);
  if (ada.some((b) => b.nama.toLowerCase() === v.nama.toLowerCase())) throw new AksiDitolakError("Nama bidang sudah dipakai di Periode ini.", "nama");
  if (v.kode && ada.some((b) => b.kode === v.kode)) throw new AksiDitolakError("Kode bidang sudah dipakai di Periode ini.", "kode");
  const kode = v.kode || kodeDariNama(v.nama, ada.map((b) => b.kode));
  return withTransaction(async (u) => {
    const rec = await organisasiRepo(u.db).insertBidang({ periodeId: v.periodeId, kode, nama: v.nama, kepalaAnggotaId: null });
    await u.audit({ pelakuId: user.id, aksi: "bidang_dibuat", entitas: "bidang", entitasId: rec.id, sesudah: rec });
    const kepala = v.kepalaAnggotaId ? await setelKepalaBidang(u, rec, v.kepalaAnggotaId, { pelakuId: user.id, tanggal: hariIni(), periodeAktifId: aktif?.id ?? null }) : null;
    return { ...rec, kepalaTanpaAkun: kepala?.baruTanpaAkun ?? false };
  });
}

export async function ubahBidang(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(ubahBidangSchema, input);
  const repo = organisasiRepo();
  const [sebelum, aktif] = await Promise.all([repo.getBidang(v.id), repo.periodeAktif()]);
  if (!sebelum) throw new TidakDitemukanError("Bidang tidak ditemukan.");
  return withTransaction(async (u) => {
    if (v.nama !== sebelum.nama) {
      await organisasiRepo(u.db).updateBidang(v.id, { nama: v.nama });
      await u.audit({ pelakuId: user.id, aksi: "bidang_diubah", entitas: "bidang", entitasId: v.id, sebelum: { nama: sebelum.nama }, sesudah: { nama: v.nama } });
    }
    return setelKepalaBidang(u, { ...sebelum, nama: v.nama }, v.kepalaAnggotaId, { pelakuId: user.id, tanggal: hariIni(), periodeAktifId: aktif?.id ?? null });
  });
}

/* ---------------- Pengaturan ---------------- */

export async function simpanPengaturanKeaktifan(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(pengaturanKeaktifanSchema, input);
  const bobot = { kehadiran: v.kehadiran, tugas: v.tugas, rekaKerja: v.rekaKerja, iuran: v.iuran };
  validasiBobot(bobot);
  const sebelum = await organisasiRepo().pengaturan();
  const patch = { ambangTidakAktif: v.ambangTidakAktif, jendelaPenilaianHari: v.jendelaPenilaianHari, bobot };
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).simpanPengaturan(patch, user.id);
    await u.audit({
      pelakuId: user.id,
      aksi: "pengaturan_keaktifan_diubah",
      entitas: "pengaturan_sistem",
      entitasId: "keaktifan",
      sebelum: { ambangTidakAktif: sebelum.ambangTidakAktif, jendelaPenilaianHari: sebelum.jendelaPenilaianHari, bobot: sebelum.bobot },
      sesudah: patch,
    });
  });
  // Bobot, ambang, atau jendela berubah → hitung ulang Skor_Keaktifan seluruh Anggota (Req 12.2).
  await recomputeKeaktifan(new Date(), user.id);
}

export async function simpanFormatNomorSurat(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(nomorSuratSchema, input);
  try {
    validasiFormatSurat(v.formatNomorSurat);
  } catch (error) {
    if (error instanceof FormatNomorTidakValidError) throw new AksiDitolakError(error.message, "formatNomorSurat");
    throw error;
  }
  const sebelum = (await organisasiRepo().pengaturan()).formatNomorSurat;
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).simpanPengaturan({ formatNomorSurat: v.formatNomorSurat }, user.id);
    await u.audit({ pelakuId: user.id, aksi: "format_nomor_surat_diubah", entitas: "pengaturan_sistem", entitasId: "format_nomor_surat", sebelum, sesudah: v.formatNomorSurat });
  });
}

export async function simpanMediaSosial(user: Actor, input: unknown) {
  await authorize(user, "akun.kelola");
  const v = parseInput(mediaSosialSchema, input);
  const sebelum = (await organisasiRepo().pengaturan()).mediaSosial;
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).simpanPengaturan({ mediaSosial: v }, user.id);
    await u.audit({ pelakuId: user.id, aksi: "media_sosial_diubah", entitas: "pengaturan_sistem", entitasId: "media_sosial", sebelum, sesudah: v });
  });
}

/** Label Peran untuk UI (dipakai halaman Admin). */
export function labelPeran(role: Role): string {
  return ROLE_LABELS[role];
}
