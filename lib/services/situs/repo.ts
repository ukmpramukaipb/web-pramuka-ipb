/**
 * Repositori Pengaturan Situs: satu baris `pengaturan_sistem` berkunci `situs` (jsonb berisi objek per bagian).
 * Mode demo menyimpan objek yang sama di memori proses. Tidak ada perubahan skema basis data.
 */
import { eq, sql } from "drizzle-orm";
import { pengaturanSistem } from "@/lib/db/schema";
import { defineDemoCollection } from "../demo/store";
import { usesDatabase } from "../mode";
import { type DbExecutor, readExecutor } from "../tx";
import { KUNCI_SITUS } from "./types";

export interface SitusRepo {
  /** Nilai mentah jsonb (objek kosong bila belum pernah disimpan). */
  baca(): Promise<Record<string, unknown>>;
  /**
   * Ganti SATU bagian tanpa menyentuh bagian lain (aman bila dua pengurus menyimpan bagian berbeda
   * bersamaan). `null` = hapus bagian sehingga kembali ke teks bawaan.
   */
  tulisBagian(bagian: string, nilai: object | null, olehId: string | null): Promise<void>;
}

const demoSitus = defineDemoCollection("situs", () => ({ nilai: {} as Record<string, unknown> }));

const demoRepo: SitusRepo = {
  async baca() {
    return structuredClone(demoSitus().nilai);
  },
  async tulisBagian(bagian, nilai) {
    const s = demoSitus();
    if (nilai === null) delete s.nilai[bagian];
    else s.nilai[bagian] = structuredClone(nilai);
  },
};

function dbRepo(db: DbExecutor): SitusRepo {
  return {
    async baca() {
      const [r] = await db.select({ nilai: pengaturanSistem.nilai }).from(pengaturanSistem).where(eq(pengaturanSistem.kunci, KUNCI_SITUS)).limit(1);
      const v = r?.nilai;
      return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
    },
    async tulisBagian(bagian, nilai, olehId) {
      const awal = nilai === null ? {} : { [bagian]: nilai };
      // `||` mengganti kunci teratas yang sama saja; `-` menghapus satu kunci. Bagian lain tetap utuh.
      const gabung =
        nilai === null
          ? sql`${pengaturanSistem.nilai} - ${bagian}::text`
          : sql`${pengaturanSistem.nilai} || ${JSON.stringify(awal)}::jsonb`;
      const now = new Date();
      await db
        .insert(pengaturanSistem)
        .values({ kunci: KUNCI_SITUS, nilai: awal, diubahOleh: olehId, diubahPada: now })
        .onConflictDoUpdate({ target: pengaturanSistem.kunci, set: { nilai: gabung, diubahOleh: olehId, diubahPada: now } });
    },
  };
}

/** Repositori sesuai mode data. Di dalam transaksi, berikan `u.db`. */
export function situsRepo(db?: DbExecutor | null): SitusRepo {
  if (!usesDatabase()) return demoRepo;
  return dbRepo(db ?? readExecutor()!);
}
