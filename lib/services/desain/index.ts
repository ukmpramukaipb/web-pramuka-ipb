/**
 * Service Modul Request Desain Huminfo (tugas 18.1–18.4, Req 22–24).
 *
 * Seluruh perpindahan Status_Request melewati `terapkanTransisi` (domain murni): aksi di luar alur Req 23.7 melempar
 * `IllegalTransitionError` (HTTP 409 di rute API) dan setiap perpindahan yang berhasil tercatat di `riwayat_request`
 * serta Log_Audit dalam satu transaksi.
 */
import "server-only";
import { can, ForbiddenError } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import { writeAccessDenied } from "@/lib/audit";
import {
  bebanKerja,
  kelompokPerStatus,
  type LaporanBulanan,
  type LaporanItem,
  STATUS_BEBAN,
  susunLaporanBulanan,
} from "@/lib/domain/antrean-desain";
import { ValidasiDomainError } from "@/lib/domain/errors";
import { nomorTiketBerikut } from "@/lib/domain/penomoran";
import { type AksiRequest, STATUS_REQUEST, type StatusRequest, statusTujuan, tandaiMendesak, terapkanTransisi, revisiMencapaiBatas } from "@/lib/domain/request-desain";
import { kunciBulanWIB, kunciTanggalWIB, nomorHariWIB, tahunWIB } from "@/lib/domain/waktu";
import { kirimNotifikasi } from "@/lib/notif";
import { aksiApiSchema, JENIS_MATERI, type JenisMateri, LABEL_JENIS_MATERI, requestBaruSchema, revisiSchema, terimaSchema, tolakSchema, versiSchema, aksiSederhanaSchema } from "@/lib/validation/desain";
import { anggotaRepo } from "../anggota/repo";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { kegiatanRepo } from "../kegiatan/repo";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { dokumenDariSumber, simpanKeArsip } from "../dokumen/arsip";
import { withTransaction } from "../tx";
import { ambilBerkasDesain, type BerkasHasil, simpanBerkasDesain, simpanLampiran } from "./berkas";
import { desainRepo } from "./repo";
import type { LampiranRef, RequestRecord, VersiRecord } from "./types";

export * from "./types";
export { JENIS_MATERI, LABEL_JENIS_MATERI };

type Actor = SessionUser;

const KATEGORI = "request_desain" as const;
const linkPemohon = (id: string) => `/anggota/request-desain/${id}`;
const linkStaf = (id: string) => `/pengurus/huminfo/request/${id}`;

/* ---------------- Peran dan rujukan ---------------- */

/** Kepala_Bidang untuk Bidang Huminfo: satu-satunya yang menerima atau menolak request (Req 23.1, 23.2). */
export function isKepalaHuminfo(user: Pick<SessionUser, "assignments">): boolean {
  return user.assignments.some((a) => a.role === "Kepala_Bidang" && a.bidangKode === "huminfo");
}

async function tolakAkses(user: Actor, permission: "desain.kelola" | "desain.ajukan"): Promise<never> {
  await writeAccessDenied({ pelakuId: user.id, permission });
  throw new ForbiddenError(permission);
}

async function peranBerlakuSaatIni() {
  const tanggal = hariIni();
  return (await organisasiRepo().listPeran()).filter((p) => peranBerlaku(p, tanggal));
}

/** Akun Kepala_Bidang Huminfo (penerima notifikasi pengajuan, Req 22.4). */
export async function userIdsKepalaHuminfo(): Promise<string[]> {
  const org = organisasiRepo();
  const ids = new Set<string>();
  for (const p of (await peranBerlakuSaatIni()).filter((x) => x.role === "Kepala_Bidang" && x.bidangId)) {
    if ((await org.getBidang(p.bidangId!))?.kode === "huminfo") ids.add(p.userId);
  }
  return [...ids];
}

export interface PengerjaOpsi {
  /** ID Anggota (nilai `pengerja_id`). */
  id: string;
  userId: string;
  nama: string;
  peran: "Staf Huminfo" | "Kepala Bidang Huminfo";
}

/** Staf_Huminfo yang dapat ditunjuk sebagai pengerja: pemegang Peran Staf_Huminfo atau Kepala_Bidang Huminfo yang berstatus aktif. */
export async function daftarPengerja(): Promise<PengerjaOpsi[]> {
  const peran = await peranBerlakuSaatIni();
  const kepala = new Set(await userIdsKepalaHuminfo());
  const userIds = [...new Set([...peran.filter((p) => p.role === "Staf_Huminfo").map((p) => p.userId), ...kepala])];
  const out: PengerjaOpsi[] = [];
  for (const userId of userIds) {
    const a = await anggotaRepo().findByUserId(userId);
    if (a && a.status === "aktif") out.push({ id: a.id, userId, nama: a.nama, peran: kepala.has(userId) ? "Kepala Bidang Huminfo" : "Staf Huminfo" });
  }
  return out.sort((x, y) => x.nama.localeCompare(y.nama, "id"));
}

/** Bidang yang dipimpin pengguna sebagai Kepala_Bidang: ID dari penugasan atau dicari lewat kode Bidang Periode aktif. */
async function bidangDipimpin(user: Actor): Promise<{ id: string; nama: string }[]> {
  const org = organisasiRepo();
  const periode = await org.periodeAktif();
  const daftar = periode ? await org.listBidang(periode.id) : [];
  const out = new Map<string, string>();
  for (const a of user.assignments) {
    if (a.role !== "Kepala_Bidang") continue;
    const b = a.bidangId ? ((await org.getBidang(a.bidangId)) ?? daftar.find((x) => x.kode === a.bidangKode)) : daftar.find((x) => x.kode === a.bidangKode);
    if (b) out.set(b.id, b.nama);
  }
  return [...out].map(([id, nama]) => ({ id, nama }));
}

export interface OpsiUntuk {
  value: string;
  label: string;
}

/** Pilihan "atas nama" pemohon: Bidang yang dipimpin dan Kegiatan yang dipimpin atau berada di Bidangnya (Req 22.1). */
export async function opsiUntukPemohon(user: Actor): Promise<OpsiUntuk[]> {
  const bidang = await bidangDipimpin(user);
  const idBidang = new Set(bidang.map((b) => b.id));
  const kegiatan = (await kegiatanRepo().listKegiatan()).filter((g) => g.status !== "Dibatalkan" && (user.kegiatanIds.includes(g.id) || (g.bidangId && idBidang.has(g.bidangId))));
  return [...bidang.map((b) => ({ value: `bidang:${b.id}`, label: `Bidang ${b.nama}` })), ...kegiatan.map((g) => ({ value: `kegiatan:${g.id}`, label: `Kegiatan: ${g.nama}` }))];
}

/* ---------------- Model baca ---------------- */

export interface RequestItem {
  id: string;
  nomorTiket: string;
  judul: string;
  jenisMateri: JenisMateri;
  jenisLabel: string;
  status: StatusRequest;
  mendesak: boolean;
  alasanMendesak: string | null;
  /** ISO. */
  tenggat: string;
  /** Tanggal tenggat WIB `YYYY-MM-DD` untuk tampilan. */
  tenggatTanggal: string;
  /** Selisih hari kalender WIB dari hari ini ke tenggat (negatif = lewat). */
  sisaHari: number;
  diajukan: string;
  pemohonNama: string;
  untukLabel: string;
  pengerjaId: string | null;
  pengerjaNama: string | null;
  jumlahRevisi: number;
  jumlahVersi: number;
  /** Request aktif yang tenggatnya sudah lewat. */
  terlambat: boolean;
}

interface Rujukan {
  akun: Map<string, string>;
  anggota: Map<string, { nama: string; userId: string | null }>;
  bidang: Map<string, string>;
  kegiatan: Map<string, { nama: string; bidangId: string | null }>;
}

async function muatRujukan(daftar: readonly RequestRecord[]): Promise<Rujukan> {
  const org = organisasiRepo();
  const [akun, kegiatan] = await Promise.all([org.listAkun(), kegiatanRepo().listKegiatan()]);
  const peta: Rujukan = {
    akun: new Map(akun.map((a) => [a.id, a.nama])),
    anggota: new Map(),
    bidang: new Map(),
    kegiatan: new Map(kegiatan.map((g) => [g.id, { nama: g.nama, bidangId: g.bidangId }])),
  };
  const idAnggota = new Set(daftar.map((r) => r.pengerjaId).filter((x): x is string => Boolean(x)));
  for (const id of idAnggota) {
    const a = await anggotaRepo().get(id);
    if (a) peta.anggota.set(id, { nama: a.nama, userId: a.userId });
  }
  const idBidang = new Set(daftar.flatMap((r) => [r.bidangId, r.kegiatanId ? (peta.kegiatan.get(r.kegiatanId)?.bidangId ?? null) : null]).filter((x): x is string => Boolean(x)));
  for (const id of idBidang) {
    const b = await org.getBidang(id);
    if (b) peta.bidang.set(id, b.nama);
  }
  return peta;
}

function bidangRequest(r: RequestRecord, rj: Rujukan): string | null {
  const id = r.bidangId ?? (r.kegiatanId ? (rj.kegiatan.get(r.kegiatanId)?.bidangId ?? null) : null);
  return id ? (rj.bidang.get(id) ?? null) : null;
}

const STATUS_AKTIF: readonly StatusRequest[] = ["Diajukan", ...STATUS_BEBAN];

function keItem(r: RequestRecord, rj: Rujukan, jumlahVersi: number, now: Date): RequestItem {
  const sisaHari = nomorHariWIB(r.tenggat) - nomorHariWIB(now);
  return {
    id: r.id,
    nomorTiket: r.nomorTiket,
    judul: r.judul,
    jenisMateri: r.jenisMateri,
    jenisLabel: LABEL_JENIS_MATERI[r.jenisMateri],
    status: r.status,
    mendesak: r.mendesak,
    alasanMendesak: r.alasanMendesak,
    tenggat: r.tenggat.toISOString(),
    tenggatTanggal: kunciTanggalWIB(r.tenggat),
    sisaHari,
    diajukan: r.createdAt.toISOString(),
    pemohonNama: rj.akun.get(r.pemohonId) ?? "Pemohon",
    untukLabel: r.kegiatanId ? (rj.kegiatan.get(r.kegiatanId)?.nama ?? "Kegiatan") : `Bidang ${bidangRequest(r, rj) ?? ""}`.trim(),
    pengerjaId: r.pengerjaId,
    pengerjaNama: r.pengerjaId ? (rj.anggota.get(r.pengerjaId)?.nama ?? "Staf Huminfo") : null,
    jumlahRevisi: r.jumlahRevisi,
    jumlahVersi,
    terlambat: STATUS_AKTIF.includes(r.status) && sisaHari < 0,
  };
}

async function perkaya(daftar: readonly RequestRecord[], now: Date): Promise<RequestItem[]> {
  const [rj, versi] = await Promise.all([muatRujukan(daftar), desainRepo().listVersi()]);
  const jumlah = new Map<string, number>();
  for (const v of versi) jumlah.set(v.requestId, (jumlah.get(v.requestId) ?? 0) + 1);
  return daftar.map((r) => keItem(r, rj, jumlah.get(r.id) ?? 0, now));
}

/* ---------------- Pembacaan ---------------- */

/** Halaman "Request Saya": request milik pemohon beserta opsi formulir (Req 22). */
export async function requestSaya(user: Actor, now = new Date()) {
  await authorize(user, "desain.ajukan");
  const [semua, opsiUntuk] = await Promise.all([desainRepo().listRequest(), opsiUntukPemohon(user)]);
  const milik = semua.filter((r) => r.pemohonId === user.id);
  const items = await perkaya(milik, now);
  return {
    items: items.sort((a, b) => b.diajukan.localeCompare(a.diajukan)),
    opsiUntuk,
    hari: hariIni(now),
    perluTindakan: items.filter((i) => i.status === "Menunggu_Review").length,
  };
}

export interface KolomPapan {
  status: StatusRequest;
  total: number;
  items: RequestItem[];
}

export interface BebanStafItem {
  id: string;
  nama: string;
  peran: PengerjaOpsi["peran"];
  aktif: number;
  mendesak: number;
  perStatus: Record<StatusRequest, number>;
  tenggatTerdekat: string | null;
}

/** Kolom Selesai dan Ditolak dibatasi agar papan tetap ringkas; sisanya tetap terhitung di `total`. */
const BATAS_KOLOM_AKHIR = 10;

async function hitungBeban(daftar: readonly RequestRecord[], pengerja: readonly PengerjaOpsi[]): Promise<BebanStafItem[]> {
  const beban = bebanKerja(daftar, pengerja.map((p) => p.id));
  return beban.map((b) => {
    const p = pengerja.find((x) => x.id === b.stafId)!;
    return { id: p.id, nama: p.nama, peran: p.peran, aktif: b.aktif, mendesak: b.mendesak, perStatus: b.perStatus, tenggatTerdekat: b.tenggatTerdekat?.toISOString() ?? null };
  });
}

/** Papan antrean Huminfo: satu kolom per Status_Request, terurut Mendesak lalu tenggat (Req 23.3, 23.4). */
export async function papanAntrean(user: Actor, now = new Date()) {
  await authorize(user, "desain.kelola");
  const [semua, pengerja] = await Promise.all([desainRepo().listRequest(), daftarPengerja()]);
  const items = await perkaya(semua, now);
  const peta = new Map(items.map((i) => [i.id, i]));
  const kelompok = kelompokPerStatus(semua);
  const kolom: KolomPapan[] = STATUS_REQUEST.map((status) => {
    const urut = kelompok[status].map((r) => peta.get(r.id)!);
    const akhir = status === "Selesai" || status === "Ditolak";
    const tampil = akhir ? [...urut].sort((x, y) => y.diajukan.localeCompare(x.diajukan)).slice(0, BATAS_KOLOM_AKHIR) : urut;
    return { status, total: urut.length, items: tampil };
  });
  const aktif = items.filter((i) => STATUS_AKTIF.includes(i.status));
  return {
    kolom,
    beban: await hitungBeban(semua, pengerja),
    pengerja,
    kepala: isKepalaHuminfo(user),
    anggotaId: user.anggotaId,
    ringkasan: {
      aktif: aktif.length,
      mendesak: aktif.filter((i) => i.mendesak).length,
      menungguReview: items.filter((i) => i.status === "Menunggu_Review").length,
      terlambat: aktif.filter((i) => i.terlambat).length,
      menungguKeputusan: items.filter((i) => i.status === "Diajukan").length,
    },
  };
}

/** Panel beban kerja per Staf_Huminfo (Req 23.4). */
export async function panelBeban(user: Actor) {
  await authorize(user, "desain.kelola");
  const [semua, pengerja] = await Promise.all([desainRepo().listRequest(), daftarPengerja()]);
  return hitungBeban(semua, pengerja);
}

export interface VersiItem {
  id: string;
  nomorVersi: number;
  isFinal: boolean;
  diunggahOleh: string;
  waktu: string;
  /** Ekstensi dari path (png, jpg, pdf). */
  ekstensi: string;
}

export interface RiwayatItem {
  id: string;
  dariStatus: StatusRequest | null;
  keStatus: StatusRequest;
  pelaku: string;
  catatan: string | null;
  waktu: string;
}

export interface AksiTersedia {
  terima: boolean;
  tolak: boolean;
  mulai: boolean;
  unggah: boolean;
  mintaRevisi: boolean;
  setujui: boolean;
  selesaikan: boolean;
}

export interface DetailRequest {
  item: RequestItem;
  isiTeks: string;
  ukuranPlatform: string;
  lampiran: { n: number; nama: string }[];
  versi: VersiItem[];
  riwayat: RiwayatItem[];
  aksi: AksiTersedia;
  /** Hanya untuk Kepala_Bidang Huminfo. */
  pengerjaOpsi: PengerjaOpsi[];
  sebagai: "pemohon" | "huminfo";
  /** Dokumen arsip hasil Selesai (Req 24.5); null bila belum diarsipkan. */
  diarsipkan: boolean;
}

function akunNama(rj: Rujukan, id: string | null): string {
  return id ? (rj.akun.get(id) ?? "Pengguna") : "Sistem";
}

function aksiTersedia(user: Actor, r: RequestRecord, sebagai: "pemohon" | "huminfo"): AksiTersedia {
  const kepala = isKepalaHuminfo(user);
  const staf = sebagai === "huminfo" && (kepala || (user.anggotaId !== null && r.pengerjaId === user.anggotaId));
  const pemohon = sebagai === "pemohon" && r.pemohonId === user.id;
  return {
    terima: sebagai === "huminfo" && kepala && r.status === "Diajukan",
    tolak: sebagai === "huminfo" && kepala && r.status === "Diajukan",
    mulai: staf && r.status === "Dalam_Antrean",
    unggah: staf && (r.status === "Dikerjakan" || r.status === "Revisi"),
    mintaRevisi: pemohon && r.status === "Menunggu_Review",
    setujui: pemohon && r.status === "Menunggu_Review",
    selesaikan: staf && r.status === "Disetujui",
  };
}

async function muatRequest(id: string): Promise<RequestRecord> {
  const r = await desainRepo().getRequest(id);
  if (!r) throw new TidakDitemukanError("Request desain tidak ditemukan.");
  return r;
}

/** Pemohon boleh membuka request miliknya; selain itu butuh `desain.kelola`. Mengembalikan sisi pandang pengguna. */
async function izinBaca(user: Actor, r: RequestRecord): Promise<"pemohon" | "huminfo"> {
  if (r.pemohonId === user.id && can(user, "desain.ajukan")) return "pemohon";
  await authorize(user, "desain.kelola");
  return "huminfo";
}

/** Halaman riwayat lengkap: versi berkas, catatan revisi, perubahan status, pelaku, dan waktu (Req 24.6). */
export async function detailRequest(user: Actor, id: string, now = new Date()): Promise<DetailRequest> {
  const r = await muatRequest(id);
  const sebagai = await izinBaca(user, r);
  const repo = desainRepo();
  const [rj, versi, riwayat, [item]] = await Promise.all([muatRujukan([r]), repo.listVersi(r.id), repo.listRiwayat(r.id), perkaya([r], now)]);
  return {
    item: item!,
    isiTeks: r.isiTeks,
    ukuranPlatform: r.ukuranPlatform,
    lampiran: r.lampiran.map((l, n) => ({ n, nama: l.nama })),
    versi: versi.map((v) => ({ id: v.id, nomorVersi: v.nomorVersi, isFinal: v.isFinal, diunggahOleh: akunNama(rj, v.diunggahOleh), waktu: v.createdAt.toISOString(), ekstensi: v.berkasPath.split(".").pop() ?? "" })),
    riwayat: riwayat.map<RiwayatItem>((h) => ({ id: h.id, dariStatus: h.dariStatus, keStatus: h.keStatus, pelaku: akunNama(rj, h.pelakuId), catatan: h.catatan, waktu: h.waktu.toISOString() })),
    aksi: aksiTersedia(user, r, sebagai),
    pengerjaOpsi: sebagai === "huminfo" && isKepalaHuminfo(user) && r.status === "Diajukan" ? await daftarPengerja() : [],
    sebagai,
    diarsipkan: (await dokumenDariSumber(`request_desain:${r.id}`)).length > 0 || (r.status === "Selesai" && versi.some((v) => v.isFinal)),
  };
}

/* ---------------- Pengajuan (Req 22) ---------------- */

export interface HasilAjukan {
  id: string;
  nomorTiket: string;
  mendesak: boolean;
}

/** Kirim Request_Desain: tiket `HMI-TAHUN-URUT` dibuat dalam transaksi; Kepala_Bidang Huminfo diberi tahu (Req 22.1–22.4). */
export async function ajukanRequest(user: Actor, input: unknown, lampiran: readonly BerkasMasuk[] = [], now = new Date()): Promise<HasilAjukan> {
  await authorize(user, "desain.ajukan");
  const v = parseInput(requestBaruSchema, input);

  // Cakupan pemohon: hanya Bidang yang dipimpin atau Kegiatan yang dipimpin / di Bidangnya (gagal tertutup).
  const opsi = await opsiUntukPemohon(user);
  const kunci = `${v.untuk.jenis}:${v.untuk.id}`;
  if (!opsi.some((o) => o.value === kunci)) {
    await writeAccessDenied({ pelakuId: user.id, permission: "desain.ajukan", scope: { [v.untuk.jenis === "bidang" ? "bidangId" : "kegiatanId"]: v.untuk.id } });
    throw new ForbiddenError("desain.ajukan", v.untuk.jenis === "bidang" ? { bidangId: v.untuk.id } : { kegiatanId: v.untuk.id });
  }
  const kegiatan = v.untuk.jenis === "kegiatan" ? await kegiatanRepo().getKegiatan(v.untuk.id) : null;
  if (v.untuk.jenis === "kegiatan" && !kegiatan) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "untuk");

  const tenggat = new Date(`${v.tenggat}T23:59:00+07:00`);
  if (Number.isNaN(tenggat.getTime())) throw new AksiDitolakError("Isi tenggat dengan tanggal yang valid.", "tenggat");
  if (kunciTanggalWIB(tenggat) < kunciTanggalWIB(now)) throw new AksiDitolakError("Tenggat tidak boleh di masa lalu.", "tenggat");

  // "Mendesak" otomatis bila tenggat kurang dari 3 hari kerja (Req 22.2); alasan wajib.
  const otomatis = tandaiMendesak(now, tenggat);
  const mendesak = otomatis || v.tandaiMendesak;
  if (mendesak && v.alasanMendesak.length < 3) {
    throw new AksiDitolakError(otomatis ? "Tenggat kurang dari 3 hari kerja, request ditandai Mendesak. Isi alasan mendesak." : "Isi alasan mendesak.", "alasanMendesak");
  }

  const berkas = await simpanLampiran(lampiran, ["lampiran", user.id]);
  const tahun = tahunWIB(now);
  return withTransaction(async (u) => {
    const repo = desainRepo(u.db);
    const { nomor, urut } = nomorTiketBerikut(tahun, await repo.urutTerakhir(tahun));
    const rec = await repo.insertRequest({
      nomorTiket: nomor,
      tahun,
      nomorUrut: urut,
      jenisMateri: v.jenisMateri,
      judul: v.judul,
      pemohonId: user.id,
      bidangId: v.untuk.jenis === "bidang" ? v.untuk.id : (kegiatan?.bidangId ?? null),
      kegiatanId: v.untuk.jenis === "kegiatan" ? v.untuk.id : null,
      isiTeks: v.isiTeks,
      ukuranPlatform: v.ukuranPlatform,
      lampiran: berkas.map<LampiranRef>((b) => ({ path: b.path, nama: b.nama })),
      tenggat,
      mendesak,
      alasanMendesak: mendesak ? v.alasanMendesak : null,
    });
    await repo.insertRiwayat({ requestId: rec.id, dariStatus: null, keStatus: "Diajukan", pelakuId: user.id, catatan: "Request diajukan.", waktu: now });
    await u.audit({ pelakuId: user.id, aksi: "request_desain_diajukan", entitas: "request_desain", entitasId: rec.id, sesudah: { nomorTiket: nomor, status: "Diajukan", mendesak, tenggat: tenggat.toISOString() } });
    await kirimNotifikasi(
      {
        userIds: await userIdsKepalaHuminfo(),
        kategori: KATEGORI,
        judul: `${mendesak ? "[Mendesak] " : ""}Request desain baru ${nomor}`,
        isi: `${v.judul}, diajukan ${user.nama}. Tenggat ${v.tenggat}.`,
        tautan: linkStaf(rec.id),
      },
      { db: u.db, now },
    );
    return { id: rec.id, nomorTiket: nomor, mendesak };
  });
}

/* ---------------- Transisi status (Req 23, 24) ---------------- */

export type AksiMasuk = "terima" | "tolak" | "mulai" | "unggah" | "minta_revisi" | "setujui" | "selesaikan";

/** Izin per aksi. `desain.ajukan` untuk sisi pemohon, `desain.kelola` untuk sisi Huminfo; lalu peran spesifik. */
async function cekIzinAksi(user: Actor, r: RequestRecord, aksi: AksiMasuk): Promise<void> {
  switch (aksi) {
    case "terima":
    case "tolak":
      await authorize(user, "desain.kelola");
      if (!isKepalaHuminfo(user)) await tolakAkses(user, "desain.kelola");
      return;
    case "mulai":
    case "unggah":
    case "selesaikan":
      await authorize(user, "desain.kelola");
      if (!isKepalaHuminfo(user) && !(user.anggotaId !== null && r.pengerjaId === user.anggotaId)) await tolakAkses(user, "desain.kelola");
      return;
    case "minta_revisi":
    case "setujui":
      await authorize(user, "desain.ajukan");
      if (r.pemohonId !== user.id) await tolakAkses(user, "desain.ajukan");
      return;
  }
}

interface OpsiAksi {
  pengerjaId?: string;
  alasan?: string;
  catatan?: string;
  berkas?: BerkasMasuk | null;
  now?: Date;
}

function keAksiDomain(aksi: AksiMasuk, o: OpsiAksi): AksiRequest {
  switch (aksi) {
    case "terima":
      return { jenis: "terima", pengerjaId: o.pengerjaId ?? "" };
    case "tolak":
      return { jenis: "tolak", alasan: o.alasan ?? "" };
    case "minta_revisi":
      return { jenis: "minta_revisi", catatan: o.catatan ?? "" };
    default:
      return { jenis: aksi };
  }
}

const JUDUL_AKSI: Record<AksiMasuk, string> = {
  terima: "request_desain_diterima",
  tolak: "request_desain_ditolak",
  mulai: "request_desain_dikerjakan",
  unggah: "request_desain_versi_diunggah",
  minta_revisi: "request_desain_revisi_diminta",
  setujui: "request_desain_disetujui",
  selesaikan: "request_desain_selesai",
};

/**
 * Jalankan satu aksi pada request. Urutan: otorisasi, validasi domain lewat `terapkanTransisi` (galat 409 bila di luar
 * alur), lalu perubahan + riwayat + audit + notifikasi dalam satu transaksi.
 */
async function proses(user: Actor, id: string, aksi: AksiMasuk, o: OpsiAksi = {}) {
  const now = o.now ?? new Date();
  const r = await muatRequest(id);
  await cekIzinAksi(user, r, aksi);

  if (aksi === "terima") {
    const pengerja = await daftarPengerja();
    if (!pengerja.some((p) => p.id === (o.pengerjaId ?? ""))) throw new AksiDitolakError("Pilih Staf Huminfo yang aktif sebagai pengerja.", "pengerjaId");
  }
  let berikut;
  try {
    berikut = terapkanTransisi({ status: r.status, pengerjaId: r.pengerjaId, jumlahRevisi: r.jumlahRevisi, alasanTolak: null, catatanRevisiTerakhir: null }, keAksiDomain(aksi, o));
  } catch (error) {
    if (error instanceof ValidasiDomainError) throw new AksiDitolakError(error.message, error.field === "pengerjaId" ? "pengerjaId" : error.field);
    throw error;
  }

  const repo0 = desainRepo();
  const versiAda = await repo0.listVersi(r.id);
  let berkas: { path: string; nama: string } | null = null;
  if (aksi === "unggah") {
    if (!o.berkas || o.berkas.size === 0) throw new AksiDitolakError("Pilih berkas hasil desain (JPG, PNG, atau PDF, maksimal 25 MB).", "berkas");
    berkas = await simpanBerkasDesain("desain", o.berkas, ["versi", r.id], "berkas");
  }
  const finalVersi = aksi === "setujui" || aksi === "selesaikan" ? versiAda.at(-1) : undefined;
  if ((aksi === "setujui" || aksi === "selesaikan") && !finalVersi) throw new AksiDitolakError("Belum ada versi desain untuk disetujui.");

  const rj = await muatRujukan([r]);
  if (berikut.pengerjaId && !rj.anggota.has(berikut.pengerjaId)) {
    const a = await anggotaRepo().get(berikut.pengerjaId);
    if (a) rj.anggota.set(a.id, { nama: a.nama, userId: a.userId });
  }
  const pengerjaUserId = berikut.pengerjaId ? (rj.anggota.get(berikut.pengerjaId)?.userId ?? null) : null;
  const catatan = aksi === "tolak" ? berikut.alasanTolak : aksi === "minta_revisi" ? berikut.catatanRevisiTerakhir : aksi === "unggah" ? [`Versi ${(versiAda.at(-1)?.nomorVersi ?? 0) + 1} diunggah.`, o.catatan?.trim()].filter(Boolean).join(" ") : (o.catatan?.trim() || null);

  return withTransaction(async (u) => {
    const repo = desainRepo(u.db);
    const patch = { status: berikut.status, pengerjaId: berikut.pengerjaId, jumlahRevisi: berikut.jumlahRevisi };
    if (!(await repo.updateRequest(r.id, patch, r.status))) throw new AksiDitolakError("Status request sudah berubah oleh orang lain. Muat ulang halaman.");
    const nama = aksi === "terima" ? (rj.anggota.get(o.pengerjaId!)?.nama ?? "") : "";
    await repo.insertRiwayat({ requestId: r.id, dariStatus: r.status, keStatus: statusTujuan(keAksiDomain(aksi, o)), pelakuId: user.id, catatan: aksi === "terima" ? `Ditugaskan kepada ${nama || "pengerja"}.` : catatan, waktu: now });

    let versi: VersiRecord | null = null;
    if (berkas) versi = await repo.insertVersi({ requestId: r.id, nomorVersi: (versiAda.at(-1)?.nomorVersi ?? 0) + 1, berkasPath: berkas.path, diunggahOleh: user.id });
    if (aksi === "setujui") await repo.tandaiFinal(r.id, finalVersi!.id);
    if (aksi === "selesaikan") {
      const final = versiAda.find((x) => x.isFinal) ?? finalVersi!;
      await simpanKeArsip({ judul: `${r.nomorTiket} ${r.judul} (versi final)`, bidangId: r.bidangId, kegiatanId: r.kegiatanId, berkasPath: final.berkasPath, diunggahOleh: user.id, sumber: `request_desain:${r.id}` }, u.db);
    }
    await u.audit({
      pelakuId: user.id,
      aksi: JUDUL_AKSI[aksi],
      entitas: "request_desain",
      entitasId: r.id,
      sebelum: { status: r.status, pengerjaId: r.pengerjaId, jumlahRevisi: r.jumlahRevisi },
      sesudah: { ...patch, nomorTiket: r.nomorTiket, ...(versi ? { nomorVersi: versi.nomorVersi } : {}), ...(catatan ? { catatan } : {}) },
    });

    const kirim = (userIds: readonly string[], judul: string, isi: string | null, tautan: string) => kirimNotifikasi({ userIds, kategori: KATEGORI, judul, isi, tautan }, { db: u.db, now });
    const label = `${r.nomorTiket} ${r.judul}`;
    switch (aksi) {
      case "terima":
        await kirim([r.pemohonId], `Request diterima: ${r.nomorTiket}`, `${r.judul} masuk antrean${nama ? `, dikerjakan ${nama}` : ""}.`, linkPemohon(r.id));
        if (rj.anggota.get(o.pengerjaId!)?.userId) await kirim([rj.anggota.get(o.pengerjaId!)!.userId!], `Anda ditugaskan: ${r.nomorTiket}`, `${r.judul}. Tenggat ${kunciTanggalWIB(r.tenggat)}.`, linkStaf(r.id));
        break;
      case "tolak":
        await kirim([r.pemohonId], `Request ditolak: ${r.nomorTiket}`, berikut.alasanTolak, linkPemohon(r.id));
        break;
      case "mulai":
        await kirim([r.pemohonId], `Pengerjaan dimulai: ${r.nomorTiket}`, `${r.judul} sedang dikerjakan ${r.pengerjaId ? (rj.anggota.get(r.pengerjaId)?.nama ?? "Huminfo") : "Huminfo"}.`, linkPemohon(r.id));
        break;
      case "unggah":
        await kirim([r.pemohonId], `Desain siap direview: ${r.nomorTiket}`, `Versi ${versi!.nomorVersi} dari ${r.judul} menunggu persetujuan Anda.`, linkPemohon(r.id));
        break;
      case "minta_revisi":
        if (pengerjaUserId) await kirim([pengerjaUserId], `Revisi diminta: ${r.nomorTiket}`, berikut.catatanRevisiTerakhir, linkStaf(r.id));
        if (revisiMencapaiBatas(berikut.jumlahRevisi)) {
          await kirim(await userIdsKepalaHuminfo(), `Revisi ke-3: ${label}`, "Request ini sudah tiga kali direvisi. Tinjau ruang lingkup permintaan bersama pemohon.", linkStaf(r.id));
        }
        break;
      case "setujui":
        if (pengerjaUserId) await kirim([pengerjaUserId], `Desain disetujui: ${r.nomorTiket}`, `${r.judul}. Tandai Selesai setelah dipublikasikan atau diserahkan.`, linkStaf(r.id));
        break;
      case "selesaikan":
        await kirim([r.pemohonId], `Request selesai: ${r.nomorTiket}`, `${r.judul}. Versi final tersimpan di arsip dokumen.`, linkPemohon(r.id));
        break;
    }
    return { id: r.id, nomorTiket: r.nomorTiket, dari: r.status, status: berikut.status, jumlahRevisi: berikut.jumlahRevisi, versi: versi?.nomorVersi ?? null };
  });
}

export const terimaRequest = async (user: Actor, input: unknown, now?: Date) => {
  const v = parseInput(terimaSchema, input);
  return proses(user, v.id, "terima", { pengerjaId: v.pengerjaId, now });
};
export const tolakRequest = async (user: Actor, input: unknown, now?: Date) => {
  const v = parseInput(tolakSchema, input);
  return proses(user, v.id, "tolak", { alasan: v.alasan, now });
};
export const mulaiKerjakan = async (user: Actor, input: unknown, now?: Date) => proses(user, parseInput(aksiSederhanaSchema, input).id, "mulai", { now });
export const unggahVersi = async (user: Actor, input: unknown, berkas: BerkasMasuk | null, now?: Date) => {
  const v = parseInput(versiSchema, input);
  return proses(user, v.id, "unggah", { berkas, catatan: v.catatan, now });
};
export const mintaRevisi = async (user: Actor, input: unknown, now?: Date) => {
  const v = parseInput(revisiSchema, input);
  return proses(user, v.id, "minta_revisi", { catatan: v.catatan, now });
};
export const setujuiDesain = async (user: Actor, input: unknown, now?: Date) => proses(user, parseInput(aksiSederhanaSchema, input).id, "setujui", { now });
export const selesaikanRequest = async (user: Actor, input: unknown, now?: Date) => proses(user, parseInput(aksiSederhanaSchema, input).id, "selesaikan", { now });

/** Satu pintu untuk rute API: `POST /api/desain/[id]/aksi` (galat transisi ilegal menjadi HTTP 409). */
export async function jalankanAksiApi(user: Actor, id: string, input: unknown, now?: Date) {
  const v = parseInput(aksiApiSchema, input);
  const o: OpsiAksi = { pengerjaId: v.pengerjaId, alasan: v.alasan, catatan: v.catatan, now };
  return proses(user, id, v.aksi, o);
}

/* ---------------- Berkas ---------------- */

export type BerkasDesain = (BerkasHasil | { jenis: "contoh" }) & { judul: string };

/** Buka lampiran atau versi: pemohon pemilik atau pengurus Huminfo (otorisasi sama dengan detail). */
export async function bukaBerkasDesain(user: Actor, rujukan: { jenis: "versi"; id: string } | { jenis: "lampiran"; id: string; n: number }): Promise<BerkasDesain> {
  if (rujukan.jenis === "versi") {
    const v = await desainRepo().getVersi(rujukan.id);
    if (!v) throw new TidakDitemukanError("Berkas tidak ditemukan.");
    const r = await muatRequest(v.requestId);
    await izinBaca(user, r);
    return { ...(await ambilBerkasDesain(v.berkasPath)), judul: `${r.nomorTiket}-v${v.nomorVersi}` };
  }
  const r = await muatRequest(rujukan.id);
  await izinBaca(user, r);
  const l = r.lampiran[rujukan.n];
  if (!l) throw new TidakDitemukanError("Lampiran tidak ditemukan.");
  return { ...(await ambilBerkasDesain(l.path)), judul: l.nama };
}

/* ---------------- Laporan bulanan (Req 24.7) ---------------- */

const LABEL_BIDANG_PENDEK: Record<string, string> = { huminfo: "Huminfo", ppm: "PPM", diklat: "Diklat", rumah_tangga: "Rumah Tangga", bph: "BPH" };

export interface DataLaporanDesain {
  laporan: LaporanBulanan;
  opsiBulan: string[];
  /** Pembanding bulan sebelumnya untuk konteks; null bila tidak ada data. */
  sebelumnya: LaporanBulanan | null;
  bulanSebelumnya: string;
}

function bulanSebelum(bulan: string): string {
  const [t, b] = bulan.split("-").map(Number) as [number, number];
  return b === 1 ? `${t - 1}-12` : `${t}-${String(b - 1).padStart(2, "0")}`;
}

export async function laporanBulananDesain(user: Actor, bulanDipilih?: string, now = new Date()): Promise<DataLaporanDesain> {
  await authorize(user, "desain.kelola");
  const repo = desainRepo();
  const [semua, riwayat] = await Promise.all([repo.listRequest(), repo.listRiwayat()]);
  const rj = await muatRujukan(semua);
  const org = organisasiRepo();
  const kode = new Map<string, string>();
  for (const id of rj.bidang.keys()) {
    const b = await org.getBidang(id);
    if (b) kode.set(id, LABEL_BIDANG_PENDEK[b.kode] ?? b.nama);
  }
  const disetujui = new Map<string, Date>();
  for (const h of riwayat) if (h.keStatus === "Disetujui" && !disetujui.has(h.requestId)) disetujui.set(h.requestId, h.waktu);
  const items: LaporanItem[] = semua.map((r) => {
    const bid = r.bidangId ?? (r.kegiatanId ? (rj.kegiatan.get(r.kegiatanId)?.bidangId ?? null) : null);
    return { id: r.id, status: r.status, mendesak: r.mendesak, tenggat: r.tenggat, createdAt: r.createdAt, pengerjaId: r.pengerjaId, jumlahRevisi: r.jumlahRevisi, bidang: (bid && kode.get(bid)) || "Tanpa Bidang", disetujuiPada: disetujui.get(r.id) ?? null };
  });
  const opsi = new Set([kunciBulanWIB(now), ...items.map((i) => kunciBulanWIB(i.createdAt))]);
  const opsiBulan = [...opsi].sort().reverse().slice(0, 12);
  const bulan = bulanDipilih && /^\d{4}-\d{2}$/.test(bulanDipilih) ? bulanDipilih : kunciBulanWIB(now);
  const sebelum = bulanSebelum(bulan);
  const lalu = susunLaporanBulanan(items, sebelum, now);
  return { laporan: susunLaporanBulanan(items, bulan, now), opsiBulan: opsiBulan.includes(bulan) ? opsiBulan : [bulan, ...opsiBulan], sebelumnya: lalu.total > 0 ? lalu : null, bulanSebelumnya: sebelum };
}
