/** Repositori Tugas: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, eq, inArray, lt, type SQL } from "drizzle-orm";
import { tugas } from "@/lib/db/schema";
import { demoTugas } from "../demo/seed/tugas";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { StatusTugas, TugasBaru, TugasFilter, TugasRecord } from "./types";

export type TugasPatch = Partial<Pick<TugasRecord, "judul" | "deskripsi" | "penerimaId" | "tenggat" | "kegiatanId" | "bidangId" | "status" | "waktuSelesai" | "nilaiKualitas" | "catatan">>;

export interface TugasRepo {
  list(filter?: TugasFilter): Promise<TugasRecord[]>;
  get(id: string): Promise<TugasRecord | null>;
  insert(v: TugasBaru & { status?: StatusTugas }): Promise<TugasRecord>;
  update(id: string, patch: TugasPatch): Promise<void>;
}

const urutTenggat = (a: TugasRecord, b: TugasRecord) => a.tenggat.getTime() - b.tenggat.getTime();

const demoRepo: TugasRepo = {
  async list(f = {}) {
    return demoTugas()
      .tugas.filter(
        (t) =>
          (!f.penerimaId || t.penerimaId === f.penerimaId) &&
          (!f.kegiatanId || t.kegiatanId === f.kegiatanId) &&
          (!f.bidangId || t.bidangId === f.bidangId) &&
          (!f.status || f.status.includes(t.status)) &&
          (!f.tenggatSebelum || t.tenggat < f.tenggatSebelum),
      )
      .sort(urutTenggat);
  },
  async get(id) {
    const t = demoTugas().tugas.find((x) => x.id === id);
    return t ? { ...t } : null;
  },
  async insert(v) {
    const rec: TugasRecord = { ...v, id: newId(), status: v.status ?? "Baru", waktuSelesai: null, nilaiKualitas: null, catatan: null, createdAt: new Date() };
    demoTugas().tugas.push(rec);
    return rec;
  },
  async update(id, patch) {
    const t = demoTugas().tugas.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  },
};

function dbRepo(db: DbExecutor): TugasRepo {
  return {
    async list(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.penerimaId) c.push(eq(tugas.penerimaId, f.penerimaId));
      if (f.kegiatanId) c.push(eq(tugas.kegiatanId, f.kegiatanId));
      if (f.bidangId) c.push(eq(tugas.bidangId, f.bidangId));
      if (f.status && f.status.length > 0) c.push(inArray(tugas.status, [...f.status]));
      if (f.tenggatSebelum) c.push(lt(tugas.tenggat, f.tenggatSebelum));
      return db.select().from(tugas).where(c.length ? and(...c) : undefined).orderBy(asc(tugas.tenggat));
    },
    async get(id) {
      const [t] = await db.select().from(tugas).where(eq(tugas.id, id)).limit(1);
      return t ?? null;
    },
    async insert(v) {
      const [t] = await db.insert(tugas).values(v).returning();
      return t!;
    },
    async update(id, patch) {
      await db.update(tugas).set(patch).where(eq(tugas.id, id));
    },
  };
}

export function tugasRepo(db?: DbExecutor | null): TugasRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
