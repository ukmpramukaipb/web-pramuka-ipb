/** Repositori Modul Request Desain dan Konten: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, arrayContains, asc, count, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { kontenPublik, requestDesain, riwayatRequest, versiDesain } from "@/lib/db/schema";
import type { StatusRequest } from "@/lib/domain/request-desain";
import type { JenisKonten } from "@/lib/validation/desain";
import { demoDesain } from "../demo/seed/desain";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type { KontenBaru, KontenPatch, KontenRecord, LampiranRef, RequestBaru, RequestPatch, RequestRecord, RiwayatBaru, RiwayatRecord, VersiBaru, VersiRecord } from "./types";

export interface DesainRepo {
  listRequest(): Promise<RequestRecord[]>;
  getRequest(id: string): Promise<RequestRecord | null>;
  /** Nomor urut tertinggi pada tahun tersebut (0 bila belum ada). Mode db mengunci baris terakhir dalam transaksi. */
  urutTerakhir(tahun: number): Promise<number>;
  insertRequest(v: RequestBaru): Promise<RequestRecord>;
  /** Bila `dari` diisi, pembaruan hanya berlaku jika status masih sama (kunci optimistis); false = tidak ada baris yang berubah. */
  updateRequest(id: string, patch: RequestPatch, dari?: StatusRequest): Promise<boolean>;

  listVersi(requestId?: string): Promise<VersiRecord[]>;
  getVersi(id: string): Promise<VersiRecord | null>;
  insertVersi(v: VersiBaru): Promise<VersiRecord>;
  tandaiFinal(requestId: string, versiId: string): Promise<void>;

  listRiwayat(requestId?: string): Promise<RiwayatRecord[]>;
  insertRiwayat(v: RiwayatBaru): Promise<RiwayatRecord>;

  listKonten(): Promise<KontenRecord[]>;
  /** Konten yang tampil publik pada `now` (terbit dan `terbit_pada <= now`), terbaru lebih dulu. */
  listKontenTerbit(jenis: JenisKonten, now: Date, opsi?: { limit?: number; offset?: number }): Promise<KontenRecord[]>;
  hitungKontenTerbit(jenis: JenisKonten, now: Date): Promise<number>;
  getKonten(id: string): Promise<KontenRecord | null>;
  findKontenBySlug(slug: string): Promise<KontenRecord | null>;
  /** Konten yang pernah memakai `slug` sebagai alamat lama. */
  findKontenBySlugLama(slug: string): Promise<KontenRecord | null>;
  insertKonten(v: KontenBaru): Promise<KontenRecord>;
  updateKonten(id: string, patch: KontenPatch): Promise<void>;
  deleteKonten(id: string): Promise<void>;
}

const salin = <T extends object>(x: T): T => ({ ...x });
const salinRequest = (r: RequestRecord): RequestRecord => ({ ...r, lampiran: r.lampiran.map(salin) });
const salinKonten = (k: KontenRecord): KontenRecord => ({ ...k, mediaPaths: k.mediaPaths.map(salin), slugLama: [...(k.slugLama ?? [])] });

/** Tampil publik: terbit dan tanggal terbit sudah lewat (null = data lama yang terbit tanpa tanggal). */
const tampilPada = (k: KontenRecord, now: Date) => k.terbit && (k.terbitPada === null || k.terbitPada.getTime() <= now.getTime());
const terbaruDulu = (a: KontenRecord, b: KontenRecord) => (b.terbitPada ?? b.createdAt).getTime() - (a.terbitPada ?? a.createdAt).getTime();

/* ---------------- demo ---------------- */

const demoRepo: DesainRepo = {
  async listRequest() {
    return demoDesain().request.map(salinRequest);
  },
  async getRequest(id) {
    const r = demoDesain().request.find((x) => x.id === id);
    return r ? salinRequest(r) : null;
  },
  async urutTerakhir(tahun) {
    return demoDesain().request.filter((r) => r.tahun === tahun).reduce((m, r) => Math.max(m, r.nomorUrut), 0);
  },
  async insertRequest(v) {
    const rec: RequestRecord = { ...v, id: newId(), status: "Diajukan", pengerjaId: null, jumlahRevisi: 0, createdAt: new Date() };
    demoDesain().request.push(rec);
    return salinRequest(rec);
  },
  async updateRequest(id, patch, dari) {
    const r = demoDesain().request.find((x) => x.id === id);
    if (!r || (dari && r.status !== dari)) return false;
    Object.assign(r, patch);
    return true;
  },

  async listVersi(requestId) {
    return demoDesain()
      .versi.filter((v) => !requestId || v.requestId === requestId)
      .map(salin)
      .sort((a, b) => a.nomorVersi - b.nomorVersi);
  },
  async getVersi(id) {
    const v = demoDesain().versi.find((x) => x.id === id);
    return v ? salin(v) : null;
  },
  async insertVersi(v) {
    const ada = demoDesain().versi.some((x) => x.requestId === v.requestId && x.nomorVersi === v.nomorVersi);
    if (ada) throw new Error("Nomor versi sudah dipakai.");
    const rec: VersiRecord = { ...v, id: newId(), isFinal: false, createdAt: new Date() };
    demoDesain().versi.push(rec);
    return salin(rec);
  },
  async tandaiFinal(requestId, versiId) {
    for (const v of demoDesain().versi) if (v.requestId === requestId) v.isFinal = v.id === versiId;
  },

  async listRiwayat(requestId) {
    return demoDesain()
      .riwayat.filter((r) => !requestId || r.requestId === requestId)
      .map(salin)
      .sort((a, b) => a.waktu.getTime() - b.waktu.getTime());
  },
  async insertRiwayat(v) {
    const rec: RiwayatRecord = { ...v, id: newId(), waktu: v.waktu ?? new Date() };
    demoDesain().riwayat.push(rec);
    return salin(rec);
  },

  async listKonten() {
    return demoDesain().konten.map(salinKonten).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },
  async listKontenTerbit(jenis, now, opsi = {}) {
    const semua = demoDesain()
      .konten.filter((k) => k.jenis === jenis && tampilPada(k, now))
      .sort(terbaruDulu);
    const awal = opsi.offset ?? 0;
    return semua.slice(awal, opsi.limit === undefined ? undefined : awal + opsi.limit).map(salinKonten);
  },
  async hitungKontenTerbit(jenis, now) {
    return demoDesain().konten.filter((k) => k.jenis === jenis && tampilPada(k, now)).length;
  },
  async getKonten(id) {
    const k = demoDesain().konten.find((x) => x.id === id);
    return k ? salinKonten(k) : null;
  },
  async findKontenBySlug(slug) {
    const k = demoDesain().konten.find((x) => x.slug === slug);
    return k ? salinKonten(k) : null;
  },
  async findKontenBySlugLama(slug) {
    const k = demoDesain().konten.find((x) => (x.slugLama ?? []).includes(slug));
    return k ? salinKonten(k) : null;
  },
  async insertKonten(v) {
    const sekarang = new Date();
    const rec: KontenRecord = { ...v, id: v.id ?? newId(), createdAt: sekarang, diperbaruiPada: v.diperbaruiPada ?? sekarang };
    demoDesain().konten.push(rec);
    return salinKonten(rec);
  },
  async updateKonten(id, patch) {
    const k = demoDesain().konten.find((x) => x.id === id);
    if (k) Object.assign(k, patch);
  },
  async deleteKonten(id) {
    const arr = demoDesain().konten;
    const i = arr.findIndex((x) => x.id === id);
    if (i >= 0) arr.splice(i, 1);
  },
};

/* ---------------- drizzle ---------------- */

function dbRepo(db: DbExecutor): DesainRepo {
  const lampiran = (v: unknown): LampiranRef[] => (Array.isArray(v) ? (v as LampiranRef[]) : []);
  const keRequest = (r: typeof requestDesain.$inferSelect): RequestRecord => ({
    id: r.id,
    nomorTiket: r.nomorTiket,
    tahun: r.tahun,
    nomorUrut: r.nomorUrut,
    jenisMateri: r.jenisMateri,
    judul: r.judul,
    pemohonId: r.pemohonId,
    bidangId: r.bidangId,
    kegiatanId: r.kegiatanId,
    isiTeks: r.isiTeks,
    ukuranPlatform: r.ukuranPlatform,
    lampiran: lampiran(r.lampiranPaths),
    tenggat: r.tenggat,
    mendesak: r.mendesak,
    alasanMendesak: r.alasanMendesak,
    status: r.status,
    pengerjaId: r.pengerjaId,
    jumlahRevisi: r.jumlahRevisi,
    createdAt: r.createdAt,
  });
  const keVersi = (r: typeof versiDesain.$inferSelect): VersiRecord => ({ id: r.id, requestId: r.requestId, nomorVersi: r.nomorVersi, berkasPath: r.berkasPath, isFinal: r.isFinal, diunggahOleh: r.diunggahOleh, createdAt: r.createdAt });
  const keRiwayat = (r: typeof riwayatRequest.$inferSelect): RiwayatRecord => ({ id: r.id, requestId: r.requestId, dariStatus: r.dariStatus, keStatus: r.keStatus, pelakuId: r.pelakuId, catatan: r.catatan, waktu: r.waktu });
  const keKonten = (r: typeof kontenPublik.$inferSelect): KontenRecord => ({
    id: r.id,
    jenis: r.jenis,
    judul: r.judul,
    slug: r.slug,
    isi: r.isi,
    formatIsi: r.formatIsi === "html" ? "html" : "teks",
    mediaPaths: lampiran(r.mediaPaths),
    terbit: r.terbit,
    terbitPada: r.terbitPada,
    pertamaTerbitPada: r.pertamaTerbitPada,
    slugLama: r.slugLama ?? [],
    penulisId: r.penulisId,
    createdAt: r.createdAt,
    diperbaruiPada: r.diperbaruiPada,
  });
  const tampilPublik = (jenis: JenisKonten, now: Date) =>
    and(eq(kontenPublik.jenis, jenis), eq(kontenPublik.terbit, true), or(isNull(kontenPublik.terbitPada), lte(kontenPublik.terbitPada, now)));

  return {
    async listRequest() {
      return (await db.select().from(requestDesain).orderBy(desc(requestDesain.createdAt))).map(keRequest);
    },
    async getRequest(id) {
      const [r] = await db.select().from(requestDesain).where(eq(requestDesain.id, id)).limit(1);
      return r ? keRequest(r) : null;
    },
    async urutTerakhir(tahun) {
      // Kunci baris terakhir; indeks unik (tahun, nomor_urut) menjamin tiket tidak pernah ganda meski ada pengajuan bersamaan.
      const [r] = await db.select({ urut: requestDesain.nomorUrut }).from(requestDesain).where(eq(requestDesain.tahun, tahun)).orderBy(desc(requestDesain.nomorUrut)).limit(1).for("update");
      return r?.urut ?? 0;
    },
    async insertRequest(v) {
      const { lampiran: files, ...kolom } = v;
      const [r] = await db.insert(requestDesain).values({ ...kolom, lampiranPaths: files }).returning();
      return keRequest(r!);
    },
    async updateRequest(id, patch, dari) {
      if (Object.keys(patch).length === 0) return true;
      const rows = await db
        .update(requestDesain)
        .set(patch)
        .where(dari ? and(eq(requestDesain.id, id), eq(requestDesain.status, dari)) : eq(requestDesain.id, id))
        .returning({ id: requestDesain.id });
      return rows.length > 0;
    },

    async listVersi(requestId) {
      const q = db.select().from(versiDesain);
      const rows = await (requestId ? q.where(eq(versiDesain.requestId, requestId)) : q).orderBy(asc(versiDesain.nomorVersi));
      return rows.map(keVersi);
    },
    async getVersi(id) {
      const [r] = await db.select().from(versiDesain).where(eq(versiDesain.id, id)).limit(1);
      return r ? keVersi(r) : null;
    },
    async insertVersi(v) {
      const [r] = await db.insert(versiDesain).values(v).returning();
      return keVersi(r!);
    },
    async tandaiFinal(requestId, versiId) {
      await db.update(versiDesain).set({ isFinal: false }).where(eq(versiDesain.requestId, requestId));
      await db.update(versiDesain).set({ isFinal: true }).where(and(eq(versiDesain.requestId, requestId), eq(versiDesain.id, versiId)));
    },

    async listRiwayat(requestId) {
      const q = db.select().from(riwayatRequest);
      const rows = await (requestId ? q.where(eq(riwayatRequest.requestId, requestId)) : q).orderBy(asc(riwayatRequest.waktu));
      return rows.map(keRiwayat);
    },
    async insertRiwayat(v) {
      const [r] = await db.insert(riwayatRequest).values(v).returning();
      return keRiwayat(r!);
    },

    async listKonten() {
      return (await db.select().from(kontenPublik).orderBy(desc(kontenPublik.createdAt))).map(keKonten);
    },
    async listKontenTerbit(jenis, now, opsi = {}) {
      const q = db
        .select()
        .from(kontenPublik)
        .where(tampilPublik(jenis, now))
        .orderBy(desc(sql`coalesce(${kontenPublik.terbitPada}, ${kontenPublik.createdAt})`))
        .offset(opsi.offset ?? 0);
      return (await (opsi.limit === undefined ? q : q.limit(opsi.limit))).map(keKonten);
    },
    async hitungKontenTerbit(jenis, now) {
      const [r] = await db.select({ n: count() }).from(kontenPublik).where(tampilPublik(jenis, now));
      return Number(r?.n ?? 0);
    },
    async getKonten(id) {
      const [r] = await db.select().from(kontenPublik).where(eq(kontenPublik.id, id)).limit(1);
      return r ? keKonten(r) : null;
    },
    async findKontenBySlug(slug) {
      const [r] = await db.select().from(kontenPublik).where(eq(kontenPublik.slug, slug)).limit(1);
      return r ? keKonten(r) : null;
    },
    async findKontenBySlugLama(slug) {
      const [r] = await db.select().from(kontenPublik).where(arrayContains(kontenPublik.slugLama, [slug])).limit(1);
      return r ? keKonten(r) : null;
    },
    async insertKonten(v) {
      const { mediaPaths, ...kolom } = v;
      const [r] = await db.insert(kontenPublik).values({ ...kolom, mediaPaths }).returning();
      return keKonten(r!);
    },
    async updateKonten(id, patch) {
      if (Object.keys(patch).length > 0) await db.update(kontenPublik).set(patch).where(eq(kontenPublik.id, id));
    },
    async deleteKonten(id) {
      await db.delete(kontenPublik).where(eq(kontenPublik.id, id));
    },
  };
}

export function desainRepo(db?: DbExecutor | null): DesainRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}

