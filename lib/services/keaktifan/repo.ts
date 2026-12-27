/** Repositori Modul Keaktifan: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { desc, eq } from "drizzle-orm";
import { iuran, penandaTidakAktif, skorKeaktifan } from "@/lib/db/schema";
import { demoAktivitas } from "../demo/seed/aktivitas";
import { demoKeaktifan } from "../demo/seed/keaktifan";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import type { SkorKeaktifanRecord } from "../aktivitas-types";
import { type DbExecutor, readExecutor } from "../tx";
import type { IuranRingkas, PenandaRecord } from "./types";

export type SkorBaru = Omit<SkorKeaktifanRecord, "id">;

export interface KeaktifanRepo {
  skorSemua(): Promise<SkorKeaktifanRecord[]>;
  skorAnggota(anggotaId: string): Promise<SkorKeaktifanRecord[]>;
  /** Satu baris per (Anggota, tanggal hitung); menghitung ulang pada hari yang sama menimpa baris itu. */
  upsertSkor(v: SkorBaru): Promise<void>;
  listPenanda(): Promise<PenandaRecord[]>;
  insertPenanda(v: Omit<PenandaRecord, "id">): Promise<PenandaRecord>;
  pulihkanPenanda(id: string, waktu: Date): Promise<void>;
  iuran(): Promise<IuranRingkas[]>;
}

const demoRepo: KeaktifanRepo = {
  async skorSemua() {
    return [...demoAktivitas().skor];
  },
  async skorAnggota(anggotaId) {
    return demoAktivitas().skor.filter((s) => s.anggotaId === anggotaId);
  },
  async upsertSkor(v) {
    const list = demoAktivitas().skor;
    const ada = list.find((s) => s.anggotaId === v.anggotaId && s.periodeHitung === v.periodeHitung);
    if (ada) Object.assign(ada, { skor: v.skor, komponen: v.komponen });
    else list.push({ ...v, id: newId() });
  },
  async listPenanda() {
    return [...demoKeaktifan().penanda];
  },
  async insertPenanda(v) {
    const rec: PenandaRecord = { ...v, id: newId() };
    demoKeaktifan().penanda.push(rec);
    return rec;
  },
  async pulihkanPenanda(id, waktu) {
    const p = demoKeaktifan().penanda.find((x) => x.id === id);
    if (p) Object.assign(p, { aktif: false, dipulihkanPada: waktu });
  },
  async iuran() {
    return demoAktivitas().iuran.map((i) => ({ anggotaId: i.anggotaId, bulan: i.bulan, status: i.status }));
  },
};

function dbRepo(db: DbExecutor): KeaktifanRepo {
  const keRecord = (r: typeof skorKeaktifan.$inferSelect): SkorKeaktifanRecord => ({ id: r.id, anggotaId: r.anggotaId, periodeHitung: r.periodeHitung, skor: r.skor, komponen: r.komponen as Record<string, number> });
  return {
    async skorSemua() {
      return (await db.select().from(skorKeaktifan)).map(keRecord);
    },
    async skorAnggota(anggotaId) {
      return (await db.select().from(skorKeaktifan).where(eq(skorKeaktifan.anggotaId, anggotaId)).orderBy(desc(skorKeaktifan.periodeHitung))).map(keRecord);
    },
    async upsertSkor(v) {
      await db
        .insert(skorKeaktifan)
        .values({ anggotaId: v.anggotaId, periodeHitung: v.periodeHitung, skor: v.skor, komponen: v.komponen })
        .onConflictDoUpdate({ target: [skorKeaktifan.anggotaId, skorKeaktifan.periodeHitung], set: { skor: v.skor, komponen: v.komponen, dihitungPada: new Date() } });
    },
    async listPenanda() {
      return db.select().from(penandaTidakAktif).orderBy(desc(penandaTidakAktif.ditandaiPada));
    },
    async insertPenanda(v) {
      const [p] = await db.insert(penandaTidakAktif).values(v).returning();
      return p!;
    },
    async pulihkanPenanda(id, waktu) {
      await db.update(penandaTidakAktif).set({ aktif: false, dipulihkanPada: waktu }).where(eq(penandaTidakAktif.id, id));
    },
    async iuran() {
      return (await db.select({ anggotaId: iuran.anggotaId, bulan: iuran.bulan, status: iuran.status }).from(iuran)).map((r) => ({ anggotaId: r.anggotaId, bulan: r.bulan, status: r.status }));
    },
  };
}

export function keaktifanRepo(db?: DbExecutor | null): KeaktifanRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
