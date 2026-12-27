/**
 * Service Log_Audit (tugas 21.1, Req 30.1, 30.3): baca catatan audit dengan saringan pelaku, entitas, dan rentang tanggal.
 *
 * Mode demo: gabungan catatan awal dari `seed/audit.ts` dan buffer `lib/audit` (aksi selama sesi ini).
 * Mode db  : select dari tabel `audit_log` (append-only; UPDATE/DELETE ditolak trigger, Req 30.2).
 * Pembina, Ketua_DR, Pemangku_Adat, dan Admin_Sistem dapat membuka halaman Log Audit (izin `audit.baca`).
 */
import "server-only";
import { and, count, desc, eq, gte, ilike, lte, type SQL } from "drizzle-orm";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { DemoAuditRecord } from "@/lib/audit";
import { recentDemoAudit } from "@/lib/audit";
import { auditLog } from "@/lib/db/schema";
import { bandingkanNilai, type PerubahanNilai } from "@/lib/domain/audit-diff";
import { usesDatabase } from "@/lib/services/mode";
import { readExecutor } from "@/lib/services/tx";
import { demoAuditAwal } from "../demo/seed/audit";
import { organisasiRepo } from "../organisasi/repo";

export const UKURAN_HALAMAN_AUDIT = 20;

type ParamMentah = Record<string, string | string[] | undefined>;

/** Baca `searchParams` halaman Log Audit; nilai kosong atau tidak valid diabaikan. */
export function bacaFilterAudit(q: ParamMentah): LogAuditFilter {
  const satu = (k: string) => {
    const v = Array.isArray(q[k]) ? q[k][0] : q[k];
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const tanggal = (k: string) => {
    const v = satu(k);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  };
  const halaman = Number(satu("page") ?? "1");
  return {
    pelakuId: satu("pelaku"),
    entitas: satu("entitas")?.slice(0, 60),
    dari: tanggal("dari"),
    sampai: tanggal("sampai"),
    q: satu("q")?.slice(0, 80),
    page: Number.isInteger(halaman) && halaman >= 1 ? halaman : 1,
  };
}

export interface LogAuditFilter {
  pelakuId?: string | null;
  entitas?: string | null;
  dari?: string | null;
  sampai?: string | null;
  q?: string | null;
  page?: number;
}

export interface LogAuditItem {
  id: string | number;
  waktu: string;
  pelakuId: string | null;
  pelakuNama: string | null;
  aksi: string;
  entitas: string;
  entitasId: string | null;
  perubahan: PerubahanNilai[];
  /** Awalnya dilipat; klik untuk lihat lengkap. */
  adaDiff: boolean;
}

type Actor = SessionUser;

/** Daftar nama entitas yang ada di log sebagai pilihan saringan. */
const ENTITAS_UMUM = [
  "anggota",
  "transaksi",
  "pengajuan_dana",
  "iuran",
  "kegiatan",
  "tugas",
  "presensi",
  "rapat",
  "peminjaman",
  "barang_inventaris",
  "dokumen",
  "request_desain",
  "peran_assignment",
  "pengaturan_sistem",
  "halaman",
];

function demoGabung(): (DemoAuditRecord & { id: string })[] {
  const awal = demoAuditAwal().catatan.map((c, i) => ({ ...c, id: `seed-${i}` }));
  // `recentDemoAudit()` sudah terurut terbaru lebih dulu.
  const aktif = recentDemoAudit().map((c, i) => ({ ...c, id: `live-${i}` }));
  return [...aktif, ...awal];
}

function passFilter(c: DemoAuditRecord, f: LogAuditFilter): boolean {
  if (f.pelakuId !== null && f.pelakuId !== undefined && c.pelakuId !== f.pelakuId) return false;
  if (f.entitas) {
    const e = f.entitas.toLowerCase();
    if (!c.entitas.toLowerCase().includes(e)) return false;
  }
  if (f.q) {
    const q = f.q.toLowerCase();
    if (![c.aksi, c.entitas, c.entitasId ?? "", c.pelakuId ?? ""].some((v) => v.toLowerCase().includes(q))) return false;
  }
  if (f.dari && c.waktu < f.dari) return false;
  if (f.sampai && c.waktu > `${f.sampai}T23:59:59.999Z`) return false;
  return true;
}

export async function listAuditLog(user: Actor, filter: LogAuditFilter = {}) {
  await authorize(user, "audit.baca");
  const page = Math.max(1, filter.page ?? 1);
  const org = organisasiRepo();

  if (!usesDatabase()) {
    const semua = demoGabung();
    const hasil = semua.filter((c) => passFilter(c, filter));
    const slice = hasil.slice((page - 1) * UKURAN_HALAMAN_AUDIT, page * UKURAN_HALAMAN_AUDIT);
    const pelakuIds = [...new Set(slice.map((c) => c.pelakuId).filter((x): x is string => Boolean(x)))];
    const akun = new Map<string, string>();
    for (const id of pelakuIds) akun.set(id, (await org.getAkun(id))?.nama ?? id);
    const rows: LogAuditItem[] = slice.map((c) => {
      const diff = bandingkanNilai(c.sebelum, c.sesudah);
      return { id: c.id, waktu: c.waktu, pelakuId: c.pelakuId, pelakuNama: c.pelakuId ? (akun.get(c.pelakuId) ?? null) : null, aksi: c.aksi, entitas: c.entitas, entitasId: c.entitasId ?? null, perubahan: diff, adaDiff: diff.length > 0 };
    });
    return { rows, total: hasil.length, page, pageSize: UKURAN_HALAMAN_AUDIT, entitasOpsi: ENTITAS_UMUM, adaFilter: Boolean(filter.pelakuId !== undefined || filter.entitas || filter.dari || filter.sampai || filter.q) };
  }

  // Mode DB
  const db = readExecutor()!;
  const c: (SQL | undefined)[] = [];
  if (filter.pelakuId) c.push(eq(auditLog.pelakuId, filter.pelakuId));
  if (filter.entitas) c.push(ilike(auditLog.entitas, `%${filter.entitas}%`));
  if (filter.q) c.push(ilike(auditLog.aksi, `%${filter.q}%`));
  if (filter.dari) c.push(gte(auditLog.waktu, new Date(`${filter.dari}T00:00:00+07:00`)));
  if (filter.sampai) c.push(lte(auditLog.waktu, new Date(`${filter.sampai}T23:59:59+07:00`)));
  const where = c.length ? and(...c) : undefined;
  const [total, rows] = await Promise.all([
    db.select({ n: count() }).from(auditLog).where(where).then((r) => Number(r[0]?.n ?? 0)),
    db.select().from(auditLog).where(where).orderBy(desc(auditLog.waktu)).limit(UKURAN_HALAMAN_AUDIT).offset((page - 1) * UKURAN_HALAMAN_AUDIT),
  ]);
  const pelakuIds = [...new Set(rows.map((r) => r.pelakuId).filter((x): x is string => Boolean(x)))];
  const akun = new Map<string, string>();
  for (const id of pelakuIds) akun.set(id, (await org.getAkun(id))?.nama ?? id);
  const items: LogAuditItem[] = rows.map((r) => {
    const diff = bandingkanNilai(r.nilaiSebelum, r.nilaiSesudah);
    return { id: r.id, waktu: r.waktu.toISOString(), pelakuId: r.pelakuId, pelakuNama: r.pelakuId ? (akun.get(r.pelakuId) ?? null) : null, aksi: r.aksi, entitas: r.entitas, entitasId: r.entitasId, perubahan: diff, adaDiff: diff.length > 0 };
  });
  return { rows: items, total, page, pageSize: UKURAN_HALAMAN_AUDIT, entitasOpsi: ENTITAS_UMUM, adaFilter: Boolean(c.length > 0) };
}

/** Pilihan pelaku untuk filter Log Audit: seluruh akun admin. */
export async function opsiPelakuAudit(user: Actor) {
  await authorize(user, "audit.baca");
  const akun = await organisasiRepo().listAkun();
  return akun.filter((a) => a.status === "aktif").map((a) => ({ id: a.id, nama: a.nama, email: a.email })).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
}
