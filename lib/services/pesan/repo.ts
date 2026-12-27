/** Repositori Modul_Pesan: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { percakapan, pesan, pesertaPercakapan } from "@/lib/db/schema";
import { demoPesan } from "../demo/seed/pesan";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { PercakapanRecord, PesanRecord, PesertaPercakapanRecord } from "./types";

export interface PesanRepo {
  /** Percakapan yang diikuti `userId`. */
  percakapanUntuk(userId: string): Promise<PercakapanRecord[]>;
  get(id: string): Promise<PercakapanRecord | null>;
  peserta(percakapanIds: readonly string[]): Promise<PesertaPercakapanRecord[]>;
  /** Pesan berurutan naik menurut waktu. */
  pesanDi(percakapanIds: readonly string[]): Promise<PesanRecord[]>;
  insertPercakapan(v: { judul: string; dibuatOleh: string }, pesertaIds: readonly string[], waktu: Date): Promise<PercakapanRecord>;
  insertPesan(v: { percakapanId: string; pengirimId: string; isi: string }, waktu: Date): Promise<PesanRecord>;
  /** Tandai percakapan terbaca oleh `userId`: perbarui `terakhirDibaca` dan `dibaca` pada pesan orang lain. */
  tandaiDibaca(percakapanId: string, userId: string, waktu: Date): Promise<void>;
}

const demoRepo: PesanRepo = {
  async percakapanUntuk(userId) {
    const d = demoPesan();
    const ikut = new Set(d.peserta.filter((p) => p.userId === userId).map((p) => p.percakapanId));
    return d.percakapan.filter((c) => ikut.has(c.id));
  },
  async get(id) {
    return demoPesan().percakapan.find((c) => c.id === id) ?? null;
  },
  async peserta(ids) {
    return demoPesan().peserta.filter((p) => ids.includes(p.percakapanId));
  },
  async pesanDi(ids) {
    return demoPesan()
      .pesan.filter((m) => ids.includes(m.percakapanId))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  },
  async insertPercakapan(v, pesertaIds, waktu) {
    const d = demoPesan();
    const rec: PercakapanRecord = { id: newId(), judul: v.judul, dibuatOleh: v.dibuatOleh, createdAt: waktu };
    d.percakapan.push(rec);
    for (const userId of new Set(pesertaIds)) d.peserta.push({ percakapanId: rec.id, userId, terakhirDibaca: userId === v.dibuatOleh ? waktu : null });
    return rec;
  },
  async insertPesan(v, waktu) {
    const rec: PesanRecord = { id: newId(), ...v, dibaca: false, createdAt: waktu };
    demoPesan().pesan.push(rec);
    return rec;
  },
  async tandaiDibaca(percakapanId, userId, waktu) {
    const d = demoPesan();
    const p = d.peserta.find((x) => x.percakapanId === percakapanId && x.userId === userId);
    if (p) p.terakhirDibaca = waktu;
    for (const m of d.pesan) if (m.percakapanId === percakapanId && m.pengirimId !== userId) m.dibaca = true;
  },
};

function dbRepo(db: DbExecutor): PesanRepo {
  return {
    async percakapanUntuk(userId) {
      const rows = await db
        .select({ c: percakapan })
        .from(percakapan)
        .innerJoin(pesertaPercakapan, eq(pesertaPercakapan.percakapanId, percakapan.id))
        .where(eq(pesertaPercakapan.userId, userId));
      return rows.map((r) => r.c);
    },
    async get(id) {
      const [c] = await db.select().from(percakapan).where(eq(percakapan.id, id)).limit(1);
      return c ?? null;
    },
    async peserta(ids) {
      if (ids.length === 0) return [];
      return db.select().from(pesertaPercakapan).where(inArray(pesertaPercakapan.percakapanId, [...ids]));
    },
    async pesanDi(ids) {
      if (ids.length === 0) return [];
      return db.select().from(pesan).where(inArray(pesan.percakapanId, [...ids])).orderBy(asc(pesan.createdAt));
    },
    async insertPercakapan(v, pesertaIds, waktu) {
      const [rec] = await db.insert(percakapan).values({ judul: v.judul, dibuatOleh: v.dibuatOleh, createdAt: waktu }).returning();
      const unik = [...new Set(pesertaIds)];
      await db.insert(pesertaPercakapan).values(unik.map((userId) => ({ percakapanId: rec!.id, userId, terakhirDibaca: userId === v.dibuatOleh ? waktu : null })));
      return rec!;
    },
    async insertPesan(v, waktu) {
      const [rec] = await db.insert(pesan).values({ ...v, createdAt: waktu }).returning();
      return rec!;
    },
    async tandaiDibaca(percakapanId, userId, waktu) {
      await db.update(pesertaPercakapan).set({ terakhirDibaca: waktu }).where(and(eq(pesertaPercakapan.percakapanId, percakapanId), eq(pesertaPercakapan.userId, userId)));
      await db.update(pesan).set({ dibaca: true }).where(and(eq(pesan.percakapanId, percakapanId), ne(pesan.pengirimId, userId)));
    },
  };
}

export function pesanRepo(db?: DbExecutor | null): PesanRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
