/** Repositori Tagihan dan QRIS: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { pengaturanSistem, tagihan, tagihanAnggota } from "@/lib/db/schema";
import { demoTagihan } from "../demo/seed/tagihan";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type {
  QrisRecord,
  StatusTagihanAnggota,
  TagihanAnggotaFilter,
  TagihanAnggotaPatch,
  TagihanAnggotaRecord,
  TagihanBaru,
  TagihanPatch,
  TagihanRecord,
} from "./types";

export const KUNCI_QRIS = "qris_pembayaran";
/** Baris tagihan_anggota disisipkan per potongan agar satu pernyataan tidak terlalu besar. */
const POTONGAN_SISIP = 500;

export interface TagihanRepo {
  /** Terbaru lebih dulu. */
  listTagihan(): Promise<TagihanRecord[]>;
  getTagihan(id: string): Promise<TagihanRecord | null>;
  /** Buat tagihan beserta satu baris `belum_bayar` per Anggota. */
  insertTagihan(v: TagihanBaru, anggotaIds: readonly string[]): Promise<{ tagihan: TagihanRecord; baris: TagihanAnggotaRecord[] }>;
  updateTagihan(id: string, patch: TagihanPatch): Promise<void>;
  /** Hapus tagihan; baris anggotanya ikut terhapus. */
  deleteTagihan(id: string): Promise<void>;

  listBaris(f?: TagihanAnggotaFilter): Promise<TagihanAnggotaRecord[]>;
  getBaris(id: string): Promise<TagihanAnggotaRecord | null>;
  /**
   * Ubah satu baris hanya bila statusnya masih salah satu `statusSebelum` (cegah dua Bendahara memverifikasi
   * klaim yang sama, atau Anggota membatalkan klaim yang baru saja diverifikasi). false = status sudah berubah.
   */
  updateBaris(id: string, patch: TagihanAnggotaPatch, statusSebelum: readonly StatusTagihanAnggota[]): Promise<boolean>;

  qris(): Promise<QrisRecord | null>;
  /** null = hapus QRIS. */
  setQris(v: QrisRecord | null, olehId: string): Promise<void>;
}

const salin = <T extends object>(x: T): T => ({ ...x });

const demoRepo: TagihanRepo = {
  async listTagihan() {
    return demoTagihan().tagihan.map(salin).sort((a, b) => b.dibuatPada.getTime() - a.dibuatPada.getTime());
  },
  async getTagihan(id) {
    const t = demoTagihan().tagihan.find((x) => x.id === id);
    return t ? salin(t) : null;
  },
  async insertTagihan(v, anggotaIds) {
    const s = demoTagihan();
    const now = new Date();
    const rec: TagihanRecord = { ...v, id: newId(), ditutup: false, ditutupPada: null, dibuatPada: now };
    const baris = [...new Set(anggotaIds)].map<TagihanAnggotaRecord>((anggotaId) => ({
      id: newId(),
      tagihanId: rec.id,
      anggotaId,
      status: "belum_bayar",
      klaimPada: null,
      buktiPath: null,
      catatanAnggota: null,
      alasanTolak: null,
      catatanBendahara: null,
      diverifikasiOleh: null,
      diverifikasiPada: null,
      transaksiId: null,
      createdAt: now,
    }));
    s.tagihan.push(rec);
    s.baris.push(...baris);
    return { tagihan: salin(rec), baris: baris.map(salin) };
  },
  async updateTagihan(id, patch) {
    const t = demoTagihan().tagihan.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  },
  async deleteTagihan(id) {
    const s = demoTagihan();
    s.tagihan = s.tagihan.filter((x) => x.id !== id);
    s.baris = s.baris.filter((x) => x.tagihanId !== id);
  },

  async listBaris(f = {}) {
    return demoTagihan()
      .baris.filter((b) => (!f.tagihanId || b.tagihanId === f.tagihanId) && (!f.anggotaId || b.anggotaId === f.anggotaId) && (!f.status || f.status.includes(b.status)))
      .map(salin);
  },
  async getBaris(id) {
    const b = demoTagihan().baris.find((x) => x.id === id);
    return b ? salin(b) : null;
  },
  async updateBaris(id, patch, statusSebelum) {
    const b = demoTagihan().baris.find((x) => x.id === id);
    if (!b || !statusSebelum.includes(b.status)) return false;
    Object.assign(b, patch);
    return true;
  },

  async qris() {
    const q = demoTagihan().qris;
    return q ? salin(q) : null;
  },
  async setQris(v) {
    demoTagihan().qris = v ? salin(v) : null;
  },
};

function dbRepo(db: DbExecutor): TagihanRepo {
  const keTagihan = (r: typeof tagihan.$inferSelect): TagihanRecord => ({
    id: r.id,
    judul: r.judul,
    keterangan: r.keterangan,
    nominal: r.nominal,
    tenggat: r.tenggat,
    bukuKasId: r.bukuKasId,
    sasaran: r.sasaran,
    sasaranJenjang: r.sasaranJenjang,
    ditutup: r.ditutup,
    ditutupPada: r.ditutupPada,
    dibuatOleh: r.dibuatOleh,
    dibuatPada: r.dibuatPada,
  });
  const keBaris = (r: typeof tagihanAnggota.$inferSelect): TagihanAnggotaRecord => ({
    id: r.id,
    tagihanId: r.tagihanId,
    anggotaId: r.anggotaId,
    status: r.status,
    klaimPada: r.klaimPada,
    buktiPath: r.buktiPath,
    catatanAnggota: r.catatanAnggota,
    alasanTolak: r.alasanTolak,
    catatanBendahara: r.catatanBendahara,
    diverifikasiOleh: r.diverifikasiOleh,
    diverifikasiPada: r.diverifikasiPada,
    transaksiId: r.transaksiId,
    createdAt: r.createdAt,
  });

  return {
    async listTagihan() {
      return (await db.select().from(tagihan).orderBy(desc(tagihan.dibuatPada))).map(keTagihan);
    },
    async getTagihan(id) {
      const [r] = await db.select().from(tagihan).where(eq(tagihan.id, id)).limit(1);
      return r ? keTagihan(r) : null;
    },
    async insertTagihan(v, anggotaIds) {
      const [r] = await db.insert(tagihan).values(v).returning();
      const rec = keTagihan(r!);
      const ids = [...new Set(anggotaIds)];
      const baris: TagihanAnggotaRecord[] = [];
      for (let i = 0; i < ids.length; i += POTONGAN_SISIP) {
        const rows = await db
          .insert(tagihanAnggota)
          .values(ids.slice(i, i + POTONGAN_SISIP).map((anggotaId) => ({ tagihanId: rec.id, anggotaId })))
          .returning();
        baris.push(...rows.map(keBaris));
      }
      return { tagihan: rec, baris };
    },
    async updateTagihan(id, patch) {
      if (Object.keys(patch).length > 0) await db.update(tagihan).set(patch).where(eq(tagihan.id, id));
    },
    async deleteTagihan(id) {
      await db.delete(tagihan).where(eq(tagihan.id, id));
    },

    async listBaris(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.tagihanId) c.push(eq(tagihanAnggota.tagihanId, f.tagihanId));
      if (f.anggotaId) c.push(eq(tagihanAnggota.anggotaId, f.anggotaId));
      if (f.status && f.status.length > 0) c.push(inArray(tagihanAnggota.status, [...f.status]));
      return (await db.select().from(tagihanAnggota).where(c.length ? and(...c) : undefined).orderBy(asc(tagihanAnggota.createdAt))).map(keBaris);
    },
    async getBaris(id) {
      const [r] = await db.select().from(tagihanAnggota).where(eq(tagihanAnggota.id, id)).limit(1);
      return r ? keBaris(r) : null;
    },
    async updateBaris(id, patch, statusSebelum) {
      const rows = await db
        .update(tagihanAnggota)
        .set(patch)
        .where(and(eq(tagihanAnggota.id, id), inArray(tagihanAnggota.status, [...statusSebelum])))
        .returning({ id: tagihanAnggota.id });
      return rows.length > 0;
    },

    async qris() {
      const [r] = await db.select({ nilai: pengaturanSistem.nilai }).from(pengaturanSistem).where(eq(pengaturanSistem.kunci, KUNCI_QRIS)).limit(1);
      const v = r?.nilai as Partial<QrisRecord> | undefined;
      if (!v || typeof v.path !== "string" || typeof v.mime !== "string") return null;
      return { path: v.path, mime: v.mime, namaPenerima: v.namaPenerima ?? null, catatan: v.catatan ?? null, diubahPada: v.diubahPada ?? new Date(0).toISOString() };
    },
    async setQris(v, olehId) {
      if (!v) {
        await db.delete(pengaturanSistem).where(eq(pengaturanSistem.kunci, KUNCI_QRIS));
        return;
      }
      await db
        .insert(pengaturanSistem)
        .values({ kunci: KUNCI_QRIS, nilai: v, diubahOleh: olehId, diubahPada: new Date() })
        .onConflictDoUpdate({ target: pengaturanSistem.kunci, set: { nilai: v, diubahOleh: olehId, diubahPada: new Date() } });
    },
  };
}

export function tagihanRepo(db?: DbExecutor | null): TagihanRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
