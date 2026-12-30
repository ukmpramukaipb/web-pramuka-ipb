/**
 * Service Modul Kegiatan (tugas 13.1, 13.2, 13.4): Program_Kerja, Kegiatan, Reka_Kerja, laporan perkembangan,
 * Delegasi_Racana, dan Tugas otomatis pasca-kegiatan.
 *
 * Pola setiap aksi tulis: `authorize()` → `parseInput()` (Zod) → aturan bisnis → `withTransaction()`
 * berisi repositori + `u.audit()` + notifikasi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { type StatusKegiatan, tanggalWIB, transisiKegiatanBoleh, tugasDelegasi, tugasPascaKegiatan, type TugasOtomatis } from "@/lib/domain/kegiatan";
import { kirimNotifikasi } from "@/lib/notif";
import { type BerkasMasuk, createSignedDownloadUrl, isiBerkas, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { delegasiSchema, kegiatanBaruSchema, laporanSchema, programBaruSchema, sahkanProgramSchema, statusKegiatanSchema, ubahProgramSchema } from "@/lib/validation/kegiatan";
import { validateUpload } from "@/lib/validation/upload";
import { anggotaRepo } from "../anggota/repo";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { usesDatabase } from "../mode";
import { organisasiRepo } from "../organisasi/repo";
import { petaAnggota, userIdsDariAnggota } from "../rapat/konteks";
import { type UnitOfWork, withTransaction } from "../tx";
import { tugasRepo } from "../tugas/repo";
import { type KegiatanRepo, kegiatanRepo } from "./repo";
import type { DelegasiRecord, KegiatanRecord, ProgramKerjaRecord } from "./types";

export * from "./types";

type Actor = SessionUser;

const scopeKegiatan = (k: Pick<KegiatanRecord, "id" | "bidangId">) => ({ bidangId: k.bidangId, kegiatanId: k.id });

/** Pengelola kegiatan: Ketua_DR, Kepala_Bidang bidangnya, atau Ketua_Reka_Kerja kegiatannya (Req 2.6). */
export function bolehKelolaKegiatan(user: Actor, k: Pick<KegiatanRecord, "id" | "bidangId">): boolean {
  return can(user, "proker.kelola", scopeKegiatan(k));
}

async function petaBidang(): Promise<Map<string, string>> {
  const org = organisasiRepo();
  const out = new Map<string, string>();
  for (const p of await org.listPeriode()) for (const b of await org.listBidang(p.id)) out.set(b.id, b.nama);
  return out;
}

async function bidangAktif() {
  const org = organisasiRepo();
  const aktif = await org.periodeAktif();
  return aktif ? org.listBidang(aktif.id) : [];
}

/* ---------------- Program_Kerja (Req 10.1, 10.2) ---------------- */

export interface ProgramItem extends ProgramKerjaRecord {
  bidangNama: string;
  jumlahKegiatan: number;
  bolehUbah: boolean;
  bolehSahkan: boolean;
}

/** Daftar Program_Kerja beserta bidang yang boleh dikelola pengguna (untuk formulir). */
export async function daftarProgram(user: Actor) {
  await authorize(user, "proker.baca");
  const [program, kegiatan, bidang] = await Promise.all([kegiatanRepo().listProgram(), kegiatanRepo().listKegiatan(), bidangAktif()]);
  const nama = new Map(bidang.map((b) => [b.id, b.nama]));
  const aktifIds = new Set(bidang.map((b) => b.id));
  const items: ProgramItem[] = program
    .filter((p) => aktifIds.has(p.bidangId))
    .map((p) => ({
      ...p,
      bidangNama: nama.get(p.bidangId) ?? "Bidang",
      jumlahKegiatan: kegiatan.filter((k) => k.programKerjaId === p.id).length,
      bolehUbah: !p.disahkan && can(user, "proker.kelola", { bidangId: p.bidangId }),
      bolehSahkan: !p.disahkan && can(user, "proker.sahkan"),
    }));
  return { items, bidang: bidang.map((b) => ({ id: b.id, nama: b.nama })), bidangBoleh: bidang.filter((b) => can(user, "proker.kelola", { bidangId: b.id })).map((b) => ({ id: b.id, nama: b.nama })) };
}

export async function buatProgram(user: Actor, input: unknown) {
  const v = parseInput(programBaruSchema, input);
  await authorize(user, "proker.kelola", { bidangId: v.bidangId });
  if (!(await bidangAktif()).some((b) => b.id === v.bidangId)) throw new AksiDitolakError("Bidang tidak ditemukan pada Periode aktif.", "bidangId");
  return withTransaction(async (u) => {
    const rec = await kegiatanRepo(u.db).insertProgram(v);
    await u.audit({ pelakuId: user.id, aksi: "program_kerja_dibuat", entitas: "program_kerja", entitasId: rec.id, sesudah: rec });
    return rec;
  });
}

export async function ubahProgram(user: Actor, input: unknown) {
  const v = parseInput(ubahProgramSchema, input);
  const sebelum = await kegiatanRepo().getProgram(v.id);
  if (!sebelum) throw new TidakDitemukanError("Program Kerja tidak ditemukan.");
  await authorize(user, "proker.kelola", { bidangId: sebelum.bidangId });
  await authorize(user, "proker.kelola", { bidangId: v.bidangId });
  if (sebelum.disahkan) throw new AksiDitolakError("Program Kerja yang sudah disahkan terkunci dan tidak dapat diubah.");
  const { id, ...patch } = v;
  await withTransaction(async (u) => {
    await kegiatanRepo(u.db).updateProgram(id, patch);
    await u.audit({ pelakuId: user.id, aksi: "program_kerja_diubah", entitas: "program_kerja", entitasId: id, sebelum, sesudah: { ...sebelum, ...patch } });
  });
}

/** Pengesahan oleh Ketua_DR dalam Rapat Kerja: mengunci isian dan mencatat tanggal (Req 10.2). */
export async function sahkanProgram(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(sahkanProgramSchema, input);
  await authorize(user, "proker.sahkan");
  const sebelum = await kegiatanRepo().getProgram(v.id);
  if (!sebelum) throw new TidakDitemukanError("Program Kerja tidak ditemukan.");
  if (sebelum.disahkan) throw new AksiDitolakError("Program Kerja ini sudah disahkan.");
  const tanggal = tanggalWIB(now);
  await withTransaction(async (u) => {
    await kegiatanRepo(u.db).sahkanProgram(v.id, tanggal);
    await u.audit({ pelakuId: user.id, aksi: "program_kerja_disahkan", entitas: "program_kerja", entitasId: v.id, sebelum: { disahkan: false, tanggalSah: null }, sesudah: { disahkan: true, tanggalSah: tanggal } });
  });
}

/* ---------------- Kegiatan, Reka_Kerja, laporan (Req 10.3, 10.4, 10.6) ---------------- */

export interface KegiatanItem extends KegiatanRecord {
  bidangNama: string | null;
  programNama: string | null;
  ketuaNama: string | null;
  jumlahReka: number;
  jumlahLaporan: number;
  bolehKelola: boolean;
}

async function perkayaKegiatan(user: Actor, daftar: readonly KegiatanRecord[], repo: KegiatanRepo): Promise<KegiatanItem[]> {
  const ids = daftar.map((k) => k.id);
  const [reka, laporan, bidang, program, anggota] = await Promise.all([repo.rekaPerKegiatan(ids), repo.listLaporan(ids), petaBidang(), repo.listProgram(), petaAnggota()]);
  const namaProgram = new Map(program.map((p) => [p.id, p.nama]));
  return daftar.map((k) => ({
    ...k,
    bidangNama: k.bidangId ? (bidang.get(k.bidangId) ?? null) : null,
    programNama: k.programKerjaId ? (namaProgram.get(k.programKerjaId) ?? null) : null,
    ketuaNama: k.ketuaRekaId ? (anggota.get(k.ketuaRekaId)?.nama ?? null) : null,
    jumlahReka: reka.get(k.id)?.anggota.length ?? 0,
    jumlahLaporan: laporan.filter((l) => l.kegiatanId === k.id).length,
    bolehKelola: bolehKelolaKegiatan(user, k),
  }));
}

export async function daftarKegiatan(user: Actor) {
  await authorize(user, "proker.baca");
  const repo = kegiatanRepo();
  const [daftar, opsi] = await Promise.all([repo.listKegiatan(), opsiFormKegiatan(user)]);
  return { items: await perkayaKegiatan(user, daftar, repo), ...opsi };
}

/** Pilihan formulir Kegiatan: Anggota aktif, Program_Kerja, dan Bidang yang boleh dikelola. */
export async function opsiFormKegiatan(user: Actor) {
  const [anggota, program, bidang] = await Promise.all([anggotaRepo().listAll({ status: ["aktif"] }), kegiatanRepo().listProgram(), bidangAktif()]);
  const bidangBoleh = bidang.filter((b) => can(user, "proker.kelola", { bidangId: b.id }));
  const idBoleh = new Set(bidangBoleh.map((b) => b.id));
  return {
    anggota: anggota.map((a) => ({ id: a.id, nama: a.nama })).sort((a, b) => a.nama.localeCompare(b.nama, "id")),
    program: program.filter((p) => idBoleh.has(p.bidangId)).map((p) => ({ id: p.id, nama: p.nama, bidangId: p.bidangId })),
    bidangBoleh: bidangBoleh.map((b) => ({ id: b.id, nama: b.nama })),
    bolehBuat: bidangBoleh.length > 0,
  };
}

export interface RekaItem {
  kegiatanId: string;
  kegiatanNama: string;
  status: StatusKegiatan;
  mulai: string;
  selesai: string;
  namaReka: string;
  ketuaNama: string | null;
  bidangNama: string | null;
  anggota: { anggotaId: string; nama: string; jabatan: string | null }[];
}

/** Susunan Reka_Kerja setiap Kegiatan. */
export async function daftarReka(user: Actor): Promise<RekaItem[]> {
  await authorize(user, "proker.baca");
  const repo = kegiatanRepo();
  const daftar = await repo.listKegiatan();
  const [reka, anggota, bidang] = await Promise.all([repo.rekaPerKegiatan(daftar.map((k) => k.id)), petaAnggota(), petaBidang()]);
  return daftar.map((k) => {
    const r = reka.get(k.id);
    return {
      kegiatanId: k.id,
      kegiatanNama: k.nama,
      status: k.status,
      mulai: k.mulai,
      selesai: k.selesai,
      namaReka: r?.reka.nama ?? `Reka Kerja ${k.nama}`,
      ketuaNama: k.ketuaRekaId ? (anggota.get(k.ketuaRekaId)?.nama ?? null) : null,
      bidangNama: k.bidangId ? (bidang.get(k.bidangId) ?? null) : null,
      anggota: (r?.anggota ?? []).map((a) => ({ anggotaId: a.anggotaId, nama: anggota.get(a.anggotaId)?.nama ?? "Anggota", jabatan: a.jabatan })),
    };
  });
}

export async function buatKegiatan(user: Actor, input: unknown) {
  const v = parseInput(kegiatanBaruSchema, input);
  const repo = kegiatanRepo();
  const program = v.programKerjaId ? await repo.getProgram(v.programKerjaId) : null;
  if (v.programKerjaId && !program) throw new AksiDitolakError("Program Kerja tidak ditemukan.", "programKerjaId");
  const bidangId = program?.bidangId ?? v.bidangId;
  await authorize(user, "proker.kelola", { bidangId });
  const anggota = await petaAnggota();
  const ketua = anggota.get(v.ketuaRekaId);
  if (!ketua || ketua.status !== "aktif") throw new AksiDitolakError("Ketua Reka Kerja harus Anggota aktif.", "ketuaRekaId");
  const susunan = new Map<string, string | null>();
  for (const a of v.anggotaReka) {
    if (anggota.get(a.anggotaId)?.status !== "aktif") throw new AksiDitolakError("Susunan Reka Kerja hanya berisi Anggota aktif.", "anggotaReka");
    susunan.set(a.anggotaId, a.jabatan);
  }
  if (!susunan.has(ketua.id)) susunan.set(ketua.id, "Ketua");
  if (susunan.size < 2) throw new AksiDitolakError("Susunan Reka Kerja minimal berisi Ketua dan satu anggota.", "anggotaReka");
  return withTransaction(async (u) => {
    const rec = await kegiatanRepo(u.db).insertKegiatan(
      { programKerjaId: v.programKerjaId, bidangId, nama: v.nama, mulai: v.mulai, selesai: v.selesai, lokasi: v.lokasi, ketuaRekaId: v.ketuaRekaId },
      { nama: v.namaReka, anggota: [...susunan].map(([anggotaId, jabatan]) => ({ anggotaId, jabatan })) },
    );
    await u.audit({ pelakuId: user.id, aksi: "kegiatan_dibuat", entitas: "kegiatan", entitasId: rec.id, sesudah: { ...rec, jumlahReka: susunan.size } });
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota([...susunan.keys()]), kategori: "tugas", judul: `Anda masuk Reka Kerja: ${rec.nama}`, isi: `${rec.mulai} s.d. ${rec.selesai} · ${rec.lokasi ?? "Lokasi menyusul"}`, tautan: "/pengurus/program/reka-kerja" },
      { db: u.db },
    );
    return rec;
  });
}

/** Buat Tugas otomatis di dalam transaksi pemanggil; Tugas yang sama (judul + kegiatan/penerima) tidak digandakan. */
async function buatTugasOtomatis(
  u: UnitOfWork,
  pelakuId: string | null,
  v: { definisi: TugasOtomatis; penerimaId: string; kegiatanId: string | null; bidangId: string | null; judulTambahan: string; deskripsi: string },
  now: Date,
) {
  const repo = tugasRepo(u.db);
  const judul = `${v.definisi.judul}: ${v.judulTambahan}`;
  const ada = (await repo.list({ penerimaId: v.penerimaId })).some((t) => t.judul === judul);
  if (ada) return null;
  const rec = await repo.insert({ judul, deskripsi: v.deskripsi, penerimaId: v.penerimaId, pemberiId: pelakuId, tenggat: v.definisi.tenggat, kegiatanId: v.kegiatanId, bidangId: v.bidangId, rapatId: null });
  await u.audit({ pelakuId, aksi: "tugas_otomatis_dibuat", entitas: "tugas", entitasId: rec.id, sesudah: { judul, penerimaId: v.penerimaId, tenggat: v.definisi.tenggat } });
  await kirimNotifikasi(
    { userIds: await userIdsDariAnggota([v.penerimaId]), kategori: "tugas", judul: `Tugas baru: ${judul}`, isi: v.deskripsi, tautan: "/anggota/tugas" },
    { db: u.db, now },
  );
  return rec;
}

/**
 * Ubah status Kegiatan (Req 10.4). Saat berstatus Selesai, dibuat Tugas "Rapat Evaluasi Reka Kerja" (H+7) dan
 * "Unggah LPJ Kegiatan" (H+30) bagi Ketua_Reka_Kerja (Req 10.5).
 */
export async function ubahStatusKegiatan(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(statusKegiatanSchema, input);
  const repo = kegiatanRepo();
  const k = await repo.getKegiatan(v.id);
  if (!k) throw new TidakDitemukanError("Kegiatan tidak ditemukan.");
  await authorize(user, "proker.kelola", scopeKegiatan(k));
  if (!transisiKegiatanBoleh(k.status, v.status)) throw new AksiDitolakError(`Status ${k.status} tidak dapat diubah menjadi ${v.status}.`, "status");
  return withTransaction(async (u) => {
    await kegiatanRepo(u.db).setStatus(k.id, v.status);
    await u.audit({ pelakuId: user.id, aksi: "kegiatan_status_diubah", entitas: "kegiatan", entitasId: k.id, sebelum: { status: k.status }, sesudah: { status: v.status } });
    let tugasDibuat = 0;
    if (v.status === "Selesai" && k.ketuaRekaId) {
      for (const definisi of tugasPascaKegiatan(k.selesai)) {
        const t = await buatTugasOtomatis(u, user.id, { definisi, penerimaId: k.ketuaRekaId, kegiatanId: k.id, bidangId: k.bidangId, judulTambahan: k.nama, deskripsi: "Dibuat otomatis saat Kegiatan berstatus Selesai." }, now);
        if (t) tugasDibuat++;
      }
    }
    return { status: v.status, tugasDibuat };
  });
}

export interface LaporanItem {
  id: string;
  kegiatanId: string;
  kegiatanNama: string;
  teks: string;
  /** Tautan foto bertanda tangan (mode db); null di mode demo atau tanpa foto. */
  fotoUrl: string | null;
  adaFoto: boolean;
  waktu: string;
  oleh: string | null;
}

/** Linimasa laporan perkembangan Kegiatan_Berlangsung untuk Portal_Pengurus dan Portal_Pembina (Req 10.6). */
export async function linimasaKegiatan(user: Actor, opsi: { semuaStatus?: boolean } = {}) {
  await authorize(user, "proker.baca");
  const repo = kegiatanRepo();
  const aktif = await repo.listKegiatan({ status: opsi.semuaStatus ? undefined : ["Berlangsung"] });
  const laporan = await repo.listLaporan(aktif.map((k) => k.id));
  const nama = new Map(aktif.map((k) => [k.id, k.nama]));
  const org = organisasiRepo();
  const akun = new Map<string, string>();
  for (const id of new Set(laporan.map((l) => l.olehId).filter((x): x is string => Boolean(x)))) {
    const a = await org.getAkun(id);
    if (a) akun.set(id, a.nama);
  }
  const items: LaporanItem[] = [];
  for (const l of laporan) {
    let fotoUrl: string | null = null;
    if (l.fotoPath && usesDatabase()) {
      try {
        fotoUrl = await createSignedDownloadUrl("bukti", l.fotoPath);
      } catch {
        fotoUrl = null;
      }
    }
    items.push({ id: l.id, kegiatanId: l.kegiatanId, kegiatanNama: nama.get(l.kegiatanId) ?? "Kegiatan", teks: l.teks, fotoUrl, adaFoto: Boolean(l.fotoPath), waktu: l.waktu.toISOString(), oleh: l.olehId ? (akun.get(l.olehId) ?? null) : null });
  }
  const berlangsung = aktif.filter((k) => k.status === "Berlangsung");
  return { items, kegiatan: await perkayaKegiatan(user, berlangsung, repo) };
}

/** Mode db: Supabase Storage; mode demo: hanya divalidasi, berkas tidak disimpan. */
async function simpanFoto(kegiatanId: string, file: BerkasMasuk | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  try {
    if (usesDatabase()) return (await uploadFile("bukti", file, ["laporan", kegiatanId])).path;
    const bytes = await isiBerkas(file);
    const cek = validateUpload("bukti", { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
    if (!cek.ok) throw new UploadRejectedError(cek.message);
    if (cek.kind === "pdf") throw new UploadRejectedError("Foto harus berformat JPG atau PNG.");
    return `demo/laporan/${kegiatanId}/${crypto.randomUUID()}.${cek.kind}`;
  } catch (error) {
    if (error instanceof UploadRejectedError) throw new AksiDitolakError(error.message, "foto");
    throw error;
  }
}

/** Perbarui laporan perkembangan Kegiatan_Berlangsung beserta foto opsional (Req 10.6). */
export async function tambahLaporan(user: Actor, input: unknown, foto: BerkasMasuk | null = null, now = new Date()) {
  const v = parseInput(laporanSchema, input);
  const k = await kegiatanRepo().getKegiatan(v.kegiatanId);
  if (!k) throw new TidakDitemukanError("Kegiatan tidak ditemukan.");
  await authorize(user, "proker.kelola", scopeKegiatan(k));
  if (k.status !== "Berlangsung") throw new AksiDitolakError("Laporan perkembangan hanya dapat ditambahkan pada Kegiatan yang berstatus Berlangsung.");
  const fotoPath = await simpanFoto(k.id, foto);
  return withTransaction(async (u) => {
    const rec = await kegiatanRepo(u.db).insertLaporan({ kegiatanId: k.id, teks: v.teks, fotoPath, olehId: user.id }, now);
    await u.audit({ pelakuId: user.id, aksi: "laporan_kegiatan_ditambah", entitas: "laporan_perkembangan", entitasId: rec.id, sesudah: { kegiatanId: k.id, adaFoto: Boolean(fotoPath) } });
    return rec;
  });
}

/* ---------------- Delegasi_Racana (Req 10.7) ---------------- */

export interface DelegasiItem extends DelegasiRecord {
  anggotaNama: string;
  bidangNama: string | null;
}

export async function daftarDelegasi(user: Actor) {
  await authorize(user, "proker.baca");
  const [daftar, anggota, bidang, opsi] = await Promise.all([kegiatanRepo().listDelegasi(), petaAnggota(), petaBidang(), opsiFormKegiatan(user)]);
  const tugas = await tugasRepo().list({});
  const items: (DelegasiItem & { tugasLpj: { id: string; status: string; tenggat: Date } | null })[] = daftar.map((d) => {
    const a = anggota.get(d.anggotaId);
    const t = tugas.find((x) => x.penerimaId === d.anggotaId && x.judul.endsWith(`: ${d.namaKegiatanLuar}`) && x.judul.startsWith("Unggah LPJ Delegasi"));
    return { ...d, anggotaNama: a?.nama ?? "Anggota", bidangNama: a?.bidangId ? (bidang.get(a.bidangId) ?? null) : null, tugasLpj: t ? { id: t.id, status: t.status, tenggat: t.tenggat } : null };
  });
  return { items, anggota: opsi.anggota, bolehBuat: opsi.bolehBuat };
}

/** Tunjuk Delegasi_Racana: membuat Tugas "Unggah LPJ Delegasi" bertenggat 21 hari setelah kegiatan selesai. */
export async function tambahDelegasi(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(delegasiSchema, input);
  const anggota = (await petaAnggota()).get(v.anggotaId);
  if (!anggota || anggota.status !== "aktif") throw new AksiDitolakError("Delegasi harus Anggota aktif.", "anggotaId");
  await authorize(user, "proker.kelola", { bidangId: anggota.bidangId });
  return withTransaction(async (u) => {
    const rec = await kegiatanRepo(u.db).insertDelegasi({ kegiatanId: null, namaKegiatanLuar: v.namaKegiatanLuar, anggotaId: v.anggotaId, suratTugasPath: null, tanggalSelesai: v.tanggalSelesai });
    await u.audit({ pelakuId: user.id, aksi: "delegasi_ditunjuk", entitas: "delegasi", entitasId: rec.id, sesudah: rec });
    const tugas = await buatTugasOtomatis(
      u,
      user.id,
      { definisi: tugasDelegasi(v.tanggalSelesai), penerimaId: v.anggotaId, kegiatanId: null, bidangId: anggota.bidangId, judulTambahan: v.namaKegiatanLuar, deskripsi: "Dibuat otomatis saat Anggota ditunjuk sebagai Delegasi Racana." },
      now,
    );
    await kirimNotifikasi(
      { userIds: await userIdsDariAnggota([v.anggotaId]), kategori: "tugas", judul: `Anda ditunjuk sebagai Delegasi Racana: ${v.namaKegiatanLuar}`, isi: "Unggah LPJ delegasi paling lambat 21 hari setelah kegiatan selesai.", tautan: "/anggota/tugas" },
      { db: u.db, now },
    );
    return { delegasi: rec, tugas };
  });
}
