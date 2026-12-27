/** Repositori Modul Kegiatan: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { delegasi, kegiatan, laporanPerkembangan, programKerja, rekaAnggota, rekaKerja } from "@/lib/db/schema";
import { demoKegiatan } from "../demo/seed/kegiatan";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { DelegasiRecord, KegiatanBaru, KegiatanRecord, LaporanRecord, ProgramKerjaBaru, ProgramKerjaRecord, RekaAnggotaRecord, RekaKerjaRecord, StatusKegiatan } from "./types";

export interface SusunanReka {
  nama: string;
  anggota: readonly { anggotaId: string; jabatan: string | null }[];
}

export interface RekaLengkap {
  reka: RekaKerjaRecord;
  anggota: RekaAnggotaRecord[];
}

export interface KeterlibatanRekaRecord {
  anggotaId: string;
  kegiatanId: string;
  mulai: string;
  selesai: string;
  status: StatusKegiatan;
}

export interface KegiatanFilter {
  status?: readonly StatusKegiatan[];
  bidangId?: string;
}

export interface KegiatanRepo {
  listProgram(filter?: { bidangId?: string }): Promise<ProgramKerjaRecord[]>;
  getProgram(id: string): Promise<ProgramKerjaRecord | null>;
  insertProgram(v: ProgramKerjaBaru): Promise<ProgramKerjaRecord>;
  updateProgram(id: string, patch: Partial<ProgramKerjaBaru>): Promise<void>;
  sahkanProgram(id: string, tanggal: string): Promise<void>;

  listKegiatan(filter?: KegiatanFilter): Promise<KegiatanRecord[]>;
  getKegiatan(id: string): Promise<KegiatanRecord | null>;
  insertKegiatan(v: KegiatanBaru, susunan: SusunanReka): Promise<KegiatanRecord>;
  setStatus(id: string, status: StatusKegiatan): Promise<void>;
  rekaPerKegiatan(kegiatanIds: readonly string[]): Promise<Map<string, RekaLengkap>>;
  /** Keterlibatan Anggota pada Reka_Kerja (anggota susunan + Ketua_Reka_Kerja), untuk Skor_Keaktifan. */
  keterlibatanReka(): Promise<KeterlibatanRekaRecord[]>;

  listLaporan(kegiatanIds?: readonly string[]): Promise<LaporanRecord[]>;
  insertLaporan(v: Omit<LaporanRecord, "id" | "waktu">, waktu: Date): Promise<LaporanRecord>;

  listDelegasi(): Promise<DelegasiRecord[]>;
  insertDelegasi(v: Omit<DelegasiRecord, "id" | "createdAt">): Promise<DelegasiRecord>;
}

/* ---------------- demo ---------------- */

const demoRepo: KegiatanRepo = {
  async listProgram(f = {}) {
    return demoKegiatan()
      .program.filter((p) => !f.bidangId || p.bidangId === f.bidangId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  },
  async getProgram(id) {
    const p = demoKegiatan().program.find((x) => x.id === id);
    return p ? { ...p } : null;
  },
  async insertProgram(v) {
    const rec: ProgramKerjaRecord = { ...v, id: newId(), disahkan: false, tanggalSah: null, createdAt: new Date() };
    demoKegiatan().program.push(rec);
    return rec;
  },
  async updateProgram(id, patch) {
    const p = demoKegiatan().program.find((x) => x.id === id);
    if (p) Object.assign(p, patch);
  },
  async sahkanProgram(id, tanggal) {
    const p = demoKegiatan().program.find((x) => x.id === id);
    if (p) Object.assign(p, { disahkan: true, tanggalSah: tanggal });
  },

  async listKegiatan(f = {}) {
    return demoKegiatan()
      .kegiatan.filter((k) => (!f.status || f.status.includes(k.status)) && (!f.bidangId || k.bidangId === f.bidangId))
      .sort((a, b) => b.mulai.localeCompare(a.mulai));
  },
  async getKegiatan(id) {
    const k = demoKegiatan().kegiatan.find((x) => x.id === id);
    return k ? { ...k } : null;
  },
  async insertKegiatan(v, susunan) {
    const d = demoKegiatan();
    const rec: KegiatanRecord = { ...v, id: newId(), status: "Direncanakan", createdAt: new Date() };
    d.kegiatan.push(rec);
    const rk: RekaKerjaRecord = { id: newId(), kegiatanId: rec.id, nama: susunan.nama, createdAt: new Date() };
    d.reka.push(rk);
    for (const a of susunan.anggota) d.rekaAnggota.push({ rekaKerjaId: rk.id, anggotaId: a.anggotaId, jabatan: a.jabatan });
    return rec;
  },
  async setStatus(id, status) {
    const k = demoKegiatan().kegiatan.find((x) => x.id === id);
    if (k) k.status = status;
  },
  async rekaPerKegiatan(ids) {
    const d = demoKegiatan();
    const out = new Map<string, RekaLengkap>();
    for (const r of d.reka.filter((x) => ids.includes(x.kegiatanId))) out.set(r.kegiatanId, { reka: r, anggota: d.rekaAnggota.filter((a) => a.rekaKerjaId === r.id) });
    return out;
  },
  async keterlibatanReka() {
    const d = demoKegiatan();
    const out: KeterlibatanRekaRecord[] = [];
    for (const k of d.kegiatan) {
      const ids = new Set<string>(k.ketuaRekaId ? [k.ketuaRekaId] : []);
      const rk = d.reka.find((r) => r.kegiatanId === k.id);
      if (rk) for (const a of d.rekaAnggota.filter((x) => x.rekaKerjaId === rk.id)) ids.add(a.anggotaId);
      for (const anggotaId of ids) out.push({ anggotaId, kegiatanId: k.id, mulai: k.mulai, selesai: k.selesai, status: k.status });
    }
    return out;
  },

  async listLaporan(ids) {
    return demoKegiatan()
      .laporan.filter((l) => !ids || ids.includes(l.kegiatanId))
      .sort((a, b) => b.waktu.getTime() - a.waktu.getTime());
  },
  async insertLaporan(v, waktu) {
    const rec: LaporanRecord = { ...v, id: newId(), waktu };
    demoKegiatan().laporan.push(rec);
    return rec;
  },

  async listDelegasi() {
    return [...demoKegiatan().delegasi].sort((a, b) => b.tanggalSelesai.localeCompare(a.tanggalSelesai));
  },
  async insertDelegasi(v) {
    const rec: DelegasiRecord = { ...v, id: newId(), createdAt: new Date() };
    demoKegiatan().delegasi.push(rec);
    return rec;
  },
};

/* ---------------- db ---------------- */

function dbRepo(db: DbExecutor): KegiatanRepo {
  return {
    async listProgram(f = {}) {
      return db.select().from(programKerja).where(f.bidangId ? eq(programKerja.bidangId, f.bidangId) : undefined).orderBy(asc(programKerja.createdAt));
    },
    async getProgram(id) {
      const [p] = await db.select().from(programKerja).where(eq(programKerja.id, id)).limit(1);
      return p ?? null;
    },
    async insertProgram(v) {
      const [p] = await db.insert(programKerja).values(v).returning();
      return p!;
    },
    async updateProgram(id, patch) {
      await db.update(programKerja).set(patch).where(eq(programKerja.id, id));
    },
    async sahkanProgram(id, tanggal) {
      await db.update(programKerja).set({ disahkan: true, tanggalSah: tanggal }).where(eq(programKerja.id, id));
    },

    async listKegiatan(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.status && f.status.length > 0) c.push(inArray(kegiatan.status, [...f.status]));
      if (f.bidangId) c.push(eq(kegiatan.bidangId, f.bidangId));
      return db.select().from(kegiatan).where(c.length ? and(...c) : undefined).orderBy(desc(kegiatan.mulai));
    },
    async getKegiatan(id) {
      const [k] = await db.select().from(kegiatan).where(eq(kegiatan.id, id)).limit(1);
      return k ?? null;
    },
    async insertKegiatan(v, susunan) {
      const [k] = await db.insert(kegiatan).values(v).returning();
      const [rk] = await db.insert(rekaKerja).values({ kegiatanId: k!.id, nama: susunan.nama }).returning();
      if (susunan.anggota.length > 0) await db.insert(rekaAnggota).values(susunan.anggota.map((a) => ({ rekaKerjaId: rk!.id, anggotaId: a.anggotaId, jabatan: a.jabatan })));
      return k!;
    },
    async setStatus(id, status) {
      await db.update(kegiatan).set({ status }).where(eq(kegiatan.id, id));
    },
    async rekaPerKegiatan(ids) {
      const out = new Map<string, RekaLengkap>();
      if (ids.length === 0) return out;
      const rks = await db.select().from(rekaKerja).where(inArray(rekaKerja.kegiatanId, [...ids]));
      const anggota = rks.length ? await db.select().from(rekaAnggota).where(inArray(rekaAnggota.rekaKerjaId, rks.map((r) => r.id))) : [];
      for (const r of rks) out.set(r.kegiatanId, { reka: r, anggota: anggota.filter((a) => a.rekaKerjaId === r.id) });
      return out;
    },
    async keterlibatanReka() {
      const ks = await db.select().from(kegiatan);
      const rks = await db.select().from(rekaKerja);
      const ras = await db.select().from(rekaAnggota);
      const out: KeterlibatanRekaRecord[] = [];
      for (const k of ks) {
        const ids = new Set<string>(k.ketuaRekaId ? [k.ketuaRekaId] : []);
        const rk = rks.find((r) => r.kegiatanId === k.id);
        if (rk) for (const a of ras.filter((x) => x.rekaKerjaId === rk.id)) ids.add(a.anggotaId);
        for (const anggotaId of ids) out.push({ anggotaId, kegiatanId: k.id, mulai: k.mulai, selesai: k.selesai, status: k.status });
      }
      return out;
    },

    async listLaporan(ids) {
      if (ids && ids.length === 0) return [];
      return db.select().from(laporanPerkembangan).where(ids ? inArray(laporanPerkembangan.kegiatanId, [...ids]) : undefined).orderBy(desc(laporanPerkembangan.waktu));
    },
    async insertLaporan(v, waktu) {
      const [l] = await db.insert(laporanPerkembangan).values({ ...v, waktu }).returning();
      return l!;
    },

    async listDelegasi() {
      return db.select().from(delegasi).orderBy(desc(delegasi.tanggalSelesai));
    },
    async insertDelegasi(v) {
      const [d] = await db.insert(delegasi).values(v).returning();
      return d!;
    },
  };
}

export function kegiatanRepo(db?: DbExecutor | null): KegiatanRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
