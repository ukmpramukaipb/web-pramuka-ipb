import "server-only";
import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/lib/db/client";
import { batasPercobaan } from "@/lib/db/schema";
import { authMode } from "@/lib/env";
import { type AturanBatas, type HasilBatas, nilaiBatas } from "./batas";

/** Hasil mencatat satu percobaan. `sebelumnya` = waktu catatan lain dalam jendela (ms), terbaru dulu. */
export interface CatatanBatas {
  id: string;
  hasil: HasilBatas;
  sebelumnya: number[];
}

/**
 * Penyimpanan catatan percobaan. Urutannya selalu: CATAT dulu, baru hitung catatan lain; dengan begitu
 * permintaan serentak tidak bisa sama-sama lolos karena masing-masing melihat catatan yang lain.
 */
export interface PenyimpanBatas {
  catat(kunci: string, aturan: AturanBatas, now: Date): Promise<CatatanBatas>;
  /** Hapus satu catatan (permintaan yang ditolak, atau yang ternyata tidak perlu dihitung). */
  hapus(id: string): Promise<void>;
  /** Hapus semua catatan sebuah kunci (mis. login berhasil mengosongkan hitungan salah sandi akun). */
  hapusKunci(kunci: string): Promise<void>;
}

/* ---------- Memori proses: mode demo dan uji ---------- */

const globalBatas = globalThis as unknown as { __pramukaBatas?: Map<string, { id: string; t: number }[]> };
function petaMemori() {
  globalBatas.__pramukaBatas ??= new Map();
  return globalBatas.__pramukaBatas;
}

export const penyimpanMemori: PenyimpanBatas = {
  async catat(kunci, aturan, now) {
    const peta = petaMemori();
    const t = now.getTime();
    const daftar = (peta.get(kunci) ?? []).filter((c) => c.t > t - aturan.jendelaMs);
    const id = crypto.randomUUID();
    const sebelumnya = daftar.map((c) => c.t).sort((a, b) => b - a);
    daftar.push({ id, t });
    peta.set(kunci, daftar);
    if (peta.size > 20_000) peta.delete(peta.keys().next().value as string);
    return { id, hasil: nilaiBatas(sebelumnya, aturan, t), sebelumnya };
  },
  async hapus(id) {
    for (const [kunci, daftar] of petaMemori()) {
      const sisa = daftar.filter((c) => c.id !== id);
      if (sisa.length !== daftar.length) {
        if (sisa.length) petaMemori().set(kunci, sisa);
        else petaMemori().delete(kunci);
        return;
      }
    }
  },
  async hapusKunci(kunci) {
    petaMemori().delete(kunci);
  },
};

/** Untuk uji: kosongkan catatan memori. */
export function kosongkanBatasMemori(): void {
  petaMemori().clear();
}

/* ---------- Basis data (produksi) ---------- */

export const penyimpanDb: PenyimpanBatas = {
  async catat(kunci, aturan, now) {
    const db = getDb();
    const batasBawah = new Date(now.getTime() - aturan.jendelaMs);
    const [baris] = await db.insert(batasPercobaan).values({ kunci, waktu: now }).returning({ id: batasPercobaan.id });
    const id = baris!.id;
    const lain = await db
      .select({ waktu: batasPercobaan.waktu })
      .from(batasPercobaan)
      .where(and(eq(batasPercobaan.kunci, kunci), gt(batasPercobaan.waktu, batasBawah), ne(batasPercobaan.id, id)))
      .orderBy(desc(batasPercobaan.waktu))
      .limit(aturan.maks);
    // Catatan lama untuk kunci ini tidak dipakai lagi; sisa kunci lain dibersihkan cron harian.
    await db.delete(batasPercobaan).where(and(eq(batasPercobaan.kunci, kunci), lt(batasPercobaan.waktu, batasBawah)));
    const sebelumnya = lain.map((r) => r.waktu.getTime());
    return { id, hasil: nilaiBatas(sebelumnya, aturan, now.getTime()), sebelumnya };
  },
  async hapus(id) {
    await getDb().delete(batasPercobaan).where(eq(batasPercobaan.id, id));
  },
  async hapusKunci(kunci) {
    await getDb().delete(batasPercobaan).where(eq(batasPercobaan.kunci, kunci));
  },
};

/**
 * Penyimpanan yang dipakai: basis data pada mode Supabase. Bila basis data galat, jatuh ke memori proses
 * (tetap membatasi dalam satu instance) dan dicatat ke log, daripada mematikan halaman masuk.
 */
export function penyimpanBatas(): PenyimpanBatas {
  if (authMode() !== "supabase" || !isDatabaseConfigured()) return penyimpanMemori;
  const cadangan = <A extends unknown[], R>(f: (...a: A) => Promise<R>, g: (...a: A) => Promise<R>) =>
    async (...a: A): Promise<R> => {
      try {
        return await f(...a);
      } catch (e) {
        console.error("[batas] basis data tidak bisa dipakai, memakai memori proses", e);
        return g(...a);
      }
    };
  return {
    catat: cadangan(penyimpanDb.catat, penyimpanMemori.catat),
    hapus: cadangan(penyimpanDb.hapus, penyimpanMemori.hapus),
    hapusKunci: cadangan(penyimpanDb.hapusKunci, penyimpanMemori.hapusKunci),
  };
}

/** Langkah cron harian: hapus catatan yang lebih tua dari 1 hari (jendela terpanjang 60 menit). */
export async function bersihkanBatasPercobaan(now: Date): Promise<{ dihapus: number }> {
  if (authMode() !== "supabase" || !isDatabaseConfigured()) return { dihapus: 0 };
  const dihapus = await getDb()
    .delete(batasPercobaan)
    .where(lt(batasPercobaan.waktu, new Date(now.getTime() - 24 * 60 * 60_000)))
    .returning({ id: batasPercobaan.id });
  return { dihapus: dihapus.length };
}
