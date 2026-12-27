/**
 * Repositori organisasi (Periode, Bidang, akun, Peran, pengaturan). Dua implementasi dengan
 * antarmuka sama: Drizzle (mode db) dan memori (mode demo). Service memilih lewat `organisasiRepo()`.
 */
import { and, asc, desc, eq, inArray, isNull, notInArray, or, gt } from "drizzle-orm";
import type { Role } from "@/lib/authz/roles";
import { anggota, appUser, bidang, bobotKeaktifan, peranAssignment, pengaturanSistem, periode } from "@/lib/db/schema";
import { demoAnggota } from "../demo/seed/anggota";
import { demoOrganisasi } from "../demo/seed/organisasi";
import { defineDemoCollection, newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import { bacaJadwal, pendaftaranEfektif } from "./jadwal-pendaftaran";
import {
  type AkunRecord,
  type BidangRecord,
  hariIni,
  PENGATURAN_BAWAAN,
  type PengaturanSistem,
  type PeranRecord,
  type PeriodeRecord,
} from "./types";

/** Kunci `pengaturan_sistem` tambahan milik modul organisasi (tanpa perubahan skema). */
export const KUNCI_TAMBAHAN = {
  /** Peta `{ [userId]: nama }` untuk akun yang belum tertaut ke data Anggota. */
  namaAkun: "nama_akun",
  jadwalPendaftaran: "jadwal_pendaftaran",
  rencanaKepengurusan: "rencana_kepengurusan",
} as const;

export interface OrganisasiRepo {
  listPeriode(): Promise<PeriodeRecord[]>;
  periodeAktif(): Promise<PeriodeRecord | null>;
  getPeriode(id: string): Promise<PeriodeRecord | null>;
  listBidang(periodeId: string): Promise<BidangRecord[]>;
  getBidang(id: string): Promise<BidangRecord | null>;
  listAkun(): Promise<AkunRecord[]>;
  getAkun(id: string): Promise<AkunRecord | null>;
  findAkunByEmail(email: string): Promise<AkunRecord | null>;
  /** Seluruh Peran (berlaku dan berakhir); filter `userId` opsional. */
  listPeran(userId?: string): Promise<PeranRecord[]>;
  /** Pengaturan sistem; `pendaftaranDibuka` sudah memperhitungkan jadwal buka/tutup. */
  pengaturan(): Promise<PengaturanSistem>;
  /** Nilai mentah satu kunci `pengaturan_sistem` (null bila tidak ada). */
  ambilNilai(kunci: string): Promise<unknown>;
  simpanNilai(kunci: string, nilai: unknown, olehId: string | null): Promise<void>;
  hapusNilai(kunci: string): Promise<void>;

  insertPeriode(v: Omit<PeriodeRecord, "id">): Promise<PeriodeRecord>;
  /** Nonaktifkan semua Periode lain lalu aktifkan `id`. */
  aktifkanPeriode(id: string): Promise<void>;
  /** Akhiri (selesai = tanggal) Peran berlaku yang tidak termasuk `pertahankan`. Mengembalikan Peran yang diakhiri. */
  akhiriPeranKecuali(pertahankan: readonly Role[], tanggal: string): Promise<PeranRecord[]>;
  insertBidang(v: Omit<BidangRecord, "id">): Promise<BidangRecord>;
  updateBidang(id: string, patch: Partial<Pick<BidangRecord, "nama" | "kepalaAnggotaId">>): Promise<void>;
  insertPeran(v: Omit<PeranRecord, "id">): Promise<PeranRecord>;
  akhiriPeran(id: string, tanggal: string): Promise<void>;
  insertAkun(v: AkunRecord): Promise<void>;
  setStatusAkun(id: string, status: AkunRecord["status"]): Promise<void>;
  /** Simpan nama tampilan akun (dipakai bila akun belum tertaut ke data Anggota). */
  simpanNamaAkun(id: string, nama: string, olehId: string | null): Promise<void>;
  simpanPengaturan(patch: Partial<PengaturanSistem>, olehId: string): Promise<void>;
}

/* ---------------- demo ---------------- */

/** Kunci tambahan mode demo; ikut dipulihkan `demoTransaction` bila aksi gagal. */
const demoNilai = defineDemoCollection<{ nilai: Record<string, unknown> }>("organisasi-nilai", () => ({ nilai: {} }));

const demoRepo: OrganisasiRepo = {
  async listPeriode() {
    return [...demoOrganisasi().periode].sort((a, b) => b.mulai.localeCompare(a.mulai));
  },
  async periodeAktif() {
    return demoOrganisasi().periode.find((p) => p.aktif) ?? null;
  },
  async getPeriode(id) {
    return demoOrganisasi().periode.find((p) => p.id === id) ?? null;
  },
  async listBidang(periodeId) {
    return demoOrganisasi().bidang.filter((b) => b.periodeId === periodeId);
  },
  async getBidang(id) {
    return demoOrganisasi().bidang.find((b) => b.id === id) ?? null;
  },
  async listAkun() {
    return demoOrganisasi().akun.map((a) => ({ ...a }));
  },
  async getAkun(id) {
    const a = demoOrganisasi().akun.find((x) => x.id === id);
    return a ? { ...a } : null;
  },
  async findAkunByEmail(email) {
    const e = email.toLowerCase();
    const a = demoOrganisasi().akun.find((x) => x.email.toLowerCase() === e);
    return a ? { ...a } : null;
  },
  async listPeran(userId) {
    return demoOrganisasi().peran.filter((p) => !userId || p.userId === userId);
  },
  async pengaturan() {
    const p = structuredClone(demoOrganisasi().pengaturan);
    const jadwal = bacaJadwal(demoNilai().nilai[KUNCI_TAMBAHAN.jadwalPendaftaran]);
    return { ...p, pendaftaranDibuka: pendaftaranEfektif(p.pendaftaranDibuka, jadwal, hariIni()) };
  },
  async ambilNilai(kunci) {
    const v = demoNilai().nilai[kunci];
    return v === undefined ? null : structuredClone(v);
  },
  async simpanNilai(kunci, nilai) {
    demoNilai().nilai[kunci] = structuredClone(nilai);
  },
  async hapusNilai(kunci) {
    delete demoNilai().nilai[kunci];
  },
  async insertPeriode(v) {
    const rec = { ...v, id: newId() };
    demoOrganisasi().periode.push(rec);
    return rec;
  },
  async aktifkanPeriode(id) {
    for (const p of demoOrganisasi().periode) p.aktif = p.id === id;
  },
  async akhiriPeranKecuali(pertahankan, tanggal) {
    const ended: PeranRecord[] = [];
    for (const p of demoOrganisasi().peran) {
      if ((p.selesai === null || p.selesai > tanggal) && !pertahankan.includes(p.role)) {
        p.selesai = tanggal < p.mulai ? p.mulai : tanggal;
        ended.push({ ...p });
      }
    }
    return ended;
  },
  async insertBidang(v) {
    const rec = { ...v, id: newId() };
    demoOrganisasi().bidang.push(rec);
    return rec;
  },
  async updateBidang(id, patch) {
    const b = demoOrganisasi().bidang.find((x) => x.id === id);
    if (b) Object.assign(b, patch);
  },
  async insertPeran(v) {
    const rec = { ...v, id: newId() };
    demoOrganisasi().peran.push(rec);
    return rec;
  },
  async akhiriPeran(id, tanggal) {
    const p = demoOrganisasi().peran.find((x) => x.id === id);
    if (p) p.selesai = tanggal < p.mulai ? p.mulai : tanggal;
  },
  async insertAkun(v) {
    demoOrganisasi().akun.push({ ...v });
  },
  async setStatusAkun(id, status) {
    const a = demoOrganisasi().akun.find((x) => x.id === id);
    if (a) a.status = status;
  },
  async simpanNamaAkun(id, nama) {
    const a = demoOrganisasi().akun.find((x) => x.id === id);
    if (a) a.nama = nama;
  },
  async simpanPengaturan(patch) {
    const s = demoOrganisasi();
    s.pengaturan = { ...s.pengaturan, ...structuredClone(patch) };
  },
};

/* ---------------- db ---------------- */

const KUNCI = {
  ambangTidakAktif: "ambang_tidak_aktif",
  jendelaPenilaianHari: "jendela_penilaian_hari",
  formatNomorSurat: "format_nomor_surat",
  mediaSosial: "media_sosial",
  pendaftaranDibuka: "pendaftaran_dibuka",
} as const;

function dbRepo(db: DbExecutor): OrganisasiRepo {
  const periodeCols = { id: periode.id, nama: periode.nama, mulai: periode.mulai, selesai: periode.selesai, aktif: periode.aktif };
  const bidangCols = { id: bidang.id, periodeId: bidang.periodeId, kode: bidang.kode, nama: bidang.nama, kepalaAnggotaId: bidang.kepalaAnggotaId };
  const peranCols = {
    id: peranAssignment.id,
    userId: peranAssignment.userId,
    role: peranAssignment.role,
    bidangId: peranAssignment.bidangId,
    periodeId: peranAssignment.periodeId,
    mulai: peranAssignment.mulai,
    selesai: peranAssignment.selesai,
  };
  const akunQuery = () =>
    db
      .select({ id: appUser.id, email: appUser.email, status: appUser.status, nama: anggota.nama, lastLoginAt: appUser.lastLoginAt })
      .from(appUser)
      .leftJoin(anggota, eq(anggota.userId, appUser.id));

  async function ambil(kunci: string): Promise<unknown> {
    const [r] = await db.select({ nilai: pengaturanSistem.nilai }).from(pengaturanSistem).where(eq(pengaturanSistem.kunci, kunci)).limit(1);
    return r?.nilai ?? null;
  }
  async function simpan(kunci: string, nilai: unknown, olehId: string | null) {
    await db
      .insert(pengaturanSistem)
      .values({ kunci, nilai, diubahOleh: olehId, diubahPada: new Date() })
      .onConflictDoUpdate({ target: pengaturanSistem.kunci, set: { nilai, diubahOleh: olehId, diubahPada: new Date() } });
  }
  async function petaNama(): Promise<Record<string, string>> {
    const v = await ambil(KUNCI_TAMBAHAN.namaAkun);
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  }
  // Urutan nama: buku induk Anggota → nama yang diketik Admin saat membuat akun → bagian depan email.
  const toAkun = (
    r: { id: string; email: string; status: AkunRecord["status"]; nama: string | null; lastLoginAt: Date | null },
    nama: Record<string, string>,
  ): AkunRecord => ({
    id: r.id,
    email: r.email,
    status: r.status,
    nama: r.nama ?? nama[r.id] ?? r.email.split("@")[0] ?? r.email,
    terakhirMasuk: r.lastLoginAt ? r.lastLoginAt.toISOString() : null,
  });

  return {
    async listPeriode() {
      return db.select(periodeCols).from(periode).orderBy(desc(periode.mulai));
    },
    async periodeAktif() {
      const [p] = await db.select(periodeCols).from(periode).where(eq(periode.aktif, true)).limit(1);
      return p ?? null;
    },
    async getPeriode(id) {
      const [p] = await db.select(periodeCols).from(periode).where(eq(periode.id, id)).limit(1);
      return p ?? null;
    },
    async listBidang(periodeId) {
      return db.select(bidangCols).from(bidang).where(eq(bidang.periodeId, periodeId)).orderBy(asc(bidang.nama));
    },
    async getBidang(id) {
      const [b] = await db.select(bidangCols).from(bidang).where(eq(bidang.id, id)).limit(1);
      return b ?? null;
    },
    async listAkun() {
      const [rows, nama] = await Promise.all([akunQuery().orderBy(asc(appUser.email)), petaNama()]);
      return rows.map((r) => toAkun(r, nama));
    },
    async getAkun(id) {
      const [[r], nama] = await Promise.all([akunQuery().where(eq(appUser.id, id)).limit(1), petaNama()]);
      return r ? toAkun(r, nama) : null;
    },
    async findAkunByEmail(email) {
      const [rows, nama] = await Promise.all([akunQuery(), petaNama()]);
      const r = rows.find((x) => x.email.toLowerCase() === email.toLowerCase());
      return r ? toAkun(r, nama) : null;
    },
    async listPeran(userId) {
      const q = db.select(peranCols).from(peranAssignment);
      return userId ? q.where(eq(peranAssignment.userId, userId)) : q;
    },
    async pengaturan() {
      const rows = await db.select().from(pengaturanSistem);
      const get = (k: string) => rows.find((r) => r.kunci === k)?.nilai;
      const [bobot] = await db.select().from(bobotKeaktifan).orderBy(desc(bobotKeaktifan.berlakuMulai)).limit(1);
      const num = (v: unknown, d: number) => (typeof v === "number" ? v : d);
      const media = get(KUNCI.mediaSosial);
      const jadwal = bacaJadwal(get(KUNCI_TAMBAHAN.jadwalPendaftaran));
      return {
        ambangTidakAktif: num(get(KUNCI.ambangTidakAktif), PENGATURAN_BAWAAN.ambangTidakAktif),
        jendelaPenilaianHari: num(get(KUNCI.jendelaPenilaianHari), PENGATURAN_BAWAAN.jendelaPenilaianHari),
        formatNomorSurat: typeof get(KUNCI.formatNomorSurat) === "string" ? (get(KUNCI.formatNomorSurat) as string) : PENGATURAN_BAWAAN.formatNomorSurat,
        bobot: bobot ? { kehadiran: bobot.presensi, tugas: bobot.tugas, rekaKerja: bobot.rekaKerja, iuran: bobot.iuran } : PENGATURAN_BAWAAN.bobot,
        mediaSosial: { ...PENGATURAN_BAWAAN.mediaSosial, ...(media && typeof media === "object" ? (media as object) : {}) },
        pendaftaranDibuka: pendaftaranEfektif(get(KUNCI.pendaftaranDibuka) === true, jadwal, hariIni()),
      };
    },
    ambilNilai: ambil,
    simpanNilai: simpan,
    async hapusNilai(kunci) {
      await db.delete(pengaturanSistem).where(eq(pengaturanSistem.kunci, kunci));
    },
    async insertPeriode(v) {
      const [p] = await db.insert(periode).values({ ...v, aktif: false }).returning(periodeCols);
      return p!;
    },
    async aktifkanPeriode(id) {
      await db.update(periode).set({ aktif: false }).where(eq(periode.aktif, true));
      await db.update(periode).set({ aktif: true }).where(eq(periode.id, id));
    },
    async akhiriPeranKecuali(pertahankan, tanggal) {
      return db
        .update(peranAssignment)
        .set({ selesai: tanggal })
        .where(
          and(
            notInArray(peranAssignment.role, [...pertahankan]),
            or(isNull(peranAssignment.selesai), gt(peranAssignment.selesai, tanggal)),
          ),
        )
        .returning(peranCols);
    },
    async insertBidang(v) {
      const [b] = await db.insert(bidang).values(v).returning(bidangCols);
      return b!;
    },
    async updateBidang(id, patch) {
      await db.update(bidang).set(patch).where(eq(bidang.id, id));
    },
    async insertPeran(v) {
      const [p] = await db.insert(peranAssignment).values(v).returning(peranCols);
      return p!;
    },
    async akhiriPeran(id, tanggal) {
      await db.update(peranAssignment).set({ selesai: tanggal }).where(eq(peranAssignment.id, id));
    },
    async insertAkun(v) {
      // Trigger migrasi 0001 dapat sudah membuat app_user dari auth.users.
      await db.insert(appUser).values({ id: v.id, email: v.email, status: v.status }).onConflictDoNothing({ target: appUser.id });
      if (v.nama.trim()) {
        const nama = await petaNama();
        await simpan(KUNCI_TAMBAHAN.namaAkun, { ...nama, [v.id]: v.nama.trim() }, null);
      }
    },
    async setStatusAkun(id, status) {
      await db.update(appUser).set({ status }).where(eq(appUser.id, id));
    },
    async simpanNamaAkun(id, nama, olehId) {
      const peta = await petaNama();
      await simpan(KUNCI_TAMBAHAN.namaAkun, { ...peta, [id]: nama.trim() }, olehId);
    },
    async simpanPengaturan(patch, olehId) {
      const entries: [string, unknown][] = [];
      if (patch.ambangTidakAktif !== undefined) entries.push([KUNCI.ambangTidakAktif, patch.ambangTidakAktif]);
      if (patch.jendelaPenilaianHari !== undefined) entries.push([KUNCI.jendelaPenilaianHari, patch.jendelaPenilaianHari]);
      if (patch.formatNomorSurat !== undefined) entries.push([KUNCI.formatNomorSurat, patch.formatNomorSurat]);
      if (patch.mediaSosial !== undefined) entries.push([KUNCI.mediaSosial, patch.mediaSosial]);
      if (patch.pendaftaranDibuka !== undefined) entries.push([KUNCI.pendaftaranDibuka, patch.pendaftaranDibuka]);
      for (const [kunci, nilai] of entries) await simpan(kunci, nilai, olehId);
      if (patch.bobot) {
        const b = patch.bobot;
        await db.insert(bobotKeaktifan).values({ presensi: b.kehadiran, tugas: b.tugas, rekaKerja: b.rekaKerja, iuran: b.iuran, diubahOleh: olehId });
      }
    },
  };
}

/** Repositori sesuai mode data. Di dalam transaksi, berikan `u.db`. */
export function organisasiRepo(db?: DbExecutor | null): OrganisasiRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}

/** Nama Anggota untuk daftar ID (dipakai tampilan Kepala Bidang). */
export async function namaAnggota(ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  if (!usesDatabase()) return new Map(demoAnggota().anggota.filter((a) => ids.includes(a.id)).map((a) => [a.id, a.nama]));
  const rows = await readExecutor()!.select({ id: anggota.id, nama: anggota.nama }).from(anggota).where(inArray(anggota.id, [...ids]));
  return new Map(rows.map((r) => [r.id, r.nama]));
}
