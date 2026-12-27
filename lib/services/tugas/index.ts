/**
 * Service Tugas (tugas 13.3, Req 11): penugasan, penandaan selesai oleh penerima, verifikasi pemberi,
 * penilaian kualitas 1–5, penanda Terlambat (cron), dan ringkasan kinerja per Anggota.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { jenisLpjDariJudulTugas } from "@/lib/domain/dokumen";
import { awalJendela, harusDitandaiTerlambat, ringkasKinerja, type RingkasanKinerja } from "@/lib/domain/kegiatan";
import { kirimNotifikasi } from "@/lib/notif";
import { nilaiTugasSchema, tugasBaruSchema, tugasIdSchema, ubahTugasSchema, verifikasiTugasSchema } from "@/lib/validation/kegiatan";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { anggotaRepo } from "../anggota/repo";
import { kegiatanRepo } from "../kegiatan/repo";
import { organisasiRepo } from "../organisasi/repo";
import { petaAnggota, userIdsDariAnggota } from "../rapat/konteks";
import { withTransaction } from "../tx";
import { tugasRepo } from "./repo";
import type { StatusTugas, TugasRecord } from "./types";

export * from "./types";

type Actor = SessionUser;

async function petaKegiatan() {
  return new Map((await kegiatanRepo().listKegiatan()).map((k) => [k.id, k]));
}

async function petaBidang(): Promise<Map<string, string>> {
  const org = organisasiRepo();
  const out = new Map<string, string>();
  for (const p of await org.listPeriode()) for (const b of await org.listBidang(p.id)) out.set(b.id, b.nama);
  return out;
}

/** Sekretaris memverifikasi Tugas "Unggah LPJ" (Req 26.5), terlepas dari pemberi dan cakupan Bidangnya. */
function verifikatorLpj(user: Actor, t: Pick<TugasRecord, "judul">): boolean {
  return user.roles.includes("Sekretaris") && jenisLpjDariJudulTugas(t.judul) !== null;
}

/** Scope otorisasi Tugas; Bidang diambil dari Kegiatan bila Tugas hanya bertaut ke Kegiatan. */
function scopeTugas(t: Pick<TugasRecord, "bidangId" | "kegiatanId">, kegiatan: ReadonlyMap<string, { bidangId: string | null }>) {
  return { bidangId: t.bidangId ?? (t.kegiatanId ? (kegiatan.get(t.kegiatanId)?.bidangId ?? null) : null), kegiatanId: t.kegiatanId };
}

export interface TugasItem {
  id: string;
  judul: string;
  deskripsi: string | null;
  tenggat: Date;
  status: StatusTugas;
  waktuSelesai: Date | null;
  nilaiKualitas: number | null;
  catatan: string | null;
  penerimaId: string;
  penerimaNama: string;
  pemberiNama: string | null;
  kegiatanId: string | null;
  kegiatanNama: string | null;
  bidangId: string | null;
  bidangNama: string | null;
  /** Rapat asal (tindak lanjut Risalah_Rapat). */
  dariRapat: boolean;
  bolehUbah: boolean;
  /** Berwenang menilai kualitas (Kepala_Bidang bidangnya, Ketua_DR, Ketua_Reka_Kerja kegiatannya). */
  bolehKelola: boolean;
  bolehVerifikasi: boolean;
  bolehNilai: boolean;
}

async function jendelaHari(): Promise<number> {
  return (await organisasiRepo().pengaturan()).jendelaPenilaianHari;
}

async function perkaya(user: Actor, daftar: readonly TugasRecord[]): Promise<TugasItem[]> {
  const [kegiatan, anggota, bidang] = await Promise.all([petaKegiatan(), petaAnggota(), petaBidang()]);
  const org = organisasiRepo();
  const pemberi = new Map<string, string>();
  for (const id of new Set(daftar.map((t) => t.pemberiId).filter((x): x is string => Boolean(x)))) {
    const a = await org.getAkun(id);
    if (a) pemberi.set(id, a.nama);
  }
  return daftar.map((t) => {
    const scope = scopeTugas(t, kegiatan);
    const kelola = can(user, "proker.kelola", scope);
    const milikPemberi = t.pemberiId === user.id;
    return {
      id: t.id,
      judul: t.judul,
      deskripsi: t.deskripsi,
      tenggat: t.tenggat,
      status: t.status,
      waktuSelesai: t.waktuSelesai,
      nilaiKualitas: t.nilaiKualitas,
      catatan: t.catatan,
      penerimaId: t.penerimaId,
      penerimaNama: anggota.get(t.penerimaId)?.nama ?? "Anggota",
      pemberiNama: t.pemberiId ? (pemberi.get(t.pemberiId) ?? null) : null,
      kegiatanId: t.kegiatanId,
      kegiatanNama: t.kegiatanId ? (kegiatan.get(t.kegiatanId)?.nama ?? null) : null,
      bidangId: scope.bidangId,
      bidangNama: scope.bidangId ? (bidang.get(scope.bidangId) ?? null) : null,
      dariRapat: Boolean(t.rapatId),
      bolehKelola: kelola,
      bolehUbah: (kelola || milikPemberi) && (t.status === "Baru" || t.status === "Terlambat"),
      bolehVerifikasi: (kelola || milikPemberi || verifikatorLpj(user, t)) && t.status === "Selesai_menunggu_verifikasi",
      bolehNilai: kelola && t.status === "Diverifikasi" && t.nilaiKualitas === null,
    };
  });
}

/* ---------------- Pembacaan ---------------- */

export interface KinerjaAnggota extends RingkasanKinerja {
  anggotaId: string;
  nama: string;
  bidangNama: string | null;
  /** Rata-rata nilai kualitas 1–5 dari Tugas yang sudah dinilai; null bila belum ada. */
  rataKualitas: number | null;
}

/** Daftar Tugas yang terlihat bagi pengurus (cakupan peran atau yang diberikan sendiri) + ringkasan kinerja. */
export async function daftarTugas(user: Actor, now = new Date()) {
  await authorize(user, "proker.baca");
  const [semua, kegiatan, hari, anggota, bidang] = await Promise.all([tugasRepo().list(), petaKegiatan(), jendelaHari(), petaAnggota(), petaBidang()]);
  const terlihat = semua.filter((t) => t.pemberiId === user.id || verifikatorLpj(user, t) || can(user, "proker.kelola", scopeTugas(t, kegiatan)));
  const items = await perkaya(user, terlihat);

  const awal = awalJendela(now, hari);
  const perAnggota = new Map<string, TugasRecord[]>();
  for (const t of terlihat) perAnggota.set(t.penerimaId, [...(perAnggota.get(t.penerimaId) ?? []), t]);
  const kinerja: KinerjaAnggota[] = [...perAnggota.entries()]
    .map(([anggotaId, tugas]) => {
      const r = ringkasKinerja(tugas, awal);
      const nilai = tugas.filter((t) => t.nilaiKualitas !== null && t.tenggat >= awal).map((t) => t.nilaiKualitas!);
      const a = anggota.get(anggotaId);
      return { anggotaId, nama: a?.nama ?? "Anggota", bidangNama: a?.bidangId ? (bidang.get(a.bidangId) ?? null) : null, ...r, rataKualitas: nilai.length ? Math.round((nilai.reduce((x, y) => x + y, 0) / nilai.length) * 10) / 10 : null };
    })
    .filter((k) => k.diterima > 0)
    .sort((a, b) => b.diterima - a.diterima || a.nama.localeCompare(b.nama, "id"));

  const opsi = await opsiFormTugas(user);
  return { items, kinerja, jendelaHari: hari, ...opsi };
}

/** Pilihan formulir Tugas: penerima (Anggota aktif), Kegiatan, dan Bidang yang boleh dikelola. */
export async function opsiFormTugas(user: Actor) {
  const [aktif, kegiatan, org] = await Promise.all([anggotaRepo().listAll({ status: ["aktif"] }), kegiatanRepo().listKegiatan(), organisasiRepo().periodeAktif()]);
  const bidang = org ? await organisasiRepo().listBidang(org.id) : [];
  const bidangBoleh = bidang.filter((b) => can(user, "proker.kelola", { bidangId: b.id }));
  const kegiatanBoleh = kegiatan.filter((k) => k.status !== "Dibatalkan" && can(user, "proker.kelola", { bidangId: k.bidangId, kegiatanId: k.id }));
  return {
    anggota: aktif.map((a) => ({ id: a.id, nama: a.nama })).sort((a, b) => a.nama.localeCompare(b.nama, "id")),
    bidangBoleh: bidangBoleh.map((b) => ({ id: b.id, nama: b.nama })),
    kegiatanBoleh: kegiatanBoleh.map((k) => ({ id: k.id, nama: k.nama })),
    bolehBuat: bidangBoleh.length > 0 || kegiatanBoleh.length > 0,
  };
}

/** Halaman Tugas Saya (Portal_Anggota): urut Terlambat, Baru, menunggu verifikasi, lalu terverifikasi. */
export async function tugasSaya(user: Actor, now = new Date()) {
  await authorize(user, "tugas.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false as const, items: [] as TugasItem[], ringkasan: null, jendelaHari: 0 };
  const [daftar, hari] = await Promise.all([tugasRepo().list({ penerimaId: user.anggotaId }), jendelaHari()]);
  const urut: Record<StatusTugas, number> = { Terlambat: 0, Baru: 1, Selesai_menunggu_verifikasi: 2, Diverifikasi: 3 };
  const items = (await perkaya(user, daftar)).sort((a, b) => urut[a.status] - urut[b.status] || a.tenggat.getTime() - b.tenggat.getTime());
  return { punyaProfil: true as const, items, ringkasan: ringkasKinerja(daftar, awalJendela(now, hari)), jendelaHari: hari };
}

/* ---------------- Tulis ---------------- */

const fmtTenggat = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" });

async function petaScopeDariInput(v: { kegiatanId: string | null; bidangId: string | null }) {
  const kegiatan = v.kegiatanId ? await kegiatanRepo().getKegiatan(v.kegiatanId) : null;
  if (v.kegiatanId && !kegiatan) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  return { bidangId: v.bidangId ?? kegiatan?.bidangId ?? null, kegiatanId: v.kegiatanId };
}

async function pastikanPenerimaAktif(penerimaId: string) {
  const a = (await petaAnggota()).get(penerimaId);
  if (!a || a.status !== "aktif") throw new AksiDitolakError("Penerima harus Anggota aktif.", "penerimaId");
}

/** Buat Tugas (Req 11.1) dan beri tahu penerima (Req 11.2). */
export async function buatTugas(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(tugasBaruSchema, input);
  const scope = await petaScopeDariInput(v);
  await authorize(user, "proker.kelola", scope);
  await pastikanPenerimaAktif(v.penerimaId);
  return withTransaction(async (u) => {
    const rec = await tugasRepo(u.db).insert({ judul: v.judul, deskripsi: v.deskripsi, penerimaId: v.penerimaId, pemberiId: user.id, tenggat: v.tenggat, kegiatanId: v.kegiatanId, bidangId: scope.bidangId, rapatId: null });
    await u.audit({ pelakuId: user.id, aksi: "tugas_dibuat", entitas: "tugas", entitasId: rec.id, sesudah: rec });
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota([v.penerimaId]), kategori: "tugas", judul: `Tugas baru: ${rec.judul}`, isi: `Tenggat ${fmtTenggat.format(rec.tenggat)} WIB`, tautan: "/anggota/tugas" },
      { db: u.db, now },
    );
    return rec;
  });
}

async function muatTugas(id: string): Promise<TugasRecord> {
  const t = await tugasRepo().get(id);
  if (!t) throw new TidakDitemukanError("Tugas tidak ditemukan.");
  return t;
}

/** Pemberi atau pengurus berwenang atas scope Tugas; selain itu ditolak dan dicatat. */
async function otorisasiPengelola(user: Actor, t: TugasRecord) {
  if (t.pemberiId === user.id || verifikatorLpj(user, t)) return;
  await authorize(user, "proker.kelola", scopeTugas(t, await petaKegiatan()));
}

/** Ubah Tugas yang belum selesai; penerima diberi tahu (Req 11.2). */
export async function ubahTugas(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(ubahTugasSchema, input);
  const sebelum = await muatTugas(v.id);
  await otorisasiPengelola(user, sebelum);
  const scope = await petaScopeDariInput(v);
  if (sebelum.pemberiId !== user.id) await authorize(user, "proker.kelola", scope);
  if (sebelum.status !== "Baru" && sebelum.status !== "Terlambat") throw new AksiDitolakError("Tugas yang sudah diselesaikan tidak dapat diubah.");
  await pastikanPenerimaAktif(v.penerimaId);
  // Tenggat diperpanjang melewati sekarang → kembali Baru.
  const status: StatusTugas = sebelum.status === "Terlambat" && v.tenggat.getTime() >= now.getTime() ? "Baru" : sebelum.status;
  const patch = { judul: v.judul, deskripsi: v.deskripsi, penerimaId: v.penerimaId, tenggat: v.tenggat, kegiatanId: v.kegiatanId, bidangId: scope.bidangId, status };
  await withTransaction(async (u) => {
    await tugasRepo(u.db).update(v.id, patch);
    await u.audit({ pelakuId: user.id, aksi: "tugas_diubah", entitas: "tugas", entitasId: v.id, sebelum, sesudah: { ...sebelum, ...patch } });
    const penerima = [...new Set([sebelum.penerimaId, v.penerimaId])];
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota(penerima), kategori: "tugas", judul: `Tugas diperbarui: ${v.judul}`, isi: `Tenggat ${fmtTenggat.format(v.tenggat)} WIB`, tautan: "/anggota/tugas" },
      { db: u.db, now },
    );
  });
}

/** Penerima menandai selesai: dicatat waktunya dan pemberi diminta memverifikasi (Req 11.3). */
export async function tandaiSelesai(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(tugasIdSchema, input);
  const t = await muatTugas(v.id);
  await authorize(user, "tugas.diri", { anggotaId: t.penerimaId });
  if (t.status !== "Baru" && t.status !== "Terlambat") throw new AksiDitolakError("Tugas ini sudah ditandai selesai.");
  await withTransaction(async (u) => {
    await tugasRepo(u.db).update(t.id, { status: "Selesai_menunggu_verifikasi", waktuSelesai: now });
    await u.audit({ pelakuId: user.id, aksi: "tugas_ditandai_selesai", entitas: "tugas", entitasId: t.id, sebelum: { status: t.status }, sesudah: { status: "Selesai_menunggu_verifikasi", waktuSelesai: now } });
    if (t.pemberiId) {
      await kirimNotifikasi({ userIds: [t.pemberiId], kategori: "tugas", judul: `Verifikasi tugas: ${t.judul}`, isi: `${user.nama} menandai tugas ini selesai.`, tautan: "/pengurus/program/tugas" }, { db: u.db, now });
    }
  });
}

/** Pemberi memverifikasi; nilai kualitas 1–5 opsional bagi yang berwenang menilai (Req 11.3, 11.6). */
export async function verifikasiTugas(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(verifikasiTugasSchema, input);
  const t = await muatTugas(v.id);
  await otorisasiPengelola(user, t);
  if (t.status !== "Selesai_menunggu_verifikasi") throw new AksiDitolakError("Hanya tugas yang menunggu verifikasi yang dapat diverifikasi.");
  const scope = scopeTugas(t, await petaKegiatan());
  if (v.nilai !== null) await authorize(user, "proker.kelola", scope);
  await withTransaction(async (u) => {
    const patch = { status: "Diverifikasi" as const, nilaiKualitas: v.nilai, catatan: v.catatan };
    await tugasRepo(u.db).update(t.id, patch);
    await u.audit({ pelakuId: user.id, aksi: "tugas_diverifikasi", entitas: "tugas", entitasId: t.id, sebelum: { status: t.status }, sesudah: patch });
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota([t.penerimaId]), kategori: "tugas", judul: `Tugas diverifikasi: ${t.judul}`, isi: v.nilai !== null ? `Nilai kualitas ${v.nilai} dari 5.` : null, tautan: "/anggota/tugas" },
      { db: u.db, now },
    );
  });
}

/** Penilaian kualitas bulat 1–5 beserta catatan opsional pada Tugas yang telah diverifikasi (Req 11.6). */
export async function nilaiTugas(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(nilaiTugasSchema, input);
  const t = await muatTugas(v.id);
  await authorize(user, "proker.kelola", scopeTugas(t, await petaKegiatan()));
  if (t.status !== "Diverifikasi") throw new AksiDitolakError("Penilaian hanya untuk tugas yang sudah diverifikasi.");
  await withTransaction(async (u) => {
    await tugasRepo(u.db).update(t.id, { nilaiKualitas: v.nilai, catatan: v.catatan });
    await u.audit({ pelakuId: user.id, aksi: "tugas_dinilai", entitas: "tugas", entitasId: t.id, sebelum: { nilaiKualitas: t.nilaiKualitas, catatan: t.catatan }, sesudah: { nilaiKualitas: v.nilai, catatan: v.catatan } });
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota([t.penerimaId]), kategori: "tugas", judul: `Tugas dinilai: ${t.judul}`, isi: `Nilai kualitas ${v.nilai} dari 5.`, tautan: "/anggota/tugas" },
      { db: u.db, now },
    );
  });
}

/* ---------------- Cron ---------------- */

export interface HasilTugasTerlambat {
  ditandai: number;
  notifikasi: number;
}

/**
 * Tandai Tugas Baru yang tenggatnya terlewati sebagai Terlambat dan beri tahu penerima serta pemberi (Req 11.4).
 * Idempoten: Tugas yang sudah Terlambat tidak diproses lagi. Dipanggil cron harian tanpa sesi pengguna.
 */
export async function tandaiTugasTerlambat(now: Date): Promise<HasilTugasTerlambat> {
  const kandidat = (await tugasRepo().list({ status: ["Baru"], tenggatSebelum: now })).filter((t) => harusDitandaiTerlambat(t, now));
  if (kandidat.length === 0) return { ditandai: 0, notifikasi: 0 };
  return withTransaction(async (u) => {
    let notifikasi = 0;
    const repo = tugasRepo(u.db);
    for (const t of kandidat) {
      await repo.update(t.id, { status: "Terlambat" });
      await u.audit({ pelakuId: null, aksi: "tugas_ditandai_terlambat", entitas: "tugas", entitasId: t.id, sebelum: { status: "Baru" }, sesudah: { status: "Terlambat" } });
      const penerima = await userIdsDariAnggota([t.penerimaId]);
      notifikasi += await kirimNotifikasi(
        { userIds: [...penerima, ...(t.pemberiId ? [t.pemberiId] : [])], kategori: "tugas", judul: `Tugas terlambat: ${t.judul}`, isi: `Tenggat ${fmtTenggat.format(t.tenggat)} WIB telah terlewati.`, tautan: "/anggota/tugas" },
        { db: u.db, now },
      );
    }
    return { ditandai: kandidat.length, notifikasi };
  });
}
