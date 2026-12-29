/**
 * Dispatcher notifikasi (Req 25.1, 25.2, 25.4).
 *
 * - `kirimNotifikasi()` menulis Notifikasi in-app; bila penerima mengaktifkan email untuk kategori
 *   tersebut, email diantrekan di outbox (dikirim `prosesOutbox()` saat cron `tick`).
 * - `jadwalkanPengingat()` mengantrekan Notifikasi in-app untuk waktu tertentu (pengingat rapat,
 *   tenggat, dll.) dengan kunci idempoten; diterbitkan oleh `prosesOutbox()` saat jatuh tempo.
 *
 * Fungsi di sini adalah infrastruktur internal yang dipanggil service SETELAH otorisasi; bukan
 * Server Action. Mode data mengikuti `lib/services/mode.ts`.
 */
import { and, asc, count, desc, eq, inArray, lte, min, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { appUser, notificationOutbox, notifikasi, preferensiNotifikasi } from "@/lib/db/schema";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { demoOrganisasi } from "@/lib/services/demo/seed/organisasi";
import { newId } from "@/lib/services/demo/store";
import { usesDatabase } from "@/lib/services/mode";
import type { DbExecutor } from "@/lib/services/tx";
import { syaratPengingatTerpenuhi } from "@/lib/services/rapat/pengingat";
import { type EmailSender, pengirimEmail, susunEmail } from "./email";
import { emailBelumDiatur, type HasilKirim, langkahOutbox, PESAN_EMAIL_BELUM_DIATUR } from "./outbox";
import { KATEGORI_NOTIFIKASI, type KategoriNotifikasi, type NotifikasiRecord, type OutboxPayload, type OutboxRecord, type SyaratPengingat } from "./types";

export * from "./types";

export interface NotifikasiBaru {
  userIds: readonly string[];
  kategori: KategoriNotifikasi;
  judul: string;
  isi?: string | null;
  /** Path internal tujuan saat notifikasi dibuka, mis. `/anggota/presensi`. */
  tautan?: string | null;
  /** true = antrekan email ke semua penerima tanpa memeriksa preferensi (mis. pesan Pembina, Req 16.1). */
  emailWajib?: boolean;
}

/** Hanya path internal yang diterima sebagai tautan (cegah open redirect). */
export function tautanAman(tautan: string | null | undefined): string | null {
  if (!tautan) return null;
  return tautan.startsWith("/") && !tautan.startsWith("//") && !tautan.includes("\\") ? tautan : null;
}

function unik(ids: readonly string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

/** Tulis Notifikasi in-app + antrekan email sesuai preferensi. Mengembalikan jumlah penerima. */
export async function kirimNotifikasi(input: NotifikasiBaru, opts: { db?: DbExecutor | null; now?: Date } = {}): Promise<number> {
  const userIds = unik(input.userIds);
  if (userIds.length === 0) return 0;
  const now = opts.now ?? new Date();
  const tautan = tautanAman(input.tautan);
  const payload: OutboxPayload = { judul: input.judul, isi: input.isi ?? null, tautan };

  if (!usesDatabase()) {
    const store = demoNotifikasi();
    for (const userId of userIds) {
      store.notifikasi.push({ id: newId(), userId, kategori: input.kategori, judul: input.judul, isi: input.isi ?? null, tautan, dibaca: false, dibuatPada: now });
    }
    const emailOn = input.emailWajib ? new Set(userIds) : new Set(store.preferensi.filter((p) => p.kategori === input.kategori && p.email && userIds.includes(p.userId)).map((p) => p.userId));
    for (const userId of emailOn) store.outbox.push(outboxBaru({ userId, kanal: "email", kategori: input.kategori, payload, nextAttempt: now }));
    return userIds.length;
  }

  const db = opts.db ?? getDb();
  await db.insert(notifikasi).values(userIds.map((userId) => ({ userId, kategori: input.kategori, judul: input.judul, isi: input.isi ?? null, tautan })));
  const prefs = input.emailWajib
    ? userIds.map((userId) => ({ userId }))
    : await db
        .select({ userId: preferensiNotifikasi.userId })
        .from(preferensiNotifikasi)
        .where(and(eq(preferensiNotifikasi.kategori, input.kategori), eq(preferensiNotifikasi.email, true), inArray(preferensiNotifikasi.userId, userIds)));
  if (prefs.length > 0) {
    await db.insert(notificationOutbox).values(prefs.map((p) => ({ userId: p.userId, kanal: "email" as const, kategori: input.kategori, payload, nextAttempt: now })));
  }
  return userIds.length;
}

function outboxBaru(v: Pick<OutboxRecord, "userId" | "kanal" | "kategori" | "payload" | "nextAttempt"> & { dedupeKey?: string | null }): OutboxRecord {
  return { id: newId(), dedupeKey: v.dedupeKey ?? null, status: "menunggu", retryCount: 0, errorTerakhir: null, createdAt: new Date(), ...v };
}

export interface PengingatBaru extends NotifikasiBaru {
  /** Diperiksa saat jatuh tempo; pengingat dibuang bila syarat tidak lagi terpenuhi. */
  syarat?: SyaratPengingat;
  kirimPada: Date;
  /** Kunci idempoten, mis. `rapat:<id>:h-1`; digabung dengan ID penerima. */
  dedupeKey: string;
}

/** Antrekan pengingat berbasis waktu; pengingat dengan kunci yang sama tidak diantrekan dua kali. */
export async function jadwalkanPengingat(input: PengingatBaru, opts: { db?: DbExecutor | null } = {}): Promise<number> {
  const userIds = unik(input.userIds);
  const payload: OutboxPayload = { judul: input.judul, isi: input.isi ?? null, tautan: tautanAman(input.tautan), ...(input.syarat ? { syarat: input.syarat } : {}) };
  const rows = userIds.map((userId) => ({ userId, kanal: "in_app" as const, kategori: input.kategori, payload, nextAttempt: input.kirimPada, dedupeKey: `${input.dedupeKey}:${userId}` }));
  if (rows.length === 0) return 0;

  if (!usesDatabase()) {
    const store = demoNotifikasi();
    const ada = new Set(store.outbox.map((o) => o.dedupeKey));
    const baru = rows.filter((r) => !ada.has(r.dedupeKey));
    store.outbox.push(...baru.map(outboxBaru));
    return baru.length;
  }
  const db = opts.db ?? getDb();
  const inserted = await db.insert(notificationOutbox).values(rows).onConflictDoNothing({ target: notificationOutbox.dedupeKey }).returning({ id: notificationOutbox.id });
  return inserted.length;
}

export interface RingkasanOutbox {
  diproses: number;
  terkirim: number;
  dijadwalkanUlang: number;
  gagal: number;
  /** Email yang tidak dikirim karena layanan email belum diatur (bagian dari `gagal`). */
  tidakDikirim: number;
  /** Entri yang sudah diambil tetapi dikembalikan ke antrean karena batas waktu putaran habis. */
  ditunda: number;
}

/**
 * Masa "pinjam" entri yang sedang diproses. Selama masa ini pemanggilan `prosesOutbox` lain (cron
 * yang tumpang tindih, mis. Vercel Cron + GitHub Actions) tidak mengambil entri yang sama, sehingga
 * email dan pengingat tidak terkirim dua kali. Bila proses mati di tengah jalan, entri diambil lagi
 * setelah masa ini lewat.
 */
export const MASA_PINJAM_OUTBOX_MS = 5 * 60_000;

export interface OpsiProsesOutbox {
  now?: Date;
  sender?: EmailSender;
  batas?: number;
  /** Batas waktu nyata satu putaran (ms). Sisa entri dikembalikan ke antrean. Bawaan: tanpa batas. */
  anggaranMs?: number;
  /** Hanya proses entri dengan ID ini (kirim ulang dari halaman Status Sistem). */
  ids?: readonly string[];
}

/**
 * Proses outbox yang jatuh tempo: pengingat in-app diterbitkan; email dikirim dengan retry
 * maksimal 3 kali (jeda 1, 5, 15 menit). Kegagalan akhir dicatat ke log server (Req 25.4).
 * Aman dipanggil berulang dan bersamaan: entri diklaim lebih dulu (lihat `MASA_PINJAM_OUTBOX_MS`).
 */
export async function prosesOutbox(opts: OpsiProsesOutbox = {}): Promise<RingkasanOutbox> {
  const now = opts.now ?? new Date();
  const sender = opts.sender ?? pengirimEmail;
  const batas = opts.batas ?? 100;
  const mulai = Date.now();
  const hasil: RingkasanOutbox = { diproses: 0, terkirim: 0, dijadwalkanUlang: 0, gagal: 0, tidakDikirim: 0, ditunda: 0 };
  if (opts.ids && opts.ids.length === 0) return hasil;

  const diklaim = await klaimJatuhTempo(now, batas, opts.ids);
  for (let i = 0; i < diklaim.length; i++) {
    if (opts.anggaranMs !== undefined && Date.now() - mulai > opts.anggaranMs) {
      const sisa = diklaim.slice(i).map((e) => e.id);
      await kembalikanKeAntrean(sisa, now);
      hasil.ditunda = sisa.length;
      break;
    }
    const entry = diklaim[i]!;
    hasil.diproses++;
    let kirim: HasilKirim;
    if (entry.kanal === "in_app") {
      const { syarat, ...isi } = entry.payload;
      // Pengingat yang syaratnya gugur (rapat batal/dijadwal ulang/sudah Izin) ditandai selesai tanpa dikirim.
      const berlaku = !syarat || !entry.userId || (await syaratPengingatTerpenuhi(syarat, entry.userId));
      if (entry.userId && berlaku) await kirimNotifikasi({ userIds: [entry.userId], kategori: entry.kategori, ...isi }, { now });
      kirim = { ok: true };
    } else {
      const email = entry.userId ? await emailAkun(entry.userId) : null;
      kirim = email ? await sender(susunEmail(email, entry.payload)) : { ok: false, error: "Alamat email penerima tidak ditemukan" };
    }
    const next = langkahOutbox(entry, kirim, now);
    if (next.status === "terkirim") hasil.terkirim++;
    else if (next.status === "gagal") hasil.gagal++;
    else hasil.dijadwalkanUlang++;
    if (next.gagalAkhir) {
      if (emailBelumDiatur(next.errorTerakhir)) {
        hasil.tidakDikirim++;
      } else {
        console.error("[notif] email gagal terkirim setelah 3 kali percobaan ulang", JSON.stringify({ outboxId: entry.id, userId: entry.userId, kategori: entry.kategori, error: next.errorTerakhir }));
      }
    }
    await simpanLangkah(entry.id, next);
  }
  return hasil;
}

/**
 * Ambil entri jatuh tempo sekaligus menggeser `next_attempt` ke masa pinjam, dalam satu langkah
 * atomik (`FOR UPDATE SKIP LOCKED` pada mode db; tanpa jeda `await` pada mode demo).
 */
async function klaimJatuhTempo(now: Date, batas: number, ids?: readonly string[]): Promise<OutboxRecord[]> {
  const pinjam = new Date(now.getTime() + MASA_PINJAM_OUTBOX_MS);
  if (!usesDatabase()) {
    const filterId = ids ? new Set(ids) : null;
    const dipilih = demoNotifikasi()
      .outbox.filter((o) => o.status === "menunggu" && o.nextAttempt.getTime() <= now.getTime() && (!filterId || filterId.has(o.id)))
      .sort((a, b) => a.nextAttempt.getTime() - b.nextAttempt.getTime())
      .slice(0, batas);
    const salinan = dipilih.map((o) => ({ ...o }));
    for (const o of dipilih) o.nextAttempt = pinjam;
    return salinan;
  }
  const db = getDb();
  const kandidat = db
    .select({ id: notificationOutbox.id })
    .from(notificationOutbox)
    .where(
      and(
        eq(notificationOutbox.status, "menunggu"),
        lte(notificationOutbox.nextAttempt, now),
        ids ? inArray(notificationOutbox.id, [...ids]) : undefined,
      ),
    )
    .orderBy(asc(notificationOutbox.nextAttempt))
    .limit(batas)
    .for("update", { skipLocked: true });
  const rows = await db.update(notificationOutbox).set({ nextAttempt: pinjam }).where(inArray(notificationOutbox.id, kandidat)).returning();
  return rows.map((r) => ({ ...r, payload: r.payload as OutboxPayload })).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

async function kembalikanKeAntrean(ids: readonly string[], now: Date): Promise<void> {
  if (ids.length === 0) return;
  if (!usesDatabase()) {
    const set = new Set(ids);
    for (const o of demoNotifikasi().outbox) if (set.has(o.id) && o.status === "menunggu") o.nextAttempt = now;
    return;
  }
  await getDb()
    .update(notificationOutbox)
    .set({ nextAttempt: now })
    .where(and(inArray(notificationOutbox.id, [...ids]), eq(notificationOutbox.status, "menunggu")));
}

/* ---------- Pemantauan antrean email (halaman Status Sistem) ---------- */

export interface StatistikOutboxEmail {
  menunggu: number;
  /** Gagal setelah percobaan ulang (bukan karena email belum diatur). */
  gagal: number;
  /** Tidak dikirim karena layanan email belum diatur. */
  tidakDikirim: number;
  terkirim: number;
  /** Waktu antre email tertua yang masih menunggu (menandakan pemicu cron tidak berjalan). */
  menungguTertua: Date | null;
}

export async function statistikOutboxEmail(): Promise<StatistikOutboxEmail> {
  const out: StatistikOutboxEmail = { menunggu: 0, gagal: 0, tidakDikirim: 0, terkirim: 0, menungguTertua: null };
  if (!usesDatabase()) {
    for (const o of demoNotifikasi().outbox) {
      if (o.kanal !== "email") continue;
      if (o.status === "menunggu") {
        out.menunggu++;
        if (!out.menungguTertua || o.createdAt < out.menungguTertua) out.menungguTertua = o.createdAt;
      } else if (o.status === "terkirim") out.terkirim++;
      else if (emailBelumDiatur(o.errorTerakhir)) out.tidakDikirim++;
      else out.gagal++;
    }
    return out;
  }
  const belum = sql<boolean>`coalesce(${notificationOutbox.errorTerakhir} like ${`${PESAN_EMAIL_BELUM_DIATUR}%`}, false)`;
  const rows = await getDb()
    .select({ status: notificationOutbox.status, belum, n: count(), tertua: min(notificationOutbox.createdAt) })
    .from(notificationOutbox)
    .where(eq(notificationOutbox.kanal, "email"))
    .groupBy(notificationOutbox.status, belum);
  for (const r of rows) {
    const n = Number(r.n);
    if (r.status === "menunggu") {
      out.menunggu += n;
      const t = r.tertua ? new Date(r.tertua) : null;
      if (t && (!out.menungguTertua || t < out.menungguTertua)) out.menungguTertua = t;
    } else if (r.status === "terkirim") out.terkirim += n;
    else if (r.belum) out.tidakDikirim += n;
    else out.gagal += n;
  }
  return out;
}

export interface EmailBermasalah {
  id: string;
  penerima: string | null;
  kategori: KategoriNotifikasi;
  judul: string;
  errorTerakhir: string | null;
  belumDiatur: boolean;
  percobaan: number;
  dibuatPada: Date;
}

/** Email berstatus gagal (termasuk "tidak dikirim"), terbaru lebih dulu. */
export async function daftarEmailBermasalah(limit = 20): Promise<EmailBermasalah[]> {
  if (!usesDatabase()) {
    const akun = demoOrganisasi().akun;
    return demoNotifikasi()
      .outbox.filter((o) => o.kanal === "email" && o.status === "gagal")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit)
      .map((o) => ({
        id: o.id,
        penerima: akun.find((a) => a.id === o.userId)?.email ?? null,
        kategori: o.kategori,
        judul: o.payload.judul,
        errorTerakhir: o.errorTerakhir,
        belumDiatur: emailBelumDiatur(o.errorTerakhir),
        percobaan: o.retryCount + 1,
        dibuatPada: o.createdAt,
      }));
  }
  const rows = await getDb()
    .select({
      id: notificationOutbox.id,
      penerima: appUser.email,
      kategori: notificationOutbox.kategori,
      payload: notificationOutbox.payload,
      errorTerakhir: notificationOutbox.errorTerakhir,
      retryCount: notificationOutbox.retryCount,
      dibuatPada: notificationOutbox.createdAt,
    })
    .from(notificationOutbox)
    .leftJoin(appUser, eq(appUser.id, notificationOutbox.userId))
    .where(and(eq(notificationOutbox.kanal, "email"), eq(notificationOutbox.status, "gagal")))
    .orderBy(desc(notificationOutbox.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    penerima: r.penerima ?? null,
    kategori: r.kategori,
    judul: (r.payload as OutboxPayload).judul,
    errorTerakhir: r.errorTerakhir,
    belumDiatur: emailBelumDiatur(r.errorTerakhir),
    percobaan: r.retryCount + 1,
    dibuatPada: r.dibuatPada,
  }));
}

/**
 * Kembalikan email gagal ke antrean (percobaan diulang dari nol) lalu langsung proses.
 * Hanya entri email berstatus `gagal` yang disentuh. Dipanggil service setelah otorisasi.
 */
export async function kirimUlangEmail(ids: readonly string[], opts: { now?: Date; sender?: EmailSender } = {}): Promise<RingkasanOutbox & { diantrekan: number }> {
  const now = opts.now ?? new Date();
  const unikIds = unik(ids);
  let diantrekan = 0;
  if (!usesDatabase()) {
    const set = new Set(unikIds);
    for (const o of demoNotifikasi().outbox) {
      if (set.has(o.id) && o.kanal === "email" && o.status === "gagal") {
        Object.assign(o, { status: "menunggu", retryCount: 0, nextAttempt: now, errorTerakhir: null });
        diantrekan++;
      }
    }
  } else if (unikIds.length > 0) {
    const rows = await getDb()
      .update(notificationOutbox)
      .set({ status: "menunggu", retryCount: 0, nextAttempt: now, errorTerakhir: null })
      .where(and(inArray(notificationOutbox.id, unikIds), eq(notificationOutbox.kanal, "email"), eq(notificationOutbox.status, "gagal")))
      .returning({ id: notificationOutbox.id });
    diantrekan = rows.length;
  }
  const hasil = await prosesOutbox({ now, sender: opts.sender, ids: unikIds, batas: Math.max(unikIds.length, 1), anggaranMs: 20_000 });
  return { ...hasil, diantrekan };
}

async function simpanLangkah(id: string, next: Pick<OutboxRecord, "status" | "retryCount" | "nextAttempt" | "errorTerakhir">): Promise<void> {
  const patch = { status: next.status, retryCount: next.retryCount, nextAttempt: next.nextAttempt, errorTerakhir: next.errorTerakhir };
  if (!usesDatabase()) {
    const entry = demoNotifikasi().outbox.find((o) => o.id === id);
    if (entry) Object.assign(entry, patch);
    return;
  }
  await getDb().update(notificationOutbox).set(patch).where(eq(notificationOutbox.id, id));
}

async function emailAkun(userId: string): Promise<string | null> {
  if (!usesDatabase()) return demoOrganisasi().akun.find((a) => a.id === userId)?.email ?? null;
  const [row] = await getDb().select({ email: appUser.email }).from(appUser).where(eq(appUser.id, userId)).limit(1);
  return row?.email ?? null;
}

/* ---------- Pembacaan & pembaruan milik pengguna sendiri ---------- */

export async function daftarNotifikasi(userId: string, limit = 20): Promise<{ items: NotifikasiRecord[]; belumDibaca: number }> {
  if (!usesDatabase()) {
    const milik = demoNotifikasi().notifikasi.filter((n) => n.userId === userId);
    const items = [...milik].sort((a, b) => b.dibuatPada.getTime() - a.dibuatPada.getTime()).slice(0, limit);
    return { items, belumDibaca: milik.filter((n) => !n.dibaca).length };
  }
  const db = getDb();
  const [items, [total]] = await Promise.all([
    db.select().from(notifikasi).where(eq(notifikasi.userId, userId)).orderBy(desc(notifikasi.dibuatPada)).limit(limit),
    db.select({ n: count() }).from(notifikasi).where(and(eq(notifikasi.userId, userId), eq(notifikasi.dibaca, false))),
  ]);
  return { items, belumDibaca: total?.n ?? 0 };
}

/** Tandai satu notifikasi milik `userId` sudah dibaca. Mengembalikan rekaman sebelum diubah, atau null. */
export async function tandaiDibaca(userId: string, id: string, db?: DbExecutor | null): Promise<NotifikasiRecord | null> {
  if (!usesDatabase()) {
    const n = demoNotifikasi().notifikasi.find((x) => x.id === id && x.userId === userId);
    if (!n) return null;
    const sebelum = { ...n };
    n.dibaca = true;
    return sebelum;
  }
  const exec = db ?? getDb();
  const [sebelum] = await exec.select().from(notifikasi).where(and(eq(notifikasi.id, id), eq(notifikasi.userId, userId))).limit(1);
  if (!sebelum) return null;
  await exec.update(notifikasi).set({ dibaca: true }).where(eq(notifikasi.id, id));
  return sebelum;
}

export async function tandaiSemuaDibaca(userId: string, db?: DbExecutor | null): Promise<number> {
  if (!usesDatabase()) {
    let n = 0;
    for (const x of demoNotifikasi().notifikasi) {
      if (x.userId === userId && !x.dibaca) {
        x.dibaca = true;
        n++;
      }
    }
    return n;
  }
  const rows = await (db ?? getDb())
    .update(notifikasi)
    .set({ dibaca: true })
    .where(and(eq(notifikasi.userId, userId), eq(notifikasi.dibaca, false)))
    .returning({ id: notifikasi.id });
  return rows.length;
}

export type PreferensiEmail = Record<KategoriNotifikasi, boolean>;

/** Preferensi email per kategori; tanpa baris = nonaktif. */
export async function ambilPreferensi(userId: string): Promise<PreferensiEmail> {
  const out = Object.fromEntries(KATEGORI_NOTIFIKASI.map((k) => [k, false])) as PreferensiEmail;
  const rows = usesDatabase()
    ? await getDb().select().from(preferensiNotifikasi).where(eq(preferensiNotifikasi.userId, userId))
    : demoNotifikasi().preferensi.filter((p) => p.userId === userId);
  for (const r of rows) out[r.kategori] = r.email;
  return out;
}

export async function simpanPreferensi(userId: string, pref: PreferensiEmail, db?: DbExecutor | null): Promise<void> {
  if (!usesDatabase()) {
    const store = demoNotifikasi();
    store.preferensi = store.preferensi.filter((p) => p.userId !== userId);
    for (const k of KATEGORI_NOTIFIKASI) store.preferensi.push({ userId, kategori: k, email: pref[k] });
    return;
  }
  const exec = db ?? getDb();
  await exec.delete(preferensiNotifikasi).where(eq(preferensiNotifikasi.userId, userId));
  await exec.insert(preferensiNotifikasi).values(KATEGORI_NOTIFIKASI.map((k) => ({ userId, kategori: k, email: pref[k] })));
}
