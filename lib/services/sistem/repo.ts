/**
 * Penyimpanan catatan Status Sistem di `pengaturan_sistem` (kunci `status_sistem`, nilai jsonb).
 * Tanpa migrasi: memakai tabel kunci-nilai yang sudah ada.
 *
 * - Mode db  : `INSERT ... ON CONFLICT DO UPDATE SET nilai = nilai || patch` (penggabungan atomik
 *              per kunci tingkat atas, sehingga job yang selesai bersamaan tidak saling menimpa).
 * - Mode demo: koleksi memori `sistem`.
 */
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { pengaturanSistem } from "@/lib/db/schema";
import { defineDemoCollection } from "@/lib/services/demo/store";
import { usesDatabase } from "@/lib/services/mode";
import type { DbExecutor } from "@/lib/services/tx";
import { KUNCI_STATUS_SISTEM, type StatusSistemTersimpan } from "./types";

const demoSistem = defineDemoCollection<{ status: StatusSistemTersimpan }>("sistem", () => ({ status: {} }));

function bersihkan(nilai: unknown): StatusSistemTersimpan {
  return nilai && typeof nilai === "object" && !Array.isArray(nilai) ? (nilai as StatusSistemTersimpan) : {};
}

export async function bacaStatusSistem(): Promise<StatusSistemTersimpan> {
  if (!usesDatabase()) return structuredClone(demoSistem().status);
  const [row] = await getDb().select({ nilai: pengaturanSistem.nilai }).from(pengaturanSistem).where(eq(pengaturanSistem.kunci, KUNCI_STATUS_SISTEM)).limit(1);
  return bersihkan(row?.nilai);
}

/** Gabungkan `patch` ke catatan tersimpan (kunci tingkat atas diganti utuh). Di dalam transaksi, berikan `u.db`. */
export async function gabungStatusSistem(patch: StatusSistemTersimpan, db?: DbExecutor | null): Promise<void> {
  const bersih = JSON.parse(JSON.stringify(patch)) as StatusSistemTersimpan;
  if (!usesDatabase()) {
    Object.assign(demoSistem().status, bersih);
    return;
  }
  await (db ?? getDb())
    .insert(pengaturanSistem)
    .values({ kunci: KUNCI_STATUS_SISTEM, nilai: bersih, diubahPada: new Date() })
    .onConflictDoUpdate({
      target: pengaturanSistem.kunci,
      set: { nilai: sql`coalesce(${pengaturanSistem.nilai}, '{}'::jsonb) || excluded.nilai`, diubahPada: new Date() },
    });
}
