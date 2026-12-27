/**
 * Penulis Log_Audit (Req 2.3, 30.1). Tabel `audit_log` append-only (trigger migrasi 0001).
 *
 * - Mode Supabase + DATABASE_URL: insert ke `audit_log`. Untuk aksi tulis, kirim `tx` agar
 *   audit atomik dengan perubahan data (gagal audit = transaksi batal).
 * - Mode demo / tanpa DB: dicatat ke log server dan buffer memori (lihat `recentDemoAudit`).
 */
import { authMode } from "@/lib/env";
import { type Database, getDb, isDatabaseConfigured } from "@/lib/db/client";
import { auditLog } from "@/lib/db/schema";

export interface AuditEntry {
  /** null = sistem atau pengunjung tanpa sesi. */
  pelakuId: string | null;
  aksi: string;
  entitas: string;
  entitasId?: string | null;
  sebelum?: unknown;
  sesudah?: unknown;
}

type DbExecutor = Pick<Database, "insert">;

export interface DemoAuditRecord extends AuditEntry {
  waktu: string;
}

const DEMO_BUFFER_LIMIT = 200;
const globalForAudit = globalThis as unknown as { __pramukaDemoAudit?: DemoAuditRecord[] };

function demoBuffer(): DemoAuditRecord[] {
  globalForAudit.__pramukaDemoAudit ??= [];
  return globalForAudit.__pramukaDemoAudit;
}

/** Catatan audit terbaru di mode demo (paling baru di depan). */
export function recentDemoAudit(): readonly DemoAuditRecord[] {
  return [...demoBuffer()].reverse();
}

function usesDatabase(): boolean {
  return authMode() === "supabase" && isDatabaseConfigured();
}

/** JSON-kan nilai (Date → ISO, undefined → null) agar aman untuk jsonb. */
function toJson(value: unknown): unknown {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value));
}

export async function writeAudit(entry: AuditEntry, opts: { tx?: DbExecutor } = {}): Promise<void> {
  const row = {
    pelakuId: entry.pelakuId,
    aksi: entry.aksi,
    entitas: entry.entitas,
    entitasId: entry.entitasId ?? null,
    nilaiSebelum: toJson(entry.sebelum),
    nilaiSesudah: toJson(entry.sesudah),
  };
  if (!usesDatabase()) {
    const record: DemoAuditRecord = { ...entry, waktu: new Date().toISOString() };
    const buf = demoBuffer();
    buf.push(record);
    if (buf.length > DEMO_BUFFER_LIMIT) buf.splice(0, buf.length - DEMO_BUFFER_LIMIT);
    console.info("[audit:demo]", JSON.stringify(record));
    return;
  }
  await (opts.tx ?? getDb()).insert(auditLog).values(row);
}

/**
 * Catat penolakan akses (Req 2.3). Tidak pernah melempar: kegagalan pencatatan dilaporkan ke
 * log server agar respons 403 tetap terkirim.
 */
export async function writeAccessDenied(detail: {
  pelakuId: string | null;
  path?: string;
  permission?: string;
  scope?: unknown;
}): Promise<void> {
  try {
    await writeAudit({
      pelakuId: detail.pelakuId,
      aksi: "akses_ditolak",
      entitas: detail.path ? "halaman" : "izin",
      entitasId: detail.path ?? detail.permission ?? null,
      sesudah: { path: detail.path, permission: detail.permission, scope: detail.scope },
    });
  } catch (error) {
    console.error("[audit] gagal mencatat akses_ditolak", error);
  }
}
