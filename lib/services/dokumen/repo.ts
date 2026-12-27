/** Repositori Modul_Dokumen: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { dokumen } from "@/lib/db/schema";
import type { JenisDokumen, TingkatAkses } from "@/lib/domain/dokumen";
import { type DokumenRecord, demoDokumen } from "../demo/seed/dokumen";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";

export type { DokumenRecord };

export interface DokumenFilterRepo {
  /** Tingkat akses yang boleh dibaca pemanggil; kosong = tidak ada hasil. Penegakan akses dilakukan di sini, bukan di UI. */
  tingkat: readonly TingkatAkses[];
  jenis?: JenisDokumen;
  periodeId?: string;
  bidangId?: string;
  kegiatanId?: string;
  sumber?: string;
  tugasId?: string;
  /** Batasi ke beberapa jenis (mis. Surat Masuk dan Surat Keluar). */
  jenisIn?: readonly JenisDokumen[];
}

export type DokumenBaru = Omit<DokumenRecord, "id" | "createdAt">;

export interface DokumenRepo {
  list(filter: DokumenFilterRepo): Promise<DokumenRecord[]>;
  get(id: string): Promise<DokumenRecord | null>;
  insert(v: DokumenBaru): Promise<DokumenRecord>;
  setBerkas(id: string, berkas: { berkasPath: string; berkasBucket: string; berkasNama: string | null }): Promise<void>;
  /** Urut Surat Keluar tertinggi pada tahun WIB tersebut (0 bila belum ada). Mode db mengunci baris terakhir dalam transaksi. */
  urutTerakhir(tahun: number): Promise<number>;
}

const terbaru = (a: DokumenRecord, b: DokumenRecord) => b.createdAt.getTime() - a.createdAt.getTime();

const demoRepo: DokumenRepo = {
  async list(f) {
    return demoDokumen()
      .dokumen.filter(
        (d) =>
          f.tingkat.includes(d.tingkatAkses) &&
          (!f.jenis || d.jenis === f.jenis) &&
          (!f.jenisIn || f.jenisIn.includes(d.jenis)) &&
          (!f.periodeId || d.periodeId === f.periodeId) &&
          (!f.bidangId || d.bidangId === f.bidangId) &&
          (!f.kegiatanId || d.kegiatanId === f.kegiatanId) &&
          (!f.sumber || d.sumber === f.sumber) &&
          (!f.tugasId || d.tugasId === f.tugasId),
      )
      .map((d) => ({ ...d }))
      .sort(terbaru);
  },
  async get(id) {
    const d = demoDokumen().dokumen.find((x) => x.id === id);
    return d ? { ...d } : null;
  },
  async insert(v) {
    const rec: DokumenRecord = { ...v, id: newId(), createdAt: new Date() };
    demoDokumen().dokumen.push(rec);
    return { ...rec };
  },
  async setBerkas(id, berkas) {
    const d = demoDokumen().dokumen.find((x) => x.id === id);
    if (d) Object.assign(d, berkas);
  },
  async urutTerakhir(tahun) {
    return demoDokumen()
      .dokumen.filter((d) => d.tahunSurat === tahun && d.nomorUrut !== null)
      .reduce((m, d) => Math.max(m, d.nomorUrut!), 0);
  },
};

function dbRepo(db: DbExecutor): DokumenRepo {
  return {
    async list(f) {
      if (f.tingkat.length === 0) return [];
      const c: (SQL | undefined)[] = [inArray(dokumen.tingkatAkses, [...f.tingkat])];
      if (f.jenis) c.push(eq(dokumen.jenis, f.jenis));
      if (f.jenisIn && f.jenisIn.length > 0) c.push(inArray(dokumen.jenis, [...f.jenisIn]));
      if (f.periodeId) c.push(eq(dokumen.periodeId, f.periodeId));
      if (f.bidangId) c.push(eq(dokumen.bidangId, f.bidangId));
      if (f.kegiatanId) c.push(eq(dokumen.kegiatanId, f.kegiatanId));
      if (f.sumber) c.push(eq(dokumen.sumber, f.sumber));
      if (f.tugasId) c.push(eq(dokumen.tugasId, f.tugasId));
      return db.select().from(dokumen).where(and(...c)).orderBy(desc(dokumen.createdAt));
    },
    async get(id) {
      const [d] = await db.select().from(dokumen).where(eq(dokumen.id, id)).limit(1);
      return d ?? null;
    },
    async insert(v) {
      const [d] = await db.insert(dokumen).values(v).returning();
      return d!;
    },
    async setBerkas(id, berkas) {
      await db.update(dokumen).set(berkas).where(eq(dokumen.id, id));
    },
    async urutTerakhir(tahun) {
      // Kunci baris terakhir; indeks unik (tahun_surat, nomor_urut) menjamin nomor tidak pernah ganda meski ada pembuatan bersamaan.
      const [r] = await db.select({ urut: dokumen.nomorUrut }).from(dokumen).where(eq(dokumen.tahunSurat, tahun)).orderBy(desc(dokumen.nomorUrut)).limit(1).for("update");
      return r?.urut ?? 0;
    },
  };
}

export function dokumenRepo(db?: DbExecutor | null): DokumenRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
