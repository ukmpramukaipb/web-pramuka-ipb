import { bigserial, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { tstz } from "./_helpers";
import { appUser } from "./akun";

/**
 * Log_Audit (Req 30.1). Append-only: trigger pada migrasi 0001 menolak UPDATE/DELETE
 * oleh siapa pun (Req 30.2). `pelaku_id` null = sistem/anonim (mis. percobaan akses tanpa sesi).
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    pelakuId: uuid("pelaku_id").references(() => appUser.id, { onDelete: "no action" }),
    waktu: tstz("waktu").notNull().defaultNow(),
    aksi: text("aksi").notNull(),
    entitas: text("entitas").notNull(),
    entitasId: text("entitas_id"),
    nilaiSebelum: jsonb("nilai_sebelum"),
    nilaiSesudah: jsonb("nilai_sesudah"),
  },
  (t) => [index("audit_log_waktu_idx").on(t.waktu), index("audit_log_pelaku_idx").on(t.pelakuId), index("audit_log_entitas_idx").on(t.entitas, t.entitasId)],
);
