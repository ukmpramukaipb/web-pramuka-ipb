/**
 * Service Modul Anggota (tugas 10): buku induk, jenjang, SKU/SKK, daftar ulang, alumni,
 * surat peringatan, impor/ekspor CSV, dan unduh data pribadi.
 *
 * Pola setiap aksi tulis: `authorize()` (penolakan → Log_Audit + ForbiddenError) → `parseInput()`
 * (Zod) → aturan bisnis → `withTransaction()` berisi repositori + `u.audit()` + notifikasi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import { grantFor } from "@/lib/authz/permissions";
import type { SessionUser } from "@/lib/authz/types";
import { exportAnggotaCSV, importAnggotaCSV, type RowError } from "@/lib/domain/csv";
import { BUTIR_SKU, kolomPelantikan, LABEL_JENJANG, labelMasaJenjang, type LabelMasa } from "@/lib/domain/jenjang";
import { kirimNotifikasi } from "@/lib/notif";
import type { DataAnggota, Jenjang, Racana, StatusAnggota } from "@/lib/validation/anggota";
import { HEADER_ANGGOTA } from "@/lib/validation/anggota";
import { LABEL_AGAMA, LABEL_GOLONGAN_DARAH, PESAN_DATA_DIRI } from "@/lib/validation/anggota-data-diri";
import {
  akhiriKeanggotaanSchema,
  anggotaBaruSchema,
  daftarUlangSchema,
  imporCsvSchema,
  perbaruiDataDiriSchema,
  sahkanButirSchema,
  suratPeringatanSchema,
  ubahAnggotaSchema,
  ubahJenjangSchema,
} from "@/lib/validation/anggota-form";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import { type BidangRecord, hariIni, peranBerlaku, type PeriodeRecord } from "../organisasi/types";
import { withTransaction } from "../tx";
import { aktivitasAnggota } from "./aktivitas";
import { bolehBuatAkunAnggota, jumlahTanpaAkun } from "./akun";
import { type Kelengkapan, kelengkapanDataDiri } from "./kelengkapan";
import { bolehLihatKesehatan, FIELD_DATA_DIRI, FIELD_KESEHATAN, type FieldDataDiri, samarkanAudit, samarkanPasanganAudit, tanpaDataDiri, tanpaKesehatan } from "./privasi";
import { anggotaRepo } from "./repo";
import type { AnggotaBaru, AnggotaFilter, AnggotaRecord, PratinjauImpor } from "./types";

export * from "./types";
export { type Kelengkapan, kelengkapanDataDiri } from "./kelengkapan";

type Actor = SessionUser;

export const PAGE_SIZE = 15;

/* ---------------- Cakupan & bantuan ---------------- */

/** Cakupan baca buku induk: null = semua; selain itu dibatasi Bidang yang dipimpin dan/atau diri sendiri (Req 2.6). */
export function cakupanBaca(user: Actor): AnggotaFilter["cakupan"] {
  const bidangIds: string[] = [];
  const anggotaIds: string[] = [];
  for (const a of user.assignments) {
    const g = grantFor("anggota.baca", a.role);
    if (g === "all") return null;
    if (g === "bidang" && a.bidangId) bidangIds.push(a.bidangId);
    if (g === "self" && user.anggotaId) anggotaIds.push(user.anggotaId);
  }
  return { bidangIds, anggotaIds };
}

/** Hak tulis penuh (Sekretaris): `anggota.tulis` tanpa terikat data diri. */
export function bolehTulisPenuh(user: Actor): boolean {
  return can(user, "anggota.tulis", { anggotaId: null });
}

const SCOPE_PENUH = { anggotaId: null } as const;

async function petaBidang(): Promise<Map<string, BidangRecord>> {
  const repo = organisasiRepo();
  const periode = await repo.listPeriode();
  const out = new Map<string, BidangRecord>();
  for (const p of periode) for (const b of await repo.listBidang(p.id)) out.set(b.id, b);
  return out;
}

async function petaNamaAkun(): Promise<Map<string, string>> {
  return new Map((await organisasiRepo().listAkun()).map((a) => [a.id, a.nama]));
}

export function tanggalPelantikanSaatIni(a: Pick<AnggotaRecord, "jenjang" | "tglPelantikanTamu" | "tglPelantikanCalon" | "tglPelantikanPandega">): string | null {
  return a[kolomPelantikan(a.jenjang)];
}

export interface AnggotaRingkas extends AnggotaRecord {
  bidangNama: string | null;
  labelMasa: LabelMasa | null;
  sudahDaftarUlang: boolean;
}

function ringkas(a: AnggotaRecord, bidang: Map<string, BidangRecord>, aktif: PeriodeRecord | null, today: string): AnggotaRingkas {
  return {
    ...a,
    bidangNama: a.bidangId ? (bidang.get(a.bidangId)?.nama ?? null) : null,
    labelMasa: a.status === "aktif" || a.status === "nonaktif" ? labelMasaJenjang(a.jenjang, tanggalPelantikanSaatIni(a), today) : null,
    sudahDaftarUlang: aktif !== null && a.daftarUlangPeriodeId === aktif.id,
  };
}

/* ---------------- Pembacaan ---------------- */

export interface ParamDaftar {
  q?: string;
  racana?: string;
  jenjang?: string;
  status?: string;
  bidangId?: string;
  daftarUlang?: string;
  page?: number;
}

const RACANA_OK = ["stk", "ipk"] as const;
const JENJANG_OK = ["tamu", "calon_pandega", "pandega"] as const;
const STATUS_OK = ["pendaftar", "aktif", "nonaktif", "alumni"] as const;
const pilih = <T extends string>(nilai: string | undefined, opsi: readonly T[]): T | undefined => (opsi as readonly string[]).includes(nilai ?? "") ? (nilai as T) : undefined;

/**
 * Daftar Anggota terpaginasi dengan cakupan Peran. `statusBawaan` dipakai bila filter status kosong
 * (buku induk: aktif + nonaktif; halaman alumni: alumni).
 */
export async function daftarAnggota(user: Actor, p: ParamDaftar, statusBawaan: readonly StatusAnggota[] = ["aktif", "nonaktif"]) {
  await authorize(user, "anggota.baca");
  const repo = anggotaRepo();
  const [aktif, bidang] = await Promise.all([organisasiRepo().periodeAktif(), petaBidang()]);
  const status = pilih(p.status, STATUS_OK);
  const filter: AnggotaFilter = {
    q: p.q?.trim().slice(0, 80) || undefined,
    racana: pilih(p.racana, RACANA_OK) as Racana | undefined,
    jenjang: pilih(p.jenjang, JENJANG_OK) as Jenjang | undefined,
    status: status ? [status] : statusBawaan,
    bidangId: p.bidangId && bidang.has(p.bidangId) ? p.bidangId : undefined,
    cakupan: cakupanBaca(user),
    daftarUlang: aktif && (p.daftarUlang === "sudah" || p.daftarUlang === "belum") ? { periodeId: aktif.id, sudah: p.daftarUlang === "sudah" } : undefined,
  };
  const page = Math.max(1, Math.floor(p.page ?? 1));
  const { rows, total } = await repo.list(filter, { page, pageSize: PAGE_SIZE });
  const today = hariIni();
  const bidangAktif = aktif ? [...bidang.values()].filter((b) => b.periodeId === aktif.id) : [];
  const adaFilter = Boolean(filter.q || filter.racana || filter.jenjang || status || filter.bidangId || filter.daftarUlang);
  return {
    // Daftar tidak memuat data diri tambahan (privasi.ts); cukup ringkasan kelengkapannya.
    rows: rows.map((a) => ({ ...ringkas(tanpaDataDiri(a), bidang, aktif, today), kelengkapan: kelengkapanDataDiri(a) })),
    total,
    page,
    pageSize: PAGE_SIZE,
    adaFilter,
    periodeAktif: aktif,
    bidangAktif,
    bolehTulis: bolehTulisPenuh(user),
    bolehCsv: can(user, "anggota.csv"),
    /** Jumlah Anggota aktif/nonaktif tanpa akun; null bila pengguna tidak boleh membuat akun. */
    tanpaAkun: bolehBuatAkunAnggota(user) ? await jumlahTanpaAkun() : null,
  };
}

export async function detailAnggota(user: Actor, id: string) {
  const repo = anggotaRepo();
  const a = await repo.get(id);
  // Cek izin baca dengan scope data sebelum menyatakan ada/tidaknya (gagal tertutup).
  await authorize(user, "anggota.baca", { bidangId: a?.bidangId ?? null, anggotaId: a?.id ?? null });
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  const [aktif, bidang, akun, riwayat, progres, sp] = await Promise.all([
    organisasiRepo().periodeAktif(),
    petaBidang(),
    petaNamaAkun(),
    repo.riwayat(id),
    repo.progres([id]),
    repo.suratPeringatan(id),
  ]);
  const bidangAktif = aktif ? [...bidang.values()].filter((b) => b.periodeId === aktif.id) : [];
  // Data pribadi ikut tampil bagi pembaca detail; data kesehatan hanya bagi izin `anggota.kesehatan` (privasi.ts).
  const kesehatan = bolehLihatKesehatan(user, a.id);
  return {
    anggota: ringkas(kesehatan ? a : tanpaKesehatan(a), bidang, aktif, hariIni()),
    kelengkapan: kelengkapanDataDiri(a),
    periodeAktif: aktif,
    bidangAktif,
    riwayat: riwayat.map((r) => ({ ...r, olehNama: r.diubahOleh ? (akun.get(r.diubahOleh) ?? null) : null })),
    progres,
    suratPeringatan: sp.map((s) => ({ ...s, olehNama: akun.get(s.olehId) ?? null })),
    boleh: {
      tulis: bolehTulisPenuh(user),
      sku: can(user, "anggota.sku"),
      peringatan: can(user, "anggota.peringatan"),
      buatAkun: bolehBuatAkunAnggota(user),
      kesehatan,
    },
  };
}

export async function ringkasanJenjang(user: Actor) {
  await authorize(user, "anggota.baca");
  const repo = anggotaRepo();
  const [aktif, bidang] = await Promise.all([organisasiRepo().periodeAktif(), petaBidang()]);
  const today = hariIni();
  const cakupan = cakupanBaca(user);
  const semua = (await repo.listAll({ status: ["aktif", "nonaktif"], cakupan })).map((a) => ringkas(tanpaDataDiri(a), bidang, aktif, today));
  const per: Record<Jenjang, number> = { tamu: 0, calon_pandega: 0, pandega: 0 };
  for (const a of semua) per[a.jenjang]++;
  const akun = await petaNamaAkun();
  const nama = new Map(semua.map((a) => [a.id, a.nama]));
  const riwayat = await repo.riwayatTerbaru(10, cakupan ? semua.map((a) => a.id) : undefined);
  return {
    per,
    melewati: semua.filter((a) => a.labelMasa !== null),
    riwayat: riwayat.map((r) => ({ ...r, anggotaNama: nama.get(r.anggotaId) ?? "Anggota", olehNama: r.diubahOleh ? (akun.get(r.diubahOleh) ?? null) : null })),
  };
}

export async function ringkasanSkuSkk(user: Actor, p: ParamDaftar) {
  const daftar = await daftarAnggota(user, p);
  const progres = await anggotaRepo().progres(daftar.rows.map((r) => r.id));
  return {
    ...daftar,
    progres: Object.fromEntries(
      daftar.rows.map((r) => {
        const milik = progres.filter((x) => x.anggotaId === r.id && x.tanggalSah);
        const terakhir = milik.map((x) => x.tanggalSah!).sort().at(-1) ?? null;
        return [r.id, { sku: milik.filter((x) => x.jenis === "sku").length, skk: milik.filter((x) => x.jenis === "skk").length, terakhir }];
      }),
    ) as Record<string, { sku: number; skk: number; terakhir: string | null }>,
  };
}

export async function ringkasanDaftarUlang(user: Actor, p: ParamDaftar) {
  const daftar = await daftarAnggota(user, p, ["aktif", "nonaktif"]);
  const aktif = daftar.periodeAktif;
  const semua = await anggotaRepo().listAll({ status: ["aktif", "nonaktif"], cakupan: cakupanBaca(user) });
  const sudah = aktif ? semua.filter((a) => a.daftarUlangPeriodeId === aktif.id).length : 0;
  return { ...daftar, jumlah: { total: semua.length, sudah, belum: semua.length - sudah } };
}

export async function daftarSuratPeringatan(user: Actor) {
  await authorize(user, "anggota.baca");
  const repo = anggotaRepo();
  const cakupan = cakupanBaca(user);
  const [sp, akun, anggotaList] = await Promise.all([repo.suratPeringatan(), petaNamaAkun(), repo.listAll({ status: ["aktif", "nonaktif"], cakupan })]);
  const nama = new Map(anggotaList.map((a) => [a.id, a.nama]));
  return {
    surat: sp.filter((s) => nama.has(s.anggotaId)).map((s) => ({ ...s, anggotaNama: nama.get(s.anggotaId)!, olehNama: akun.get(s.olehId) ?? null })),
    calon: anggotaList.map((a) => ({ id: a.id, nama: a.nama, nim: a.nim, jumlahSp: sp.filter((s) => s.anggotaId === a.id).length })),
    bolehTerbitkan: can(user, "anggota.peringatan"),
  };
}

/** Profil Anggota milik pengguna (Portal Anggota). */
export async function profilSaya(user: Actor) {
  if (!user.anggotaId) return null;
  await authorize(user, "anggota.baca", { anggotaId: user.anggotaId });
  const a = await anggotaRepo().get(user.anggotaId);
  if (!a) return null;
  const [aktif, bidang] = await Promise.all([organisasiRepo().periodeAktif(), petaBidang()]);
  return { anggota: ringkas(a, bidang, aktif, hariIni()), kelengkapan: kelengkapanDataDiri(a), periodeAktif: aktif };
}

/** Ringkasan kelengkapan data diri untuk spanduk Beranda Anggota; null bila akun belum tertaut atau bukan anggota aktif. */
export async function kelengkapanSaya(user: Actor): Promise<Kelengkapan | null> {
  if (!user.anggotaId) return null;
  await authorize(user, "anggota.baca", { anggotaId: user.anggotaId });
  const a = await anggotaRepo().get(user.anggotaId);
  if (!a || a.status === "alumni") return null;
  return kelengkapanDataDiri(a);
}

export async function progresSaya(user: Actor) {
  if (!user.anggotaId) return null;
  await authorize(user, "anggota.baca", { anggotaId: user.anggotaId });
  const a = await anggotaRepo().get(user.anggotaId);
  if (!a) return null;
  return { anggota: a, progres: await anggotaRepo().progres([a.id]) };
}

/* ---------------- Tulis: buku induk & jenjang ---------------- */

export async function tambahAnggota(user: Actor, input: unknown) {
  await authorize(user, "anggota.tulis", SCOPE_PENUH);
  const v = parseInput(anggotaBaruSchema, input);
  const repo = anggotaRepo();
  if (v.nim && (await repo.findByNims([v.nim])).length > 0) throw new AksiDitolakError("NIM sudah terdaftar — gunakan NIM lain atau buka data anggota tersebut.", "nim");
  if (v.bidangId && !(await organisasiRepo().getBidang(v.bidangId))) throw new AksiDitolakError("Bidang tidak ditemukan.", "bidangId");
  const tanggal = v.tanggalPelantikan ?? hariIni();
  const baru: AnggotaBaru = {
    userId: null,
    nama: v.nama,
    nim: v.nim,
    jenisKelamin: v.jenisKelamin,
    racana: v.racana,
    fakultas: v.fakultas,
    angkatan: v.angkatan,
    kontak: v.kontak,
    email: v.email,
    jenjang: v.jenjang,
    tglPelantikanTamu: null,
    tglPelantikanCalon: null,
    tglPelantikanPandega: null,
    bidangId: v.bidangId,
    status: v.status,
    alasanBerakhir: null,
    daftarUlangPeriodeId: null,
    ...patchDataDiri(v, can(user, "anggota.kesehatan", SCOPE_PENUH)),
  };
  baru[kolomPelantikan(v.jenjang)] = v.status === "pendaftar" ? null : tanggal;
  if (FIELD_DATA_DIRI.some((k) => baru[k] != null)) baru.dataDiriDiperbaruiPada = new Date();
  return withTransaction(async (u) => {
    const r = anggotaRepo(u.db);
    const rec = await r.insert(baru);
    if (v.status !== "pendaftar") await r.insertRiwayat({ anggotaId: rec.id, jenjangLama: null, jenjangBaru: v.jenjang, tanggal, diubahOleh: user.id });
    await u.audit({ pelakuId: user.id, aksi: "anggota_dibuat", entitas: "anggota", entitasId: rec.id, sesudah: samarkanAudit(rec) });
    return rec;
  });
}

/** Kolom yang dihitung sebagai "data diri" (mengisi `dataDiriDiperbaruiPada` saat berubah). */
const KOLOM_DATA_DIRI = ["nim", "fakultas", "angkatan", "kontak", ...FIELD_DATA_DIRI] as const satisfies readonly (keyof AnggotaBaru)[];

/** Kolom data diri tambahan yang dikirim formulir (`undefined` = tidak dikirim); data kesehatan hanya bila berizin. */
function patchDataDiri(v: Partial<Record<FieldDataDiri, unknown>>, kesehatan: boolean): Partial<AnggotaBaru> {
  const out: Record<string, unknown> = {};
  for (const k of FIELD_DATA_DIRI) {
    if (!kesehatan && (FIELD_KESEHATAN as readonly string[]).includes(k)) continue;
    if (v[k] !== undefined) out[k] = v[k];
  }
  return out as Partial<AnggotaBaru>;
}

/** Kunci `patch` yang nilainya berbeda dari rekaman `sebelum` (kosong dan tidak diisi dianggap sama). */
function kolomBerubah(sebelum: AnggotaRecord, patch: Partial<AnggotaBaru>): (keyof AnggotaBaru)[] {
  const lama = sebelum as unknown as Record<string, unknown>;
  return (Object.keys(patch) as (keyof AnggotaBaru)[]).filter((k) => patch[k] !== undefined && (lama[k] ?? null) !== (patch[k] ?? null));
}

function ambil<T extends object>(obj: T, kunci: readonly PropertyKey[]): Record<string, unknown> {
  const o = obj as Record<PropertyKey, unknown>;
  return Object.fromEntries(kunci.map((k) => [k, o[k] ?? null]));
}

export async function ubahAnggota(user: Actor, input: unknown) {
  const v = parseInput(ubahAnggotaSchema, input);
  await authorize(user, "anggota.tulis", { anggotaId: v.id });
  const repo = anggotaRepo();
  const sebelum = await repo.get(v.id);
  if (!sebelum) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (sebelum.status === "alumni") throw new AksiDitolakError("Data alumni tidak dapat diubah dari buku induk.");
  // Tanpa hak penuh (Anggota mengubah data diri), hanya kontak dan email yang boleh berubah.
  const patch: Partial<AnggotaBaru> = bolehTulisPenuh(user)
    ? {
        nama: v.nama,
        nim: v.nim,
        jenisKelamin: v.jenisKelamin,
        racana: v.racana,
        fakultas: v.fakultas,
        angkatan: v.angkatan,
        kontak: v.kontak,
        email: v.email,
        bidangId: v.bidangId,
        status: v.status,
        ...patchDataDiri(v, bolehLihatKesehatan(user, v.id)),
      }
    : { kontak: v.kontak, email: v.email };
  if (patch.nim && patch.nim !== sebelum.nim) {
    const dup = await repo.findByNims([patch.nim]);
    if (dup.some((d) => d.id !== v.id)) throw new AksiDitolakError("NIM sudah terdaftar — gunakan NIM lain atau buka data anggota tersebut.", "nim");
  }
  if (patch.bidangId && !(await organisasiRepo().getBidang(patch.bidangId))) throw new AksiDitolakError("Bidang tidak ditemukan.", "bidangId");
  const berubah = kolomBerubah(sebelum, patch);
  if (berubah.some((k) => (KOLOM_DATA_DIRI as readonly string[]).includes(k))) patch.dataDiriDiperbaruiPada = new Date();
  const [auditSebelum, auditSesudah] = samarkanPasanganAudit(sebelum, { ...sebelum, ...patch });
  await withTransaction(async (u) => {
    await anggotaRepo(u.db).update(v.id, patch);
    await u.audit({ pelakuId: user.id, aksi: "anggota_diubah", entitas: "anggota", entitasId: v.id, sebelum: auditSebelum, sesudah: auditSesudah });
  });
}

/**
 * "Lengkapi data diri" oleh Anggota sendiri (Portal Anggota → Profil). Hanya menyentuh rekaman buku induk yang tertaut
 * ke akun pengguna (`user.anggotaId`); id dari luar tidak pernah dibaca. Kolom yang boleh diubah dibatasi
 * `perbaruiDataDiriSchema`: fakultas, angkatan, nomor WhatsApp, data diri tambahan, dan NIM selama NIM masih kosong.
 * Nama, email, jenis kelamin/racana, jenjang, status, dan Bidang tetap diurus Sekretaris.
 */
export async function perbaruiDataDiri(user: Actor, input: unknown): Promise<{ berubah: string[]; kelengkapan: Kelengkapan }> {
  if (!user.anggotaId) throw new TidakDitemukanError("Akun Anda belum tertaut ke buku induk. Hubungi Sekretaris.");
  const anggotaId = user.anggotaId;
  await authorize(user, "anggota.tulis", { anggotaId });
  const v = parseInput(perbaruiDataDiriSchema, input);
  const repo = anggotaRepo();
  const sebelum = await repo.get(anggotaId);
  if (!sebelum) throw new TidakDitemukanError("Profil Anggota tidak ditemukan. Hubungi Sekretaris.");
  if (sebelum.status === "alumni") throw new AksiDitolakError("Data alumni tidak dapat diubah. Hubungi Sekretaris.");

  const patch: Partial<AnggotaBaru> = { fakultas: v.fakultas, angkatan: v.angkatan, kontak: v.kontak, ...patchDataDiri(v, true) };
  // NIM hanya boleh diisi sendiri selama masih kosong; setelah itu terkunci (perbaikan lewat Sekretaris).
  if (v.nim) {
    if (sebelum.nim) {
      if (v.nim !== sebelum.nim.toUpperCase()) throw new AksiDitolakError(PESAN_DATA_DIRI.nimTerkunci, "nim");
    } else {
      const dup = await repo.findByNims([v.nim]);
      if (dup.some((d) => d.id !== anggotaId)) throw new AksiDitolakError(PESAN_DATA_DIRI.nimDipakai, "nim");
      patch.nim = v.nim;
    }
  }

  const berubah = kolomBerubah(sebelum, patch);
  const sesudah = { ...sebelum, ...patch };
  if (berubah.length === 0) return { berubah: [], kelengkapan: kelengkapanDataDiri(sesudah) };
  const [auditSebelum, auditSesudah] = samarkanPasanganAudit(ambil(sebelum, berubah), ambil(patch, berubah));
  await withTransaction(async (u) => {
    await anggotaRepo(u.db).update(anggotaId, { ...ambil(patch, berubah), dataDiriDiperbaruiPada: new Date() } as Partial<AnggotaBaru>);
    await u.audit({ pelakuId: user.id, aksi: "data_diri_diperbarui", entitas: "anggota", entitasId: anggotaId, sebelum: auditSebelum, sesudah: auditSesudah });
  });
  return { berubah, kelengkapan: kelengkapanDataDiri(sesudah) };
}

/** Ubah jenjang (Req 3.2): mencatat jenjang lama, baru, tanggal, dan pengubah. */
export async function ubahJenjang(user: Actor, input: unknown) {
  await authorize(user, "anggota.tulis", SCOPE_PENUH);
  const v = parseInput(ubahJenjangSchema, input);
  if (v.tanggal > hariIni()) throw new AksiDitolakError("Tanggal pelantikan tidak boleh di masa depan.", "tanggal");
  const sebelum = await anggotaRepo().get(v.anggotaId);
  if (!sebelum) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (sebelum.status === "alumni" || sebelum.status === "pendaftar") throw new AksiDitolakError("Jenjang hanya dapat diubah untuk Anggota aktif atau nonaktif.");
  if (sebelum.jenjang === v.jenjangBaru) throw new AksiDitolakError(`Anggota sudah berjenjang ${LABEL_JENJANG[v.jenjangBaru]}.`, "jenjangBaru");
  const patch: Partial<AnggotaBaru> = { jenjang: v.jenjangBaru };
  patch[kolomPelantikan(v.jenjangBaru)] = v.tanggal;
  await withTransaction(async (u) => {
    const r = anggotaRepo(u.db);
    await r.update(v.anggotaId, patch);
    const riwayat = await r.insertRiwayat({ anggotaId: v.anggotaId, jenjangLama: sebelum.jenjang, jenjangBaru: v.jenjangBaru, tanggal: v.tanggal, diubahOleh: user.id });
    await u.audit({ pelakuId: user.id, aksi: "jenjang_diubah", entitas: "anggota", entitasId: v.anggotaId, sebelum: { jenjang: sebelum.jenjang }, sesudah: { jenjang: v.jenjangBaru, tanggal: v.tanggal, riwayatId: riwayat.id } });
    if (sebelum.userId) {
      await kirimNotifikasi(
        { userIds: [sebelum.userId], kategori: "sistem", judul: `Selamat! Jenjang Anda kini ${LABEL_JENJANG[v.jenjangBaru]}`, isi: `Dicatat per ${v.tanggal}.`, tautan: "/anggota/profil" },
        { db: u.db },
      );
    }
  });
}

/* ---------------- SKU/SKK, daftar ulang, alumni ---------------- */

/** Judul notifikasi pendek (juga subjek email): butir SKU disebut nomornya, teks lengkapnya di isi. */
function judulPengesahan(jenis: "sku" | "skk", butir: string): string {
  if (jenis === "skk") return `SKK disahkan: ${butir}`;
  const nomor = BUTIR_SKU.indexOf(butir) + 1;
  return nomor > 0 ? `SKU butir ${nomor} disahkan` : "SKU disahkan";
}
export async function sahkanButir(user: Actor, input: unknown) {
  await authorize(user, "anggota.sku");
  const v = parseInput(sahkanButirSchema, input);
  if (v.tanggalSah > hariIni()) throw new AksiDitolakError("Tanggal pengesahan tidak boleh di masa depan.", "tanggalSah");
  const a = await anggotaRepo().get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  const sebelum = (await anggotaRepo().progres([a.id])).find((p) => p.jenis === v.jenis && p.butir === v.butir) ?? null;
  if (sebelum?.tanggalSah) throw new AksiDitolakError(`Butir ini sudah disahkan pada ${sebelum.tanggalSah}.`, "butir");
  await withTransaction(async (u) => {
    const rec = await anggotaRepo(u.db).sahkanButir({ anggotaId: a.id, jenis: v.jenis, butir: v.butir, tanggalSah: v.tanggalSah, disahkanOleh: user.id });
    await u.audit({ pelakuId: user.id, aksi: "sku_skk_disahkan", entitas: "progres_sku_skk", entitasId: rec.id, sebelum, sesudah: rec });
    if (a.userId) {
      await kirimNotifikasi(
        { userIds: [a.userId], kategori: "sistem", judul: judulPengesahan(v.jenis, v.butir), isi: v.butir, tautan: "/anggota/sku-skk" },
        { db: u.db },
      );
    }
  });
}

/** Catat daftar ulang Periode aktif (Req 3.5) — oleh Sekretaris atau Anggota sendiri. */
export async function catatDaftarUlang(user: Actor, input: unknown) {
  const v = parseInput(daftarUlangSchema, input);
  await authorize(user, "anggota.tulis", { anggotaId: v.anggotaId });
  const [a, aktif] = await Promise.all([anggotaRepo().get(v.anggotaId), organisasiRepo().periodeAktif()]);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (!aktif) throw new AksiDitolakError("Belum ada Periode aktif; daftar ulang belum dibuka.");
  if (a.status !== "aktif" && a.status !== "nonaktif") throw new AksiDitolakError("Daftar ulang hanya untuk Anggota aktif atau nonaktif.");
  if (a.daftarUlangPeriodeId === aktif.id) throw new AksiDitolakError(`Daftar ulang Periode ${aktif.nama} sudah tercatat.`);
  await withTransaction(async (u) => {
    await anggotaRepo(u.db).update(a.id, { daftarUlangPeriodeId: aktif.id });
    await u.audit({ pelakuId: user.id, aksi: "daftar_ulang", entitas: "anggota", entitasId: a.id, sebelum: { daftarUlangPeriodeId: a.daftarUlangPeriodeId }, sesudah: { daftarUlangPeriodeId: aktif.id } });
  });
  return aktif;
}

/** Akhiri keanggotaan → basis data alumni dengan alasan (Req 3.6); Peran akun tertaut ikut diakhiri. */
export async function akhiriKeanggotaan(user: Actor, input: unknown) {
  await authorize(user, "anggota.tulis", SCOPE_PENUH);
  const v = parseInput(akhiriKeanggotaanSchema, input);
  const a = await anggotaRepo().get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (a.status === "alumni") throw new AksiDitolakError("Anggota sudah tercatat sebagai alumni.");
  const today = hariIni();
  const peran = a.userId ? (await organisasiRepo().listPeran(a.userId)).filter((p) => peranBerlaku(p, today) && p.role !== "Pembina") : [];
  await withTransaction(async (u) => {
    await anggotaRepo(u.db).update(a.id, { status: "alumni", alasanBerakhir: v.alasan, bidangId: null });
    const org = organisasiRepo(u.db);
    for (const p of peran) {
      await org.akhiriPeran(p.id, today);
      await u.audit({ pelakuId: user.id, aksi: "peran_dicabut", entitas: "peran_assignment", entitasId: p.id, sebelum: p, sesudah: { ...p, selesai: today } });
    }
    await u.audit({ pelakuId: user.id, aksi: "anggota_jadi_alumni", entitas: "anggota", entitasId: a.id, sebelum: { status: a.status, bidangId: a.bidangId }, sesudah: { status: "alumni", alasanBerakhir: v.alasan, bidangId: null } });
  });
}

/* ---------------- Surat peringatan ---------------- */

/**
 * Terbitkan surat peringatan bernomor urut per Anggota (Req 13.6). Surat ketiga otomatis membuat
 * rekomendasi pemberhentian di daftar Persetujuan Pembina dan memberi tahu Pembina.
 */
export async function terbitkanSuratPeringatan(user: Actor, input: unknown) {
  await authorize(user, "anggota.peringatan");
  const v = parseInput(suratPeringatanSchema, input);
  if (v.tanggal > hariIni()) throw new AksiDitolakError("Tanggal surat tidak boleh di masa depan.", "tanggal");
  const repo = anggotaRepo();
  const a = await repo.get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (a.status !== "aktif" && a.status !== "nonaktif") throw new AksiDitolakError("Surat peringatan hanya untuk Anggota aktif atau nonaktif.", "anggotaId");
  const sebelumnya = await repo.suratPeringatan(a.id);
  const nomorUrut = Math.max(0, ...sebelumnya.map((s) => s.nomorUrut)) + 1;
  const org = organisasiRepo();
  const today = hariIni();
  const pembinaIds = nomorUrut === 3 ? [...new Set((await org.listPeran()).filter((p) => (p.role === "Pembina" || p.role === "Ketua_DR") && peranBerlaku(p, today)).map((p) => p.userId))] : [];

  return withTransaction(async (u) => {
    const r = anggotaRepo(u.db);
    const sp = await r.insertSuratPeringatan({ anggotaId: a.id, nomorUrut, olehId: user.id, tanggal: v.tanggal, alasan: v.alasan });
    await u.audit({ pelakuId: user.id, aksi: "surat_peringatan_diterbitkan", entitas: "surat_peringatan", entitasId: sp.id, sesudah: sp });
    let rekomendasi = false;
    if (nomorUrut === 3) {
      const ps = await r.insertPersetujuan({
        anggotaId: a.id,
        jenis: "pemberhentian",
        alasanPengajuan: `Rekomendasi pemberhentian: ${a.nama} menerima surat peringatan ketiga (${v.tanggal}). Alasan: ${v.alasan}`,
        diajukanOleh: user.id,
      });
      await u.audit({ pelakuId: user.id, aksi: "rekomendasi_pemberhentian_dibuat", entitas: "persetujuan_pembina", entitasId: ps.id, sesudah: ps });
      await kirimNotifikasi(
        { userIds: pembinaIds, kategori: "persetujuan", judul: `Rekomendasi pemberhentian: ${a.nama}`, isi: "Surat peringatan ketiga telah diterbitkan Pemangku Adat.", tautan: "/pembina/persetujuan" },
        { db: u.db },
      );
      rekomendasi = true;
    }
    if (a.userId) {
      await kirimNotifikasi({ userIds: [a.userId], kategori: "sistem", judul: `Surat peringatan ke-${nomorUrut} diterbitkan untuk Anda`, isi: v.alasan, tautan: "/anggota/profil" }, { db: u.db });
    }
    return { nomorUrut, rekomendasi, nama: a.nama };
  });
}

/* ---------------- CSV ---------------- */

async function analisisCsv(csv: string): Promise<{ hasil: PratinjauImpor; bidangByNama: Map<string, string> }> {
  const parsed = importAnggotaCSV(csv);
  const errors = [...parsed.errors];
  const bidang = await (async () => {
    const aktif = await organisasiRepo().periodeAktif();
    return aktif ? organisasiRepo().listBidang(aktif.id) : [];
  })();
  const bidangByNama = new Map<string, string>();
  for (const b of bidang) {
    bidangByNama.set(b.kode.toLowerCase(), b.id);
    bidangByNama.set(b.nama.toLowerCase(), b.id);
  }
  const nims = parsed.ok.flatMap((d) => (d.nim ? [d.nim] : []));
  const terdaftar = new Set((await anggotaRepo().findByNims(nims)).map((a) => a.nim!.toUpperCase()));
  const dilihat = new Set<string>();
  const valid: PratinjauImpor["valid"] = [];
  parsed.ok.forEach((d, i) => {
    const baris = parsed.okBaris[i]!;
    const masalah: RowError[] = [];
    if (d.nim) {
      const nim = d.nim.toUpperCase();
      if (terdaftar.has(nim)) masalah.push({ baris, kolom: "nim", alasan: "NIM sudah terdaftar di buku induk" });
      else if (dilihat.has(nim)) masalah.push({ baris, kolom: "nim", alasan: "NIM muncul lebih dari sekali di berkas" });
      dilihat.add(nim);
    }
    if (d.bidang && !bidangByNama.has(d.bidang.toLowerCase())) masalah.push({ baris, kolom: "bidang", alasan: "Bidang tidak ditemukan di Periode aktif (isi kode atau nama Bidang)" });
    if (masalah.length) errors.push(...masalah);
    else valid.push({ ...d, baris });
  });
  errors.sort((x, y) => x.baris - y.baris);
  const totalBaris = new Set([...valid.map((v) => v.baris), ...errors.filter((e) => e.baris > 1).map((e) => e.baris)]).size;
  return { hasil: { valid, errors, totalBaris }, bidangByNama };
}

/** Pratinjau impor (Req 4.1–4.3): tidak menyimpan apa pun. */
export async function pratinjauImpor(user: Actor, input: unknown): Promise<PratinjauImpor> {
  await authorize(user, "anggota.csv");
  const { csv } = parseInput(imporCsvSchema, input);
  return (await analisisCsv(csv)).hasil;
}

/** Simpan baris valid setelah konfirmasi Sekretaris. CSV diurai ulang di server (klien tidak dipercaya). */
export async function simpanImpor(user: Actor, input: unknown) {
  await authorize(user, "anggota.csv");
  const { csv } = parseInput(imporCsvSchema, input);
  const { hasil, bidangByNama } = await analisisCsv(csv);
  if (hasil.valid.length === 0) throw new AksiDitolakError("Tidak ada baris valid untuk disimpan. Perbaiki galat lalu unggah ulang.");
  const today = hariIni();
  return withTransaction(async (u) => {
    const r = anggotaRepo(u.db);
    const dibuat: { id: string; nama: string; nim: string | null }[] = [];
    for (const d of hasil.valid) {
      const tanggal = d.tanggalPelantikan ?? today;
      const nilai: AnggotaBaru = {
        userId: null,
        nama: d.nama,
        nim: d.nim,
        jenisKelamin: d.jenisKelamin,
        racana: d.racana,
        fakultas: d.fakultas,
        angkatan: d.angkatan,
        kontak: d.kontak,
        email: null,
        jenjang: d.jenjang,
        tglPelantikanTamu: null,
        tglPelantikanCalon: null,
        tglPelantikanPandega: null,
        bidangId: d.bidang ? (bidangByNama.get(d.bidang.toLowerCase()) ?? null) : null,
        status: d.status,
        alasanBerakhir: d.status === "alumni" ? "Diimpor sebagai alumni" : null,
        daftarUlangPeriodeId: null,
      };
      nilai[kolomPelantikan(d.jenjang)] = d.status === "pendaftar" ? null : d.tanggalPelantikan;
      const rec = await r.insert(nilai);
      if (d.status !== "pendaftar") await r.insertRiwayat({ anggotaId: rec.id, jenjangLama: null, jenjangBaru: d.jenjang, tanggal, diubahOleh: user.id });
      dibuat.push({ id: rec.id, nama: rec.nama, nim: rec.nim });
    }
    await u.audit({ pelakuId: user.id, aksi: "anggota_diimpor", entitas: "anggota", entitasId: null, sesudah: { jumlah: dibuat.length, dilewati: hasil.errors.length, anggota: dibuat } });
    return { disimpan: dibuat.length, dilewati: new Set(hasil.errors.map((e) => e.baris)).size };
  });
}

/** Ekspor buku induk ke CSV (Req 4.4); mengikuti cakupan baca pengguna. */
export async function eksporAnggota(user: Actor): Promise<string> {
  await authorize(user, "anggota.csv");
  const [rows, bidang] = await Promise.all([anggotaRepo().listAll({ cakupan: cakupanBaca(user) }), petaBidang()]);
  const data: DataAnggota[] = rows.map((a) => ({
    nama: a.nama,
    nim: a.nim,
    jenisKelamin: a.jenisKelamin,
    racana: a.racana,
    fakultas: a.fakultas ?? "",
    angkatan: a.angkatan ?? 0,
    kontak: a.kontak ?? "",
    jenjang: a.jenjang,
    tanggalPelantikan: tanggalPelantikanSaatIni(a),
    bidang: a.bidangId ? (bidang.get(a.bidangId)?.nama ?? null) : null,
    status: a.status,
  }));
  await withTransaction(async (u) => {
    await u.audit({ pelakuId: user.id, aksi: "anggota_diekspor", entitas: "anggota", entitasId: null, sesudah: { jumlah: data.length } });
  });
  return exportAnggotaCSV(data);
}

export async function templatCsv(user: Actor): Promise<string> {
  await authorize(user, "anggota.csv");
  return `\uFEFF${HEADER_ANGGOTA.join(",")}\r\n`;
}

/* ---------------- Unduh data pribadi (Req 30.6) ---------------- */

export async function dataPribadi(user: Actor) {
  if (!user.anggotaId) throw new TidakDitemukanError("Akun Anda belum tertaut ke profil Anggota.");
  await authorize(user, "anggota.baca", { anggotaId: user.anggotaId });
  const a = await anggotaRepo().get(user.anggotaId);
  if (!a) throw new TidakDitemukanError("Profil Anggota tidak ditemukan.");
  const [bidang, riwayat, progres, sp, aktivitas] = await Promise.all([
    petaBidang(),
    anggotaRepo().riwayat(a.id),
    anggotaRepo().progres([a.id]),
    anggotaRepo().suratPeringatan(a.id),
    aktivitasAnggota(a.id),
  ]);
  await withTransaction(async (u) => {
    await u.audit({ pelakuId: user.id, aksi: "data_pribadi_diunduh", entitas: "anggota", entitasId: a.id });
  });
  return {
    dibuatPada: new Date().toISOString(),
    sumber: "Web Pramuka IPB — Racana Surya Tirta Kencana & Inggita Puspa Kirana",
    profil: {
      nama: a.nama,
      nim: a.nim,
      jenisKelamin: a.jenisKelamin,
      racana: a.racana === "stk" ? "Surya Tirta Kencana" : "Inggita Puspa Kirana",
      fakultas: a.fakultas,
      angkatan: a.angkatan,
      kontak: a.kontak,
      email: a.email,
      jenjang: LABEL_JENJANG[a.jenjang],
      tanggalPelantikan: { tamuRacana: a.tglPelantikanTamu, calonPandega: a.tglPelantikanCalon, pandega: a.tglPelantikanPandega },
      bidang: a.bidangId ? (bidang.get(a.bidangId)?.nama ?? null) : null,
      status: a.status,
      tempatLahir: a.tempatLahir ?? null,
      tanggalLahir: a.tanggalLahir ?? null,
      agama: a.agama ? LABEL_AGAMA[a.agama] : null,
      alamatDomisili: a.alamatDomisili ?? null,
      kontakDarurat: { nama: a.kontakDaruratNama ?? null, hubungan: a.kontakDaruratHubungan ?? null, telepon: a.kontakDaruratTelepon ?? null },
      golonganDarah: a.golonganDarah ? LABEL_GOLONGAN_DARAH[a.golonganDarah] : null,
      catatanKesehatan: a.catatanKesehatan ?? null,
      dataDiriDiperbaruiPada: a.dataDiriDiperbaruiPada ? a.dataDiriDiperbaruiPada.toISOString() : null,
    },
    riwayatJenjang: riwayat.map((r) => ({ tanggal: r.tanggal, dari: r.jenjangLama ? LABEL_JENJANG[r.jenjangLama] : null, ke: LABEL_JENJANG[r.jenjangBaru] })),
    progresSkuSkk: progres.map((p) => ({ jenis: p.jenis.toUpperCase(), butir: p.butir, tanggalSah: p.tanggalSah })),
    suratPeringatan: sp.map((s) => ({ nomorUrut: s.nomorUrut, tanggal: s.tanggal, alasan: s.alasan })),
    riwayatPresensi: aktivitas.presensi,
    skorKeaktifan: aktivitas.skor,
    riwayatIuran: aktivitas.iuran,
  };
}
