/** Repositori Modul_Inventaris: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { barangInventaris, peminjaman } from "@/lib/db/schema";
import { demoInventaris } from "../demo/seed/inventaris";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { BarangBaru, BarangRecord, PeminjamanBaru, PeminjamanFilter, PeminjamanPatch, PeminjamanRecord } from "./types";

export interface InventarisRepo {
  listBarang(): Promise<BarangRecord[]>;
  /** `kunci` = kunci baris (mode db) selama transaksi agar dua pengajuan bersamaan tidak sama-sama lolos cek stok. */
  getBarang(id: string, opts?: { kunci?: boolean }): Promise<BarangRecord | null>;
  findBarangByKode(kode: string): Promise<BarangRecord | null>;
  insertBarang(v: BarangBaru): Promise<BarangRecord>;
  updateBarang(id: string, patch: Partial<BarangBaru>): Promise<void>;
  listPeminjaman(filter?: PeminjamanFilter): Promise<PeminjamanRecord[]>;
  getPeminjaman(id: string): Promise<PeminjamanRecord | null>;
  insertPeminjaman(v: PeminjamanBaru): Promise<PeminjamanRecord>;
  updatePeminjaman(id: string, patch: PeminjamanPatch): Promise<void>;
}

const demoRepo: InventarisRepo = {
  async listBarang() {
    return demoInventaris()
      .barang.map((b) => ({ ...b }))
      .sort((a, b) => a.kode.localeCompare(b.kode));
  },
  async getBarang(id) {
    const b = demoInventaris().barang.find((x) => x.id === id);
    return b ? { ...b } : null;
  },
  async findBarangByKode(kode) {
    const b = demoInventaris().barang.find((x) => x.kode.toLowerCase() === kode.toLowerCase());
    return b ? { ...b } : null;
  },
  async insertBarang(v) {
    const rec: BarangRecord = { ...v, id: newId(), createdAt: new Date() };
    demoInventaris().barang.push(rec);
    return { ...rec };
  },
  async updateBarang(id, patch) {
    const b = demoInventaris().barang.find((x) => x.id === id);
    if (b) Object.assign(b, patch);
  },
  async listPeminjaman(f = {}) {
    return demoInventaris()
      .peminjaman.filter((p) => (!f.peminjamId || p.peminjamId === f.peminjamId) && (!f.barangId || p.barangId === f.barangId) && (!f.status || f.status.includes(p.status)))
      .map((p) => ({ ...p }))
      .sort((a, b) => b.tglPinjam.localeCompare(a.tglPinjam) || b.createdAt.getTime() - a.createdAt.getTime());
  },
  async getPeminjaman(id) {
    const p = demoInventaris().peminjaman.find((x) => x.id === id);
    return p ? { ...p } : null;
  },
  async insertPeminjaman(v) {
    const rec: PeminjamanRecord = { ...v, id: newId(), tglDikembalikan: null, createdAt: new Date() };
    demoInventaris().peminjaman.push(rec);
    return { ...rec };
  },
  async updatePeminjaman(id, patch) {
    const p = demoInventaris().peminjaman.find((x) => x.id === id);
    if (p) Object.assign(p, patch);
  },
};

function dbRepo(db: DbExecutor): InventarisRepo {
  return {
    async listBarang() {
      return db.select().from(barangInventaris).orderBy(asc(barangInventaris.kode));
    },
    async getBarang(id, opts) {
      const q = db.select().from(barangInventaris).where(eq(barangInventaris.id, id)).limit(1);
      const [b] = opts?.kunci ? await q.for("update") : await q;
      return b ?? null;
    },
    async findBarangByKode(kode) {
      const [b] = await db.select().from(barangInventaris).where(eq(barangInventaris.kode, kode)).limit(1);
      return b ?? null;
    },
    async insertBarang(v) {
      const [b] = await db.insert(barangInventaris).values(v).returning();
      return b!;
    },
    async updateBarang(id, patch) {
      await db.update(barangInventaris).set(patch).where(eq(barangInventaris.id, id));
    },
    async listPeminjaman(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.peminjamId) c.push(eq(peminjaman.peminjamId, f.peminjamId));
      if (f.barangId) c.push(eq(peminjaman.barangId, f.barangId));
      if (f.status && f.status.length > 0) c.push(inArray(peminjaman.status, [...f.status]));
      return db.select().from(peminjaman).where(c.length ? and(...c) : undefined).orderBy(desc(peminjaman.tglPinjam), desc(peminjaman.createdAt));
    },
    async getPeminjaman(id) {
      const [p] = await db.select().from(peminjaman).where(eq(peminjaman.id, id)).limit(1);
      return p ?? null;
    },
    async insertPeminjaman(v) {
      const [p] = await db.insert(peminjaman).values(v).returning();
      return p!;
    },
    async updatePeminjaman(id, patch) {
      await db.update(peminjaman).set(patch).where(eq(peminjaman.id, id));
    },
  };
}

export function inventarisRepo(db?: DbExecutor | null): InventarisRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
