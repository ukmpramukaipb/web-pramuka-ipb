/** Repositori Modul Keuangan: Drizzle (mode db) dan memori (mode demo) dengan antarmuka sama. */
import { and, asc, eq, inArray, isNotNull, type SQL } from "drizzle-orm";
import { anggaran, bukuKas, iuran, pengajuanDana, pengaturanSistem, tagihanAnggota, transaksi } from "@/lib/db/schema";
import { demoKeuangan } from "../demo/seed/keuangan";
import { demoAktivitas } from "../demo/seed/aktivitas";
import { demoTagihan } from "../demo/seed/tagihan";
import { newId } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import type {
  AnggaranRecord,
  BukuKasRecord,
  IuranFilter,
  IuranRekaman,
  PengajuanDanaBaru,
  PengajuanDanaRecord,
  PosBiaya,
  TransaksiBaru,
  TransaksiRecord,
} from "./types";

export type TransaksiPatch = Partial<Omit<TransaksiRecord, "id" | "createdAt">>;
export type PengajuanPatch = Partial<Pick<PengajuanDanaRecord, "status" | "disetujuiBendaharaOleh" | "disetujuiKetuaOleh" | "alasanTolak">>;
export type IuranPatch = Partial<Pick<IuranRekaman, "status" | "buktiPath" | "transaksiId" | "diverifikasiPada">>;

export interface KeuanganRepo {
  listBukuKas(): Promise<BukuKasRecord[]>;
  /** Seluruh Transaksi (termasuk yang dibatalkan), urut tanggal naik. */
  listTransaksi(): Promise<TransaksiRecord[]>;
  getTransaksi(id: string): Promise<TransaksiRecord | null>;
  insertTransaksi(v: TransaksiBaru): Promise<TransaksiRecord>;
  updateTransaksi(id: string, patch: TransaksiPatch): Promise<void>;

  listAnggaran(): Promise<AnggaranRecord[]>;
  /** Tetapkan (buat atau ganti) Anggaran sebuah Kegiatan. */
  setAnggaranKegiatan(kegiatanId: string, nominal: number): Promise<AnggaranRecord>;

  listPengajuan(): Promise<PengajuanDanaRecord[]>;
  getPengajuan(id: string): Promise<PengajuanDanaRecord | null>;
  insertPengajuan(v: PengajuanDanaBaru): Promise<PengajuanDanaRecord>;
  updatePengajuan(id: string, patch: PengajuanPatch): Promise<void>;

  listIuran(filter?: IuranFilter): Promise<IuranRekaman[]>;
  getIuran(id: string): Promise<IuranRekaman | null>;
  /** Buat tagihan; baris `(anggotaId, bulan)` yang sudah ada dilewati. Mengembalikan baris yang benar-benar dibuat. */
  insertIuran(v: readonly Omit<IuranRekaman, "id" | "buktiPath" | "transaksiId" | "diverifikasiPada">[]): Promise<IuranRekaman[]>;
  updateIuran(id: string, patch: IuranPatch): Promise<void>;
  nominalIuran(): Promise<number>;
  setNominalIuran(nominal: number, olehId: string): Promise<void>;
}

export const NOMINAL_IURAN_BAWAAN = 10_000;
const KUNCI_NOMINAL_IURAN = "nominal_iuran";

const urutTanggal = (a: TransaksiRecord, b: TransaksiRecord) => a.tanggal.localeCompare(b.tanggal) || a.createdAt.getTime() - b.createdAt.getTime();

/* ---------------- demo ---------------- */

/** Iuran memakai koleksi aktivitas; seed Keuangan harus berjalan lebih dulu agar Iuran Lunas sudah bertaut ke Transaksi. */
function iuranDemo(): IuranRekaman[] {
  demoKeuangan();
  return demoAktivitas().iuran as unknown as IuranRekaman[];
}

/** Data Keuangan demo; seed Tagihan dijalankan lebih dulu karena menambahkan Pemasukan dari tagihan yang sudah Lunas. */
function kas() {
  demoTagihan();
  return demoKeuangan();
}

/** Salinan dangkal agar pemanggil memegang nilai "sebelum" yang tidak ikut berubah oleh update (audit demo menyimpan rujukan). */
const salin = <T extends object>(x: T): T => ({ ...x });

const demoRepo: KeuanganRepo = {
  async listBukuKas() {
    return kas().bukuKas.map((b) => ({ ...b }));
  },
  async listTransaksi() {
    return kas().transaksi.map(salin).sort(urutTanggal);
  },
  async getTransaksi(id) {
    const t = kas().transaksi.find((x) => x.id === id);
    return t ? salin(t) : null;
  },
  async insertTransaksi(v) {
    const rec: TransaksiRecord = { ...v, id: newId(), createdAt: new Date() };
    kas().transaksi.push(rec);
    return rec;
  },
  async updateTransaksi(id, patch) {
    const t = kas().transaksi.find((x) => x.id === id);
    if (t) Object.assign(t, patch);
  },

  async listAnggaran() {
    return kas().anggaran.map((a) => ({ ...a }));
  },
  async setAnggaranKegiatan(kegiatanId, nominal) {
    const s = kas();
    const ada = s.anggaran.find((a) => a.kegiatanId === kegiatanId);
    if (ada) {
      ada.nominal = nominal;
      return { ...ada };
    }
    const rec: AnggaranRecord = { id: newId(), kegiatanId, bidangId: null, nominal };
    s.anggaran.push(rec);
    return { ...rec };
  },

  async listPengajuan() {
    return kas().pengajuan.map(salin).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  },
  async getPengajuan(id) {
    const p = kas().pengajuan.find((x) => x.id === id);
    return p ? salin(p) : null;
  },
  async insertPengajuan(v) {
    const rec: PengajuanDanaRecord = { ...v, id: newId(), status: "Diajukan", disetujuiBendaharaOleh: null, disetujuiKetuaOleh: null, alasanTolak: null, createdAt: new Date() };
    kas().pengajuan.push(rec);
    return rec;
  },
  async updatePengajuan(id, patch) {
    const p = kas().pengajuan.find((x) => x.id === id);
    if (p) Object.assign(p, patch);
  },

  async listIuran(f = {}) {
    return iuranDemo()
      .filter((i) => (!f.anggotaId || i.anggotaId === f.anggotaId) && (!f.bulan || i.bulan === f.bulan) && (!f.status || f.status.includes(i.status)))
      .map(salin);
  },
  async getIuran(id) {
    const i = iuranDemo().find((x) => x.id === id);
    return i ? salin(i) : null;
  },
  async insertIuran(v) {
    const arr = iuranDemo();
    const ada = new Set(arr.map((i) => `${i.anggotaId}|${i.bulan}`));
    const baru: IuranRekaman[] = [];
    for (const x of v) {
      if (ada.has(`${x.anggotaId}|${x.bulan}`)) continue;
      baru.push({ ...x, id: newId(), buktiPath: null, transaksiId: null, diverifikasiPada: null });
    }
    arr.push(...baru);
    return baru;
  },
  async updateIuran(id, patch) {
    const i = iuranDemo().find((x) => x.id === id);
    if (i) Object.assign(i, patch);
  },
  async nominalIuran() {
    return kas().pengaturan.nominalIuran;
  },
  async setNominalIuran(nominal) {
    kas().pengaturan.nominalIuran = nominal;
  },
};

/* ---------------- drizzle ---------------- */

function dbRepo(db: DbExecutor): KeuanganRepo {
  type BarisTransaksi = typeof transaksi.$inferSelect;
  type Tautan = { iuranId: string | null; tagihanAnggotaId: string | null };
  const keRecord = (r: BarisTransaksi, tautan: Tautan): TransaksiRecord => ({
    id: r.id,
    bukuKasId: r.bukuKasId,
    tanggal: r.tanggal,
    jenis: r.jenis,
    nominal: r.nominal,
    kategori: r.kategori,
    keterangan: r.keterangan,
    kegiatanId: r.kegiatanId,
    pengajuanDanaId: r.pengajuanDanaId,
    iuranId: tautan.iuranId,
    tagihanAnggotaId: tautan.tagihanAnggotaId,
    buktiPath: r.buktiPath,
    buktiStatus: r.buktiStatus,
    dibatalkan: r.dibatalkan,
    alasanUbah: r.alasanUbah,
    dicatatOleh: r.dicatatOleh,
    createdAt: r.createdAt,
  });
  /** Transaksi → Iuran / baris Tagihan asalnya. `transaksiId` diisi untuk satu transaksi saja. */
  const peta = async (transaksiId?: string): Promise<(id: string) => Tautan> => {
    const [iu, tg] = await Promise.all([
      db
        .select({ id: iuran.id, transaksiId: iuran.transaksiId })
        .from(iuran)
        .where(transaksiId ? eq(iuran.transaksiId, transaksiId) : isNotNull(iuran.transaksiId)),
      db
        .select({ id: tagihanAnggota.id, transaksiId: tagihanAnggota.transaksiId })
        .from(tagihanAnggota)
        .where(transaksiId ? eq(tagihanAnggota.transaksiId, transaksiId) : isNotNull(tagihanAnggota.transaksiId)),
    ]);
    const pIuran = new Map(iu.map((r) => [r.transaksiId!, r.id]));
    const pTagihan = new Map(tg.map((r) => [r.transaksiId!, r.id]));
    return (id) => ({ iuranId: pIuran.get(id) ?? null, tagihanAnggotaId: pTagihan.get(id) ?? null });
  };
  const keIuran = (r: typeof iuran.$inferSelect): IuranRekaman => ({ id: r.id, anggotaId: r.anggotaId, bulan: r.bulan, nominal: r.nominal, status: r.status, buktiPath: r.buktiPath, transaksiId: r.transaksiId, diverifikasiPada: r.diverifikasiPada });
  const keAnggaran = (r: typeof anggaran.$inferSelect): AnggaranRecord => ({ id: r.id, kegiatanId: r.kegiatanId, bidangId: r.bidangId, nominal: r.nominal });
  const kePengajuan = (r: typeof pengajuanDana.$inferSelect): PengajuanDanaRecord => ({
    id: r.id,
    kegiatanId: r.kegiatanId,
    bidangId: r.bidangId,
    diajukanOleh: r.diajukanOleh,
    posBiaya: r.posBiaya as PosBiaya[],
    total: r.total,
    tanggalDibutuhkan: r.tanggalDibutuhkan,
    status: r.status,
    disetujuiBendaharaOleh: r.disetujuiBendaharaOleh,
    disetujuiKetuaOleh: r.disetujuiKetuaOleh,
    alasanTolak: r.alasanTolak,
    createdAt: r.createdAt,
  });

  return {
    async listBukuKas() {
      return (await db.select().from(bukuKas).orderBy(asc(bukuKas.createdAt))).map((b) => ({ id: b.id, nama: b.nama, saldoAwal: b.saldoAwal }));
    },
    async listTransaksi() {
      const [rows, tautan] = await Promise.all([db.select().from(transaksi).orderBy(asc(transaksi.tanggal), asc(transaksi.createdAt)), peta()]);
      return rows.map((r) => keRecord(r, tautan(r.id)));
    },
    async getTransaksi(id) {
      const [r] = await db.select().from(transaksi).where(eq(transaksi.id, id)).limit(1);
      if (!r) return null;
      return keRecord(r, (await peta(r.id))(r.id));
    },
    async insertTransaksi(v) {
      const { iuranId, tagihanAnggotaId, ...kolom } = v;
      const [r] = await db.insert(transaksi).values(kolom).returning();
      return keRecord(r!, { iuranId, tagihanAnggotaId: tagihanAnggotaId ?? null });
    },
    async updateTransaksi(id, patch) {
      const { iuranId: _abaikan, tagihanAnggotaId: _abaikanJuga, ...kolom } = patch;
      void _abaikan;
      void _abaikanJuga;
      if (Object.keys(kolom).length > 0) await db.update(transaksi).set(kolom).where(eq(transaksi.id, id));
    },

    async listAnggaran() {
      return (await db.select().from(anggaran)).map(keAnggaran);
    },
    async setAnggaranKegiatan(kegiatanId, nominal) {
      const [ada] = await db.select().from(anggaran).where(eq(anggaran.kegiatanId, kegiatanId)).limit(1);
      if (ada) {
        const [r] = await db.update(anggaran).set({ nominal }).where(eq(anggaran.id, ada.id)).returning();
        return keAnggaran(r!);
      }
      const [r] = await db.insert(anggaran).values({ kegiatanId, nominal }).returning();
      return keAnggaran(r!);
    },

    async listPengajuan() {
      return (await db.select().from(pengajuanDana)).map(kePengajuan).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async getPengajuan(id) {
      const [r] = await db.select().from(pengajuanDana).where(eq(pengajuanDana.id, id)).limit(1);
      return r ? kePengajuan(r) : null;
    },
    async insertPengajuan(v) {
      const [r] = await db.insert(pengajuanDana).values(v).returning();
      return kePengajuan(r!);
    },
    async updatePengajuan(id, patch) {
      await db.update(pengajuanDana).set(patch).where(eq(pengajuanDana.id, id));
    },

    async listIuran(f = {}) {
      const c: (SQL | undefined)[] = [];
      if (f.anggotaId) c.push(eq(iuran.anggotaId, f.anggotaId));
      if (f.bulan) c.push(eq(iuran.bulan, f.bulan));
      if (f.status && f.status.length > 0) c.push(inArray(iuran.status, [...f.status]));
      return (await db.select().from(iuran).where(c.length ? and(...c) : undefined).orderBy(asc(iuran.bulan))).map(keIuran);
    },
    async getIuran(id) {
      const [r] = await db.select().from(iuran).where(eq(iuran.id, id)).limit(1);
      return r ? keIuran(r) : null;
    },
    async insertIuran(v) {
      if (v.length === 0) return [];
      const rows = await db
        .insert(iuran)
        .values(v.map((x) => ({ anggotaId: x.anggotaId, bulan: x.bulan, nominal: x.nominal, status: x.status })))
        .onConflictDoNothing({ target: [iuran.anggotaId, iuran.bulan] })
        .returning();
      return rows.map(keIuran);
    },
    async updateIuran(id, patch) {
      await db.update(iuran).set(patch).where(eq(iuran.id, id));
    },
    async nominalIuran() {
      const [r] = await db.select().from(pengaturanSistem).where(eq(pengaturanSistem.kunci, KUNCI_NOMINAL_IURAN)).limit(1);
      const n = Number(r?.nilai);
      return Number.isInteger(n) && n >= 1000 ? n : NOMINAL_IURAN_BAWAAN;
    },
    async setNominalIuran(nominal, olehId) {
      await db
        .insert(pengaturanSistem)
        .values({ kunci: KUNCI_NOMINAL_IURAN, nilai: nominal, diubahOleh: olehId, diubahPada: new Date() })
        .onConflictDoUpdate({ target: pengaturanSistem.kunci, set: { nilai: nominal, diubahOleh: olehId, diubahPada: new Date() } });
    },
  };
}

export function keuanganRepo(db?: DbExecutor | null): KeuanganRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
