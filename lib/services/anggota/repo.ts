/** Repositori Modul Anggota: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, type SQL, sql } from "drizzle-orm";
import { anggota, persetujuanPembina, progresSkuSkk, riwayatJenjang, suratPeringatan, tindakLanjutPembinaan } from "@/lib/db/schema";
import { demoAnggota } from "../demo/seed/anggota";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type {
  AnggotaBaru,
  AnggotaFilter,
  AnggotaRecord,
  Halaman,
  PersetujuanBaru,
  PersetujuanRecord,
  ProgresSkuSkkRecord,
  RiwayatJenjangRecord,
  SuratPeringatanRecord,
  TindakLanjutBaru,
  TindakLanjutRecord,
} from "./types";

export interface AnggotaRepo {
  list(filter: AnggotaFilter, halaman: Halaman): Promise<{ rows: AnggotaRecord[]; total: number }>;
  listAll(filter: AnggotaFilter): Promise<AnggotaRecord[]>;
  get(id: string): Promise<AnggotaRecord | null>;
  findByUserId(userId: string): Promise<AnggotaRecord | null>;
  findByNims(nims: readonly string[]): Promise<AnggotaRecord[]>;
  riwayat(anggotaId: string): Promise<RiwayatJenjangRecord[]>;
  riwayatTerbaru(limit: number, anggotaIds?: readonly string[]): Promise<RiwayatJenjangRecord[]>;
  progres(anggotaIds: readonly string[]): Promise<ProgresSkuSkkRecord[]>;
  suratPeringatan(anggotaId?: string): Promise<SuratPeringatanRecord[]>;

  insert(v: AnggotaBaru): Promise<AnggotaRecord>;
  update(id: string, patch: Partial<AnggotaBaru>): Promise<void>;
  insertRiwayat(v: Omit<RiwayatJenjangRecord, "id" | "createdAt">): Promise<RiwayatJenjangRecord>;
  sahkanButir(v: Omit<ProgresSkuSkkRecord, "id">): Promise<ProgresSkuSkkRecord>;
  insertSuratPeringatan(v: Omit<SuratPeringatanRecord, "id">): Promise<SuratPeringatanRecord>;
  insertPersetujuan(v: PersetujuanBaru): Promise<PersetujuanRecord>;
  listPersetujuan(): Promise<PersetujuanRecord[]>;
  getPersetujuan(id: string): Promise<PersetujuanRecord | null>;
  putuskanPersetujuan(id: string, v: { status: "Disetujui" | "Ditolak"; diputuskanOleh: string; catatanKeputusan: string; diputuskanPada: Date }): Promise<void>;
  listTindakLanjut(anggotaId?: string): Promise<TindakLanjutRecord[]>;
  insertTindakLanjut(v: TindakLanjutBaru): Promise<TindakLanjutRecord>;
}

function keRecordPersetujuan(r: typeof persetujuanPembina.$inferSelect): PersetujuanRecord {
  return {
    id: r.id,
    anggotaId: r.anggotaId,
    jenis: r.jenis,
    alasanPengajuan: r.alasanPengajuan,
    diajukanOleh: r.diajukanOleh,
    status: r.status,
    diputuskanOleh: r.diputuskanOleh,
    catatanKeputusan: r.catatanKeputusan,
    diputuskanPada: r.diputuskanPada,
    createdAt: r.createdAt,
  };
}

/* ---------------- demo ---------------- */

function cocok(a: AnggotaRecord, f: AnggotaFilter): boolean {
  if (f.q) {
    const q = f.q.toLowerCase();
    if (!a.nama.toLowerCase().includes(q) && !(a.nim ?? "").toLowerCase().includes(q)) return false;
  }
  if (f.racana && a.racana !== f.racana) return false;
  if (f.jenjang && a.jenjang !== f.jenjang) return false;
  if (f.status && f.status.length > 0 && !f.status.includes(a.status)) return false;
  if (f.bidangId && a.bidangId !== f.bidangId) return false;
  if (f.cakupan && !(a.bidangId !== null && f.cakupan.bidangIds.includes(a.bidangId)) && !f.cakupan.anggotaIds.includes(a.id)) return false;
  if (f.daftarUlang && (a.daftarUlangPeriodeId === f.daftarUlang.periodeId) !== f.daftarUlang.sudah) return false;
  return true;
}

const byNama = (x: { nama: string }, y: { nama: string }) => x.nama.localeCompare(y.nama, "id");

const demoRepo: AnggotaRepo = {
  async list(filter, { page, pageSize }) {
    const all = demoAnggota().anggota.filter((a) => cocok(a, filter)).sort(byNama);
    return { rows: all.slice((page - 1) * pageSize, page * pageSize), total: all.length };
  },
  async listAll(filter) {
    return demoAnggota().anggota.filter((a) => cocok(a, filter)).sort(byNama);
  },
  async get(id) {
    const a = demoAnggota().anggota.find((x) => x.id === id);
      // Salinan: pemanggil memakai nilai "sebelum" untuk riwayat dan audit setelah update().
      return a ? { ...a } : null;
  },
  async findByUserId(userId) {
    const a = demoAnggota().anggota.find((x) => x.userId === userId);
      return a ? { ...a } : null;
  },
  async findByNims(nims) {
    const set = new Set(nims.map((n) => n.toUpperCase()));
    return demoAnggota().anggota.filter((a) => a.nim !== null && set.has(a.nim.toUpperCase()));
  },
  async riwayat(anggotaId) {
    return demoAnggota()
      .riwayatJenjang.filter((r) => r.anggotaId === anggotaId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.getTime() - a.createdAt.getTime());
  },
  async riwayatTerbaru(limit, anggotaIds) {
    return demoAnggota()
      .riwayatJenjang.filter((r) => !anggotaIds || anggotaIds.includes(r.anggotaId))
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  },
  async progres(anggotaIds) {
    return demoAnggota().progres.filter((p) => anggotaIds.includes(p.anggotaId));
  },
  async suratPeringatan(anggotaId) {
    return demoAnggota()
      .suratPeringatan.filter((s) => !anggotaId || s.anggotaId === anggotaId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.nomorUrut - a.nomorUrut);
  },
  async insert(v) {
    const rec: AnggotaRecord = { ...v, id: newId(), createdAt: new Date() };
    demoAnggota().anggota.push(rec);
    return rec;
  },
  async update(id, patch) {
    const a = demoAnggota().anggota.find((x) => x.id === id);
    if (a) Object.assign(a, patch);
  },
  async insertRiwayat(v) {
    const rec = { ...v, id: newId(), createdAt: new Date() };
    demoAnggota().riwayatJenjang.push(rec);
    return rec;
  },
  async sahkanButir(v) {
    const list = demoAnggota().progres;
    const ada = list.find((p) => p.anggotaId === v.anggotaId && p.jenis === v.jenis && p.butir === v.butir);
    if (ada) {
      Object.assign(ada, { tanggalSah: v.tanggalSah, disahkanOleh: v.disahkanOleh });
      return { ...ada };
    }
    const rec = { ...v, id: newId() };
    list.push(rec);
    return rec;
  },
  async insertSuratPeringatan(v) {
    const rec = { ...v, id: newId() };
    demoAnggota().suratPeringatan.push(rec);
    return rec;
  },
  async insertPersetujuan(v) {
    const rec: PersetujuanRecord = { ...v, id: newId(), status: "Menunggu", diputuskanOleh: null, catatanKeputusan: null, diputuskanPada: null, createdAt: new Date() };
    demoAnggota().persetujuan.push(rec);
    return rec;
  },
  async listPersetujuan() {
    return [...demoAnggota().persetujuan].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },
  async getPersetujuan(id) {
    return demoAnggota().persetujuan.find((p) => p.id === id) ?? null;
  },
  async putuskanPersetujuan(id, v) {
    const p = demoAnggota().persetujuan.find((x) => x.id === id);
    if (p) Object.assign(p, v);
  },
  async listTindakLanjut(anggotaId) {
    return demoAnggota()
      .tindakLanjut.filter((t) => !anggotaId || t.anggotaId === anggotaId)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.getTime() - a.createdAt.getTime());
  },
  async insertTindakLanjut(v) {
    const rec: TindakLanjutRecord = { ...v, id: newId(), createdAt: new Date() };
    demoAnggota().tindakLanjut.push(rec);
    return rec;
  },
};

/* ---------------- db ---------------- */

function kondisi(f: AnggotaFilter): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (f.q) {
    const pola = `%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    c.push(or(ilike(anggota.nama, pola), ilike(anggota.nim, pola)));
  }
  if (f.racana) c.push(eq(anggota.racana, f.racana));
  if (f.jenjang) c.push(eq(anggota.jenjang, f.jenjang));
  if (f.status && f.status.length > 0) c.push(inArray(anggota.status, [...f.status]));
  if (f.bidangId) c.push(eq(anggota.bidangId, f.bidangId));
  if (f.cakupan) {
    const parts: SQL[] = [];
    if (f.cakupan.bidangIds.length) parts.push(inArray(anggota.bidangId, [...f.cakupan.bidangIds]));
    if (f.cakupan.anggotaIds.length) parts.push(inArray(anggota.id, [...f.cakupan.anggotaIds]));
    c.push(parts.length ? or(...parts) : sql`false`);
  }
  if (f.daftarUlang) {
    c.push(
      f.daftarUlang.sudah
        ? eq(anggota.daftarUlangPeriodeId, f.daftarUlang.periodeId)
        : or(isNull(anggota.daftarUlangPeriodeId), ne(anggota.daftarUlangPeriodeId, f.daftarUlang.periodeId)),
    );
  }
  return c.length ? and(...c) : undefined;
}

function dbRepo(db: DbExecutor): AnggotaRepo {
  return {
    async list(filter, { page, pageSize }) {
      const where = kondisi(filter);
      const [rows, [total]] = await Promise.all([
        db.select().from(anggota).where(where).orderBy(asc(anggota.nama)).limit(pageSize).offset((page - 1) * pageSize),
        db.select({ n: count() }).from(anggota).where(where),
      ]);
      return { rows, total: total?.n ?? 0 };
    },
    async listAll(filter) {
      return db.select().from(anggota).where(kondisi(filter)).orderBy(asc(anggota.nama));
    },
    async get(id) {
      const [a] = await db.select().from(anggota).where(eq(anggota.id, id)).limit(1);
      return a ?? null;
    },
    async findByUserId(userId) {
      const [a] = await db.select().from(anggota).where(eq(anggota.userId, userId)).limit(1);
      return a ?? null;
    },
    async findByNims(nims) {
      if (nims.length === 0) return [];
      return db.select().from(anggota).where(inArray(sql`upper(${anggota.nim})`, nims.map((n) => n.toUpperCase())));
    },
    async riwayat(anggotaId) {
      return db.select().from(riwayatJenjang).where(eq(riwayatJenjang.anggotaId, anggotaId)).orderBy(desc(riwayatJenjang.tanggal), desc(riwayatJenjang.createdAt));
    },
    async riwayatTerbaru(limit, anggotaIds) {
      const q = db.select().from(riwayatJenjang);
      const filtered = anggotaIds ? q.where(anggotaIds.length ? inArray(riwayatJenjang.anggotaId, [...anggotaIds]) : sql`false`) : q;
      return filtered.orderBy(desc(riwayatJenjang.tanggal), desc(riwayatJenjang.createdAt)).limit(limit);
    },
    async progres(anggotaIds) {
      if (anggotaIds.length === 0) return [];
      return db.select().from(progresSkuSkk).where(inArray(progresSkuSkk.anggotaId, [...anggotaIds]));
    },
    async suratPeringatan(anggotaId) {
      const q = db.select().from(suratPeringatan);
      return (anggotaId ? q.where(eq(suratPeringatan.anggotaId, anggotaId)) : q).orderBy(desc(suratPeringatan.tanggal), desc(suratPeringatan.nomorUrut));
    },
    async insert(v) {
      const [a] = await db.insert(anggota).values(v).returning();
      return a!;
    },
    async update(id, patch) {
      await db.update(anggota).set(patch).where(eq(anggota.id, id));
    },
    async insertRiwayat(v) {
      const [r] = await db.insert(riwayatJenjang).values(v).returning();
      return r!;
    },
    async sahkanButir(v) {
      const [r] = await db
        .insert(progresSkuSkk)
        .values(v)
        .onConflictDoUpdate({ target: [progresSkuSkk.anggotaId, progresSkuSkk.jenis, progresSkuSkk.butir], set: { tanggalSah: v.tanggalSah, disahkanOleh: v.disahkanOleh } })
        .returning();
      return r!;
    },
    async insertSuratPeringatan(v) {
      const [r] = await db.insert(suratPeringatan).values(v).returning();
      return r!;
    },
    async insertPersetujuan(v) {
      const [r] = await db.insert(persetujuanPembina).values(v).returning();
      return keRecordPersetujuan(r!);
    },
    async listPersetujuan() {
      return (await db.select().from(persetujuanPembina).orderBy(desc(persetujuanPembina.createdAt))).map(keRecordPersetujuan);
    },
    async getPersetujuan(id) {
      const [r] = await db.select().from(persetujuanPembina).where(eq(persetujuanPembina.id, id)).limit(1);
      return r ? keRecordPersetujuan(r) : null;
    },
    async putuskanPersetujuan(id, v) {
      await db.update(persetujuanPembina).set(v).where(eq(persetujuanPembina.id, id));
    },
    async listTindakLanjut(anggotaId) {
      const q = db.select().from(tindakLanjutPembinaan);
      return (anggotaId ? q.where(eq(tindakLanjutPembinaan.anggotaId, anggotaId)) : q).orderBy(desc(tindakLanjutPembinaan.tanggal), desc(tindakLanjutPembinaan.createdAt));
    },
    async insertTindakLanjut(v) {
      const [r] = await db.insert(tindakLanjutPembinaan).values(v).returning();
      return r!;
    },
  };
}

export function anggotaRepo(db?: DbExecutor | null): AnggotaRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
