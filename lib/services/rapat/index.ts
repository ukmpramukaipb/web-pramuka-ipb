/**
 * Service Modul Rapat (tugas 11.1–11.2): penjadwalan, kalender, sesi presensi (buka/tutup),
 * dan pembacaan data untuk halaman. Presensi kode, Izin, rekap, dan Risalah ada di berkas saudara.
 *
 * Pola setiap aksi tulis: `authorize()` → `parseInput()` (Zod) → aturan bisnis → `withTransaction()`
 * berisi repositori + `u.audit()` + notifikasi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { buatKodePresensi, hitungKuorum, type KodePresensi, type RekapKuorum, type StatusPresensi, tutupSesi as tutupSesiDomain } from "@/lib/domain/presensi";
import { grantFor } from "@/lib/authz/permissions";
import { JENIS_RAPAT, jadwalPengingat, type JenisRapat, mensyaratkanKuorum, rentangBulan } from "@/lib/domain/rapat";
import { kunciBulanWIB } from "@/lib/domain/waktu";
import { presensiSecret } from "@/lib/env";
import { jadwalkanPengingat, kirimNotifikasi } from "@/lib/notif";
import { batalkanRapatSchema, rapatBaruSchema, rapatIdSchema, ubahRapatSchema } from "@/lib/validation/rapat";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import type { BidangRecord } from "../organisasi/types";
import { withTransaction } from "../tx";
import { hitungPesertaWajib, petaAnggota, userIdsDariAnggota } from "./konteks";
import { rapatRepo } from "./repo";
import type { PresensiRecord, RapatRecord, RisalahRecord, StatusRapat } from "./types";

export * from "./types";

type Actor = SessionUser;

export type FaseSesi = "belum" | "terbuka" | "ditutup";

export function faseSesi(r: Pick<RapatRecord, "status" | "sesiPresensiBuka">): FaseSesi {
  if (r.status === "selesai") return "ditutup";
  return r.sesiPresensiBuka ? "terbuka" : "belum";
}

const scopeRapat = (r: Pick<RapatRecord, "bidangId" | "kegiatanId">) => ({ bidangId: r.bidangId, kegiatanId: r.kegiatanId });

export function bolehKelolaRapat(user: Actor, r: Pick<RapatRecord, "bidangId" | "kegiatanId">): boolean {
  return can(user, "rapat.kelola", scopeRapat(r));
}

export function bolehKelolaSesi(user: Actor, r: Pick<RapatRecord, "bidangId" | "kegiatanId">): boolean {
  return can(user, "presensi.sesi", scopeRapat(r));
}

/** Penyelenggara boleh melihat rincian rapat bila berwenang mengelola rapat atau sesi presensinya. */
export function bolehLihatRapat(user: Actor, r: Pick<RapatRecord, "bidangId" | "kegiatanId">): boolean {
  return bolehKelolaRapat(user, r) || bolehKelolaSesi(user, r);
}

/**
 * Hak membuka lampiran notulensi Risalah_Rapat: pengelola rapat kapan pun; Peserta_Wajib hanya setelah risalah
 * terbit (aturan yang sama dengan tampilan risalah di Portal Anggota, `detailRapatAnggota`).
 */
export function bolehBukaNotulensi(user: Actor, r: Pick<RapatRecord, "bidangId" | "kegiatanId">, risalah: Pick<RisalahRecord, "diterbitkan"> | null, pesertaIds: readonly string[]): boolean {
  if (bolehKelolaRapat(user, r)) return true;
  if (!risalah?.diterbitkan || !user.anggotaId) return false;
  return can(user, "presensi.diri", { anggotaId: user.anggotaId }) && pesertaIds.includes(user.anggotaId);
}

/** Bulan kalender `YYYY-MM` (WIB); nilai tidak valid → bulan ini. */
export function pilihBulan(bulan: string | undefined, now = new Date()): string {
  return bulan && rentangBulan(bulan) ? bulan : kunciBulanWIB(now);
}

/* ---------------- Tampilan ---------------- */

export interface RapatItem {
  id: string;
  jenisRapat: JenisRapat;
  judul: string;
  mulai: Date;
  selesai: Date | null;
  lokasi: string | null;
  tautan: string | null;
  agenda: string | null;
  bidangId: string | null;
  bidangNama: string | null;
  status: StatusRapat;
  sesi: FaseSesi;
  wajibKuorum: boolean;
  jumlahPeserta: number;
  rekap: RekapKuorum;
  bolehKelola: boolean;
  bolehSesi: boolean;
  /** Presensi pengguna sendiri pada rapat ini (Portal Anggota). */
  presensiSaya: StatusPresensi | null;
}

async function petaBidangAktif(): Promise<Map<string, BidangRecord>> {
  const repo = organisasiRepo();
  const out = new Map<string, BidangRecord>();
  for (const p of await repo.listPeriode()) for (const b of await repo.listBidang(p.id)) out.set(b.id, b);
  return out;
}

async function perkaya(user: Actor, daftar: readonly RapatRecord[]): Promise<RapatItem[]> {
  const repo = rapatRepo();
  const ids = daftar.map((r) => r.id);
  const [peserta, presensi, bidang] = await Promise.all([repo.pesertaPerRapat(ids), repo.presensiUntuk(ids), petaBidangAktif()]);
  return daftar.map((r) => {
    const pesertaIds = peserta.get(r.id) ?? [];
    const catatan = presensi.filter((p) => p.rapatId === r.id);
    return {
      id: r.id,
      jenisRapat: r.jenisRapat,
      judul: r.judul,
      mulai: r.mulai,
      selesai: r.selesai,
      lokasi: r.lokasi,
      tautan: r.tautan,
      agenda: r.agenda,
      bidangId: r.bidangId,
      bidangNama: r.bidangId ? (bidang.get(r.bidangId)?.nama ?? null) : null,
      status: r.status,
      sesi: faseSesi(r),
      wajibKuorum: r.wajibKuorum,
      jumlahPeserta: pesertaIds.length,
      rekap: hitungKuorum(r.id, pesertaIds, catatan),
      bolehKelola: bolehKelolaRapat(user, r),
      bolehSesi: bolehKelolaSesi(user, r),
      presensiSaya: user.anggotaId ? (catatan.find((p) => p.anggotaId === user.anggotaId)?.status ?? null) : null,
    };
  });
}

/* ---------------- Pembacaan ---------------- */

/** Jadwal rapat satu bulan untuk Portal Pengurus (Req 5.1). */
export async function jadwalPengurus(user: Actor, bulanParam?: string) {
  await authorize(user, "rapat.kelola");
  const bulan = pilihBulan(bulanParam);
  const { awal, akhir } = rentangBulan(bulan)!;
  const [daftar, bidang] = await Promise.all([rapatRepo().list({ dari: awal, sampai: akhir }), petaBidangAktif()]);
  const aktif = await organisasiRepo().periodeAktif();
  return {
    bulan,
    rapat: await perkaya(user, daftar),
    bidangAktif: aktif ? [...bidang.values()].filter((b) => b.periodeId === aktif.id) : [],
  };
}

/** Kalender rapat yang mewajibkan Anggota yang login (Portal Anggota). */
export async function kalenderSaya(user: Actor, bulanParam?: string) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  const bulan = pilihBulan(bulanParam);
  const { awal, akhir } = rentangBulan(bulan)!;
  if (!user.anggotaId) return { bulan, rapat: [] as RapatItem[], punyaProfil: false };
  const daftar = await rapatRepo().list({ dari: awal, sampai: akhir, pesertaId: user.anggotaId });
  return { bulan, rapat: await perkaya(user, daftar), punyaProfil: true };
}

export interface PesertaBaris {
  anggotaId: string;
  nama: string;
  nim: string | null;
  bidangNama: string | null;
  status: StatusPresensi | null;
  waktuPresensi: Date | null;
  dikoreksi: boolean;
  alasanKoreksi: string | null;
}

/** Rincian rapat untuk penyelenggara: peserta, status presensi, kuorum, izin, risalah (Req 8.1–8.3). */
export async function detailRapat(user: Actor, id: string) {
  const repo = rapatRepo();
  const r = await repo.get(id);
  if (!r) {
    await authorize(user, "rapat.kelola", { bidangId: null });
    throw new TidakDitemukanError("Rapat tidak ditemukan.");
  }
  if (!bolehLihatRapat(user, r)) await authorize(user, "rapat.kelola", scopeRapat(r));
  const [pesertaIds, presensi, izin, anggota, bidang, risalah, tugas] = await Promise.all([
    repo.pesertaIds(id),
    repo.presensiRapat(id),
    repo.izinRapat(id),
    petaAnggota(),
    petaBidangAktif(),
    repo.getRisalah(id),
    repo.tugasRapat(id),
  ]);
  const [item] = await perkaya(user, [r]);
  const baris: PesertaBaris[] = pesertaIds
    .map((anggotaId): PesertaBaris => {
      const a = anggota.get(anggotaId);
      const p = presensi.find((x) => x.anggotaId === anggotaId);
      return {
        anggotaId,
        nama: a?.nama ?? "Anggota",
        nim: a?.nim ?? null,
        bidangNama: a?.bidangId ? (bidang.get(a.bidangId)?.nama ?? null) : null,
        status: p?.status ?? null,
        waktuPresensi: p?.waktuPresensi ?? null,
        dikoreksi: Boolean(p?.dikoreksiOleh),
        alasanKoreksi: p?.alasanKoreksi ?? null,
      };
    })
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return {
    rapat: item!,
    peserta: baris,
    izin: izin.map((i) => ({ ...i, anggotaNama: anggota.get(i.anggotaId)?.nama ?? "Anggota" })),
    risalah: risalah
      ? {
          diterbitkan: risalah.diterbitkan,
          versi: risalah.versi,
          // Hanya bila pengguna boleh membukanya (penyelenggara sesi yang bukan pengelola tidak diberi tautan yang akan ditolak).
          lampiran: risalah.lampiranPath && bolehBukaNotulensi(user, r, risalah, pesertaIds) ? { nama: risalah.lampiranNama ?? "notulensi", ukuran: risalah.lampiranUkuran } : null,
        }
      : null,
    jumlahTugas: tugas.length,
    pembuatNama: (await organisasiRepo().getAkun(r.dibuatOleh))?.nama ?? null,
  };
}

/** Rapat yang dapat dijalankan sesinya oleh pengguna: berlangsung/akan datang dalam 3 hari + sesi yang masih terbuka. */
export async function daftarSesi(user: Actor, now = new Date()) {
  await authorize(user, "presensi.sesi");
  const dari = new Date(now.getTime() - 12 * 3_600_000);
  const sampai = new Date(now.getTime() + 3 * 24 * 3_600_000);
  const semua = await rapatRepo().list({ status: ["terjadwal"] });
  const relevan = semua.filter((r) => bolehKelolaSesi(user, r) && (r.sesiPresensiBuka || (r.mulai >= dari && r.mulai < sampai)));
  return perkaya(user, relevan);
}

/* ---------------- Tulis: penjadwalan ---------------- */

const JUDUL_PENGINGAT = { h24: "besok", h1: "1 jam lagi" } as const;

export async function jadwalkanPengingatRapat(r: RapatRecord, pesertaIds: readonly string[], db: Parameters<typeof jadwalkanPengingat>[1], now: Date) {
  const userIds = await userIdsDariAnggota(pesertaIds);
  const jadwal = jadwalPengingat(r.mulai);
  for (const label of ["h24", "h1"] as const) {
    const kirimPada = jadwal[label];
    if (kirimPada.getTime() <= now.getTime()) continue;
    await jadwalkanPengingat(
      {
        userIds,
        kategori: "rapat",
        judul: `Pengingat: ${r.judul} dimulai ${JUDUL_PENGINGAT[label]}`,
        isi: ringkasanWaktu(r),
        tautan: `/anggota/kalender/${r.id}`,
        kirimPada,
        dedupeKey: `rapat:${r.id}:${label}:${r.mulai.getTime()}`,
        syarat: { jenis: "rapat", rapatId: r.id, mulai: r.mulai.toISOString() },
      },
      db,
    );
  }
}

const fmtWib = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" });
function ringkasanWaktu(r: Pick<RapatRecord, "mulai" | "lokasi" | "tautan">): string {
  return `${fmtWib.format(r.mulai)} WIB · ${r.lokasi ?? r.tautan ?? "Lokasi menyusul"}`;
}

/** Buat Rapat (Req 5.1–5.4): Peserta_Wajib otomatis, notifikasi undangan, dan pengingat H-24/H-1. */
export async function buatRapat(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(rapatBaruSchema, input);
  await authorize(user, "rapat.kelola", { bidangId: v.bidangId });
  if (v.bidangId && !(await organisasiRepo().getBidang(v.bidangId))) throw new AksiDitolakError("Bidang tidak ditemukan.", "bidangId");
  const peserta = await hitungPesertaWajib(v.jenisRapat, v.bidangId);
  if (peserta.length === 0) throw new AksiDitolakError("Tidak ada Peserta Wajib untuk jenis rapat dan bidang ini. Periksa keanggotaan bidang.", "jenisRapat");
  return withTransaction(async (u) => {
    const rec = await rapatRepo(u.db).insert(
      {
        jenisRapat: v.jenisRapat,
        judul: v.judul,
        mulai: v.mulai,
        selesai: v.selesai,
        lokasi: v.lokasi,
        tautan: v.tautan,
        agenda: v.agenda,
        bidangId: v.bidangId,
        kegiatanId: null,
        wajibKuorum: mensyaratkanKuorum(v.jenisRapat),
        dibuatOleh: user.id,
        status: "terjadwal",
        sesiPresensiBuka: false,
      },
      peserta,
    );
    await u.audit({ pelakuId: user.id, aksi: "rapat_dibuat", entitas: "rapat", entitasId: rec.id, sesudah: { ...rec, jumlahPeserta: peserta.length } });
    const penerima = await userIdsDariAnggota(peserta);
    await kirimNotifikasi(
      { userIds: penerima, kategori: "rapat", judul: `Undangan: ${rec.judul}`, isi: ringkasanWaktu(rec), tautan: `/anggota/kalender/${rec.id}` },
      { db: u.db, now },
    );
    await jadwalkanPengingatRapat(rec, peserta, { db: u.db }, now);
    return { rapat: rec, jumlahPeserta: peserta.length };
  });
}

/** Ubah/jadwal ulang Rapat; Peserta_Wajib dihitung ulang dan seluruhnya diberi tahu (Req 5.6). */
export async function ubahRapat(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(ubahRapatSchema, input);
  const repo = rapatRepo();
  const sebelum = await repo.get(v.id);
  if (!sebelum) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  await authorize(user, "rapat.kelola", scopeRapat(sebelum));
  await authorize(user, "rapat.kelola", { bidangId: v.bidangId });
  if (sebelum.status !== "terjadwal") throw new AksiDitolakError("Hanya rapat yang masih terjadwal yang dapat diubah.");
  if (sebelum.sesiPresensiBuka) throw new AksiDitolakError("Tutup sesi presensi terlebih dahulu sebelum mengubah rapat.");
  if (v.bidangId && !(await organisasiRepo().getBidang(v.bidangId))) throw new AksiDitolakError("Bidang tidak ditemukan.", "bidangId");
  const peserta = await hitungPesertaWajib(v.jenisRapat, v.bidangId);
  if (peserta.length === 0) throw new AksiDitolakError("Tidak ada Peserta Wajib untuk jenis rapat dan bidang ini.", "jenisRapat");
  const patch = {
    jenisRapat: v.jenisRapat,
    judul: v.judul,
    mulai: v.mulai,
    selesai: v.selesai,
    lokasi: v.lokasi,
    tautan: v.tautan,
    agenda: v.agenda,
    bidangId: v.bidangId,
    wajibKuorum: mensyaratkanKuorum(v.jenisRapat),
  };
  const jadwalBerubah = sebelum.mulai.getTime() !== v.mulai.getTime() || sebelum.selesai?.getTime() !== v.selesai.getTime() || sebelum.lokasi !== v.lokasi || sebelum.tautan !== v.tautan;
  await withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    const lama = await r.pesertaIds(v.id);
    await r.update(v.id, patch);
    await r.setPeserta(v.id, peserta);
    // Presensi untuk anggota yang tidak lagi wajib dibiarkan (jejak Izin yang telah disetujui tidak dihapus).
    const rec = { ...sebelum, ...patch };
    await u.audit({ pelakuId: user.id, aksi: "rapat_diubah", entitas: "rapat", entitasId: v.id, sebelum: { ...sebelum, jumlahPeserta: lama.length }, sesudah: { ...rec, jumlahPeserta: peserta.length } });
    const semua = [...new Set([...lama, ...peserta])];
    await kirimNotifikasi(
      {
        userIds: await userIdsDariAnggota(semua),
        kategori: "rapat",
        judul: jadwalBerubah ? `Jadwal berubah: ${rec.judul}` : `Rapat diperbarui: ${rec.judul}`,
        isi: ringkasanWaktu(rec),
        tautan: `/anggota/kalender/${v.id}`,
      },
      { db: u.db, now },
    );
    await jadwalkanPengingatRapat(rec, peserta, { db: u.db }, now);
  });
}

/** Batalkan Rapat dengan alasan; seluruh Peserta_Wajib diberi tahu (Req 5.6). */
export async function batalkanRapat(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(batalkanRapatSchema, input);
  const repo = rapatRepo();
  const sebelum = await repo.get(v.id);
  if (!sebelum) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  await authorize(user, "rapat.kelola", scopeRapat(sebelum));
  if (sebelum.status !== "terjadwal") throw new AksiDitolakError("Hanya rapat yang masih terjadwal yang dapat dibatalkan.");
  await withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    await r.update(v.id, { status: "dibatalkan", sesiPresensiBuka: false });
    await u.audit({ pelakuId: user.id, aksi: "rapat_dibatalkan", entitas: "rapat", entitasId: v.id, sebelum: { status: sebelum.status }, sesudah: { status: "dibatalkan", alasan: v.alasan } });
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota(await r.pesertaIds(v.id)), kategori: "rapat", judul: `Rapat dibatalkan: ${sebelum.judul}`, isi: v.alasan, tautan: `/anggota/kalender/${v.id}` },
      { db: u.db, now },
    );
  });
}

/* ---------------- Sesi presensi ---------------- */

async function muatRapatSesi(user: Actor, rapatId: string): Promise<RapatRecord> {
  const r = await rapatRepo().get(rapatId);
  if (!r) {
    await authorize(user, "presensi.sesi", { bidangId: null });
    throw new TidakDitemukanError("Rapat tidak ditemukan.");
  }
  await authorize(user, "presensi.sesi", scopeRapat(r));
  return r;
}

/** Buka sesi presensi: Kode_Presensi mulai ditampilkan dan berganti tiap 60 detik (Req 6.1). */
export async function bukaSesi(user: Actor, input: unknown) {
  const { rapatId } = parseInput(rapatIdSchema, input);
  const r = await muatRapatSesi(user, rapatId);
  if (r.status === "dibatalkan") throw new AksiDitolakError("Rapat ini sudah dibatalkan.");
  if (r.status === "selesai") throw new AksiDitolakError("Sesi presensi rapat ini sudah ditutup.");
  if (r.sesiPresensiBuka) return;
  await withTransaction(async (u) => {
    await rapatRepo(u.db).update(rapatId, { sesiPresensiBuka: true });
    await u.audit({ pelakuId: user.id, aksi: "sesi_presensi_dibuka", entitas: "rapat", entitasId: rapatId, sebelum: { sesiPresensiBuka: false }, sesudah: { sesiPresensiBuka: true } });
  });
}

/** Tutup sesi: Peserta_Wajib tanpa status menjadi Alpa; jumlah status = jumlah Peserta_Wajib (Req 6.7, 8.3). */
export async function tutupSesi(user: Actor, input: unknown) {
  const { rapatId } = parseInput(rapatIdSchema, input);
  const r = await muatRapatSesi(user, rapatId);
  if (r.status === "selesai") throw new AksiDitolakError("Sesi presensi rapat ini sudah ditutup.");
  if (r.status === "dibatalkan") throw new AksiDitolakError("Rapat ini sudah dibatalkan.");
  if (!r.sesiPresensiBuka) throw new AksiDitolakError("Sesi presensi belum dibuka.");
  return withTransaction(async (u) => {
    const repo = rapatRepo(u.db);
    const [peserta, catatan] = await Promise.all([repo.pesertaIds(rapatId), repo.presensiRapat(rapatId)]);
    const hasil = tutupSesiDomain(
      rapatId,
      peserta,
      catatan.map((p) => ({ rapatId: p.rapatId, anggotaId: p.anggotaId, status: p.status, waktuPresensi: p.waktuPresensi })),
    );
    await repo.sisipkanPresensi(hasil.alpa.map((anggotaId) => ({ rapatId, anggotaId, status: "Alpa" as const, waktuPresensi: null, dikoreksiOleh: null, alasanKoreksi: null })));
    await repo.update(rapatId, { status: "selesai", sesiPresensiBuka: false });
    const rekap = hitungKuorum(rapatId, peserta, hasil.catatan);
    await u.audit({ pelakuId: user.id, aksi: "sesi_presensi_ditutup", entitas: "rapat", entitasId: rapatId, sebelum: { status: r.status }, sesudah: { status: "selesai", alpaBaru: hasil.alpa.length, rekap } });
    // Izin yang masih menunggu saat sesi ditutup tetap dapat diputuskan manual (Req 7.5).
    return { alpa: hasil.alpa.length, rekap };
  });
}

export interface StatusSesi {
  rapat: { id: string; judul: string; jenisRapat: JenisRapat; mulai: string; status: StatusRapat };
  sesi: FaseSesi;
  kode: { tokenQr: string; kode: string; berlakuMulai: string; berlakuSampai: string } | null;
  rekap: RekapKuorum;
  wajibKuorum: boolean;
  /** Presensi terbaru (paling baru dulu) untuk layar penyelenggara. */
  terbaru: { anggotaId: string; nama: string; status: StatusPresensi; waktu: string | null }[];
  /** Waktu server (ms) agar hitung mundur klien tidak bergantung jam perangkat. */
  waktuServer: number;
}

function ringkasKode(k: KodePresensi) {
  return { tokenQr: k.tokenQr, kode: k.kode, berlakuMulai: k.berlakuMulai.toISOString(), berlakuSampai: k.berlakuSampai.toISOString() };
}

/** Status sesi + Kode_Presensi berlaku + hitungan real-time; dipoll layar penyelenggara tiap 3–5 detik (Req 8.1). */
export async function statusSesi(user: Actor, rapatId: string, now = new Date()): Promise<StatusSesi> {
  const r = await muatRapatSesi(user, rapatId);
  const repo = rapatRepo();
  const [pesertaIds, presensi, anggota] = await Promise.all([repo.pesertaIds(rapatId), repo.presensiRapat(rapatId), petaAnggota()]);
  const rekap = hitungKuorum(
    rapatId,
    pesertaIds,
    presensi.map((p) => ({ rapatId: p.rapatId, anggotaId: p.anggotaId, status: p.status, waktuPresensi: p.waktuPresensi })),
  );
  const sesi = faseSesi(r);
  const terbaru = presensi
    .filter((p): p is PresensiRecord & { waktuPresensi: Date } => p.waktuPresensi !== null)
    .sort((a, b) => b.waktuPresensi.getTime() - a.waktuPresensi.getTime())
    .slice(0, 6)
    .map((p) => ({ anggotaId: p.anggotaId, nama: anggota.get(p.anggotaId)?.nama ?? "Anggota", status: p.status, waktu: p.waktuPresensi.toISOString() }));
  return {
    rapat: { id: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai.toISOString(), status: r.status },
    sesi,
    kode: sesi === "terbuka" ? ringkasKode(buatKodePresensi(r.id, now, presensiSecret())) : null,
    rekap,
    wajibKuorum: r.wajibKuorum,
    terbaru,
    waktuServer: now.getTime(),
  };
}

/** Pilihan formulir rapat: jenis dan bidang yang boleh dijadwalkan pengguna (Kepala_Bidang hanya bidangnya). */
export async function opsiFormRapat(user: Actor) {
  await authorize(user, "rapat.kelola");
  const penuh = user.assignments.some((a) => grantFor("rapat.kelola", a.role) === "all");
  const bidangSaya = new Set(user.assignments.filter((a) => grantFor("rapat.kelola", a.role) === "bidang" && a.bidangId).map((a) => a.bidangId!));
  const org = organisasiRepo();
  const aktif = await org.periodeAktif();
  const semua = aktif ? await org.listBidang(aktif.id) : [];
  const jenisBoleh: readonly JenisRapat[] = penuh ? JENIS_RAPAT : ["Rapat_Bidang", "Rapat_Reka_Kerja", "Rapat_Evaluasi_Reka_Kerja"];
  return { jenisBoleh, bidang: semua.filter((b) => penuh || bidangSaya.has(b.id)).map((b) => ({ id: b.id, nama: b.nama })) };
}

/** Rapat dan Peserta_Wajib untuk formulir ubah (hanya yang berwenang). */
export async function rapatUntukUbah(user: Actor, id: string) {
  const r = await rapatRepo().get(id);
  if (!r) {
    await authorize(user, "rapat.kelola", { bidangId: null });
    throw new TidakDitemukanError("Rapat tidak ditemukan.");
  }
  await authorize(user, "rapat.kelola", scopeRapat(r));
  return r;
}
