/** Repositori Modul Rapat & Presensi: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, desc, eq, gte, inArray, lt, type SQL, sql } from "drizzle-orm";
import { izin, pesertaWajib, presensi, rapat, risalahRapat, risalahVersi, tugas } from "@/lib/db/schema";
import { demoRapat } from "../demo/seed/rapat";
import { demoTugas } from "../demo/seed/tugas";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { TugasBaru, TugasRecord } from "../tugas/types";
import type { IzinRecord, PresensiRecord, RapatBaru, RapatFilter, RapatRecord, RisalahRecord, RisalahVersiRecord } from "./types";

export type PresensiBaru = Omit<PresensiRecord, "id" | "createdAt">;
export type IzinBaru = Omit<IzinRecord, "id" | "createdAt">;

export interface RapatRepo {
  list(filter?: RapatFilter): Promise<RapatRecord[]>;
  get(id: string): Promise<RapatRecord | null>;
  insert(v: RapatBaru, peserta: readonly string[]): Promise<RapatRecord>;
  update(id: string, patch: Partial<RapatBaru>): Promise<void>;
  setPeserta(rapatId: string, anggotaIds: readonly string[]): Promise<void>;
  pesertaIds(rapatId: string): Promise<string[]>;
  pesertaPerRapat(rapatIds: readonly string[]): Promise<Map<string, string[]>>;

  presensiRapat(rapatId: string): Promise<PresensiRecord[]>;
  presensiUntuk(rapatIds: readonly string[]): Promise<PresensiRecord[]>;
  presensiAnggota(anggotaId: string): Promise<PresensiRecord[]>;
  getPresensi(rapatId: string, anggotaId: string): Promise<PresensiRecord | null>;
  upsertPresensi(v: PresensiBaru): Promise<PresensiRecord>;
  /** Sisipkan hanya yang belum ada (penutupan sesi tidak menimpa status yang sudah tercatat). */
  sisipkanPresensi(rows: readonly PresensiBaru[]): Promise<void>;

  izinRapat(rapatId: string): Promise<IzinRecord[]>;
  izinAnggota(anggotaId: string): Promise<IzinRecord[]>;
  izinDenganStatus(status: IzinRecord["status"][]): Promise<IzinRecord[]>;
  getIzin(id: string): Promise<IzinRecord | null>;
  getIzinAnggota(rapatId: string, anggotaId: string): Promise<IzinRecord | null>;
  insertIzin(v: IzinBaru): Promise<IzinRecord>;
  updateIzin(id: string, patch: Partial<Pick<IzinRecord, "status" | "alasanTolak" | "diputuskanOleh">>): Promise<void>;

  getRisalah(rapatId: string): Promise<RisalahRecord | null>;
  risalahTerbit(rapatIds: readonly string[]): Promise<RisalahRecord[]>;
  insertRisalah(v: Omit<RisalahRecord, "id">): Promise<RisalahRecord>;
  updateRisalah(id: string, patch: Partial<Omit<RisalahRecord, "id" | "rapatId">>): Promise<void>;
  versiRisalah(risalahId: string): Promise<RisalahVersiRecord[]>;
  insertVersi(v: Omit<RisalahVersiRecord, "id" | "createdAt">): Promise<void>;

  insertTugas(v: TugasBaru): Promise<TugasRecord>;
  tugasRapat(rapatId: string): Promise<TugasRecord[]>;
}

/* ---------------- demo ---------------- */

const byMulai = (a: RapatRecord, b: RapatRecord) => a.mulai.getTime() - b.mulai.getTime();

const demoRepo: RapatRepo = {
  async list(f = {}) {
    const d = demoRapat();
    const milik = f.pesertaId ? new Set(d.peserta.filter((p) => p.anggotaId === f.pesertaId).map((p) => p.rapatId)) : null;
    return d.rapat
      .filter((r) => (!f.dari || r.mulai >= f.dari) && (!f.sampai || r.mulai < f.sampai) && (!f.status || f.status.includes(r.status)) && (!milik || milik.has(r.id)))
      .sort(byMulai);
  },
  async get(id) {
    return demoRapat().rapat.find((r) => r.id === id) ?? null;
  },
  async insert(v, peserta) {
    const d = demoRapat();
    const rec: RapatRecord = { ...v, id: newId(), createdAt: new Date() };
    d.rapat.push(rec);
    for (const anggotaId of new Set(peserta)) d.peserta.push({ rapatId: rec.id, anggotaId });
    return rec;
  },
  async update(id, patch) {
    const r = demoRapat().rapat.find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  },
  async setPeserta(rapatId, anggotaIds) {
    const d = demoRapat();
    d.peserta = d.peserta.filter((p) => p.rapatId !== rapatId);
    for (const anggotaId of new Set(anggotaIds)) d.peserta.push({ rapatId, anggotaId });
  },
  async pesertaIds(rapatId) {
    return demoRapat().peserta.filter((p) => p.rapatId === rapatId).map((p) => p.anggotaId);
  },
  async pesertaPerRapat(rapatIds) {
    const out = new Map<string, string[]>(rapatIds.map((id) => [id, []]));
    for (const p of demoRapat().peserta) out.get(p.rapatId)?.push(p.anggotaId);
    return out;
  },

  async presensiRapat(rapatId) {
    return demoRapat().presensi.filter((p) => p.rapatId === rapatId);
  },
  async presensiUntuk(rapatIds) {
    const set = new Set(rapatIds);
    return demoRapat().presensi.filter((p) => set.has(p.rapatId));
  },
  async presensiAnggota(anggotaId) {
    return demoRapat().presensi.filter((p) => p.anggotaId === anggotaId);
  },
  async getPresensi(rapatId, anggotaId) {
    return demoRapat().presensi.find((p) => p.rapatId === rapatId && p.anggotaId === anggotaId) ?? null;
  },
  async upsertPresensi(v) {
    const list = demoRapat().presensi;
    const ada = list.find((p) => p.rapatId === v.rapatId && p.anggotaId === v.anggotaId);
    if (ada) {
      Object.assign(ada, v);
      return { ...ada };
    }
    const rec: PresensiRecord = { ...v, id: newId(), createdAt: new Date() };
    list.push(rec);
    return rec;
  },
  async sisipkanPresensi(rows) {
    const list = demoRapat().presensi;
    for (const v of rows) {
      if (!list.some((p) => p.rapatId === v.rapatId && p.anggotaId === v.anggotaId)) list.push({ ...v, id: newId(), createdAt: new Date() });
    }
  },

  async izinRapat(rapatId) {
    return demoRapat().izin.filter((i) => i.rapatId === rapatId);
  },
  async izinAnggota(anggotaId) {
    return demoRapat().izin.filter((i) => i.anggotaId === anggotaId);
  },
  async izinDenganStatus(status) {
    return demoRapat().izin.filter((i) => status.includes(i.status));
  },
  async getIzin(id) {
    return demoRapat().izin.find((i) => i.id === id) ?? null;
  },
  async getIzinAnggota(rapatId, anggotaId) {
    return demoRapat().izin.find((i) => i.rapatId === rapatId && i.anggotaId === anggotaId) ?? null;
  },
  async insertIzin(v) {
    const rec: IzinRecord = { ...v, id: newId(), createdAt: new Date() };
    demoRapat().izin.push(rec);
    return rec;
  },
  async updateIzin(id, patch) {
    const i = demoRapat().izin.find((x) => x.id === id);
    if (i) Object.assign(i, patch);
  },

  async getRisalah(rapatId) {
    // Salinan, agar nilai "sebelum" (isi, lampiran) tidak ikut berubah saat `updateRisalah` dalam transaksi yang sama.
    const r = demoRapat().risalah.find((x) => x.rapatId === rapatId);
    return r ? { ...r } : null;
  },
  async risalahTerbit(rapatIds) {
    const set = new Set(rapatIds);
    return demoRapat().risalah.filter((r) => r.diterbitkan && set.has(r.rapatId));
  },
  async insertRisalah(v) {
    const rec: RisalahRecord = { ...v, id: newId() };
    demoRapat().risalah.push(rec);
    return rec;
  },
  async updateRisalah(id, patch) {
    const r = demoRapat().risalah.find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  },
  async versiRisalah(risalahId) {
    return demoRapat().risalahVersi.filter((v) => v.risalahId === risalahId).sort((a, b) => b.versi - a.versi);
  },
  async insertVersi(v) {
    demoRapat().risalahVersi.push({ ...v, id: newId(), createdAt: new Date() });
  },

  async insertTugas(v) {
    const rec: TugasRecord = { ...v, id: newId(), status: "Baru", waktuSelesai: null, nilaiKualitas: null, catatan: null, createdAt: new Date() };
    demoTugas().tugas.push(rec);
    return rec;
  },
  async tugasRapat(rapatId) {
    return demoTugas().tugas.filter((t) => t.rapatId === rapatId);
  },
};

/* ---------------- db ---------------- */

function dbRepo(db: DbExecutor): RapatRepo {
  return {
    async list(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.dari) c.push(gte(rapat.mulai, f.dari));
      if (f.sampai) c.push(lt(rapat.mulai, f.sampai));
      if (f.status && f.status.length > 0) c.push(inArray(rapat.status, [...f.status]));
      if (f.pesertaId) c.push(sql`${rapat.id} in (select ${pesertaWajib.rapatId} from ${pesertaWajib} where ${pesertaWajib.anggotaId} = ${f.pesertaId})`);
      return db.select().from(rapat).where(c.length ? and(...c) : undefined).orderBy(asc(rapat.mulai));
    },
    async get(id) {
      const [r] = await db.select().from(rapat).where(eq(rapat.id, id)).limit(1);
      return r ?? null;
    },
    async insert(v, peserta) {
      const [r] = await db.insert(rapat).values(v).returning();
      const ids = [...new Set(peserta)];
      if (ids.length) await db.insert(pesertaWajib).values(ids.map((anggotaId) => ({ rapatId: r!.id, anggotaId })));
      return r!;
    },
    async update(id, patch) {
      await db.update(rapat).set(patch).where(eq(rapat.id, id));
    },
    async setPeserta(rapatId, anggotaIds) {
      await db.delete(pesertaWajib).where(eq(pesertaWajib.rapatId, rapatId));
      const ids = [...new Set(anggotaIds)];
      if (ids.length) await db.insert(pesertaWajib).values(ids.map((anggotaId) => ({ rapatId, anggotaId })));
    },
    async pesertaIds(rapatId) {
      return (await db.select({ id: pesertaWajib.anggotaId }).from(pesertaWajib).where(eq(pesertaWajib.rapatId, rapatId))).map((r) => r.id);
    },
    async pesertaPerRapat(rapatIds) {
      const out = new Map<string, string[]>(rapatIds.map((id) => [id, []]));
      if (rapatIds.length === 0) return out;
      const rows = await db.select().from(pesertaWajib).where(inArray(pesertaWajib.rapatId, [...rapatIds]));
      for (const r of rows) out.get(r.rapatId)?.push(r.anggotaId);
      return out;
    },

    async presensiRapat(rapatId) {
      return db.select().from(presensi).where(eq(presensi.rapatId, rapatId));
    },
    async presensiUntuk(rapatIds) {
      if (rapatIds.length === 0) return [];
      return db.select().from(presensi).where(inArray(presensi.rapatId, [...rapatIds]));
    },
    async presensiAnggota(anggotaId) {
      return db.select().from(presensi).where(eq(presensi.anggotaId, anggotaId));
    },
    async getPresensi(rapatId, anggotaId) {
      const [p] = await db.select().from(presensi).where(and(eq(presensi.rapatId, rapatId), eq(presensi.anggotaId, anggotaId))).limit(1);
      return p ?? null;
    },
    async upsertPresensi(v) {
      const [p] = await db
        .insert(presensi)
        .values(v)
        .onConflictDoUpdate({ target: [presensi.rapatId, presensi.anggotaId], set: { status: v.status, waktuPresensi: v.waktuPresensi, dikoreksiOleh: v.dikoreksiOleh, alasanKoreksi: v.alasanKoreksi } })
        .returning();
      return p!;
    },
    async sisipkanPresensi(rows) {
      if (rows.length === 0) return;
      await db.insert(presensi).values([...rows]).onConflictDoNothing({ target: [presensi.rapatId, presensi.anggotaId] });
    },

    async izinRapat(rapatId) {
      return db.select().from(izin).where(eq(izin.rapatId, rapatId));
    },
    async izinAnggota(anggotaId) {
      return db.select().from(izin).where(eq(izin.anggotaId, anggotaId));
    },
    async izinDenganStatus(status) {
      return db.select().from(izin).where(inArray(izin.status, status)).orderBy(desc(izin.createdAt));
    },
    async getIzin(id) {
      const [i] = await db.select().from(izin).where(eq(izin.id, id)).limit(1);
      return i ?? null;
    },
    async getIzinAnggota(rapatId, anggotaId) {
      const [i] = await db.select().from(izin).where(and(eq(izin.rapatId, rapatId), eq(izin.anggotaId, anggotaId))).limit(1);
      return i ?? null;
    },
    async insertIzin(v) {
      const [i] = await db.insert(izin).values(v).returning();
      return i!;
    },
    async updateIzin(id, patch) {
      await db.update(izin).set(patch).where(eq(izin.id, id));
    },

    async getRisalah(rapatId) {
      const [r] = await db.select().from(risalahRapat).where(eq(risalahRapat.rapatId, rapatId)).limit(1);
      return r ?? null;
    },
    async risalahTerbit(rapatIds) {
      if (rapatIds.length === 0) return [];
      return db.select().from(risalahRapat).where(and(eq(risalahRapat.diterbitkan, true), inArray(risalahRapat.rapatId, [...rapatIds])));
    },
    async insertRisalah(v) {
      const [r] = await db.insert(risalahRapat).values(v).returning();
      return r!;
    },
    async updateRisalah(id, patch) {
      await db.update(risalahRapat).set(patch).where(eq(risalahRapat.id, id));
    },
    async versiRisalah(risalahId) {
      return db.select().from(risalahVersi).where(eq(risalahVersi.risalahId, risalahId)).orderBy(desc(risalahVersi.versi));
    },
    async insertVersi(v) {
      await db.insert(risalahVersi).values(v);
    },

    async insertTugas(v) {
      const [t] = await db.insert(tugas).values(v).returning();
      return t!;
    },
    async tugasRapat(rapatId) {
      return db.select().from(tugas).where(eq(tugas.rapatId, rapatId));
    },
  };
}

export function rapatRepo(db?: DbExecutor | null): RapatRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
