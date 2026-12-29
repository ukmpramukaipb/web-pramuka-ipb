/**
 * Layanan Status Sistem untuk Admin_Sistem (Portal Pengurus > Admin Sistem > Status Sistem).
 * Mengumpulkan kesehatan layanan, menilai setiap bagian dalam bahasa awam (aturan di `./types`),
 * mengirim email uji, dan mengirim ulang email gagal. Pencatatan job cron juga di sini.
 */
import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { getDb } from "@/lib/db/client";
import { authMode } from "@/lib/env";
import { daftarEmailBermasalah, type EmailBermasalah, kirimUlangEmail, statistikOutboxEmail } from "@/lib/notif";
import { kirimEmailLangsung, konfigurasiEmail } from "@/lib/notif/email";
import { emailBelumDiatur } from "@/lib/notif/outbox";
import { NAMA_PENYEDIA_EMAIL, type PenyediaEmail } from "@/lib/notif/types";
import { batasiLaju } from "@/lib/rate-limit";
import { AksiDitolakError, parseInput } from "@/lib/services/errors";
import { dataMode } from "@/lib/services/mode";
import { withTransaction } from "@/lib/services/tx";
import pkg from "../../../package.json";
import { modeDemoPublik } from "./demo-publik";
import { bacaStatusSistem, gabungStatusSistem } from "./repo";
import {
  type CatatanCadangan,
  type CatatanEmailUji,
  type CatatanJob,
  type HasilJob,
  type HasilPing,
  type HasilStorage,
  KUNCI_JOB,
  type NamaJob,
  nilaiCadangan,
  nilaiDatabase,
  nilaiEmail,
  nilaiJeda,
  nilaiJobHarian,
  nilaiJobTick,
  nilaiMode,
  nilaiOutbox,
  nilaiStorage,
  type PemakaianBucket,
  type Penilaian,
  ringkasTingkat,
  type Tingkat,
} from "./types";

export * from "./types";

/* ---------------- Pencatatan job terjadwal (tanpa sesi) ---------------- */

export interface LangkahJob {
  langkah: string;
  status: "selesai" | "dilewati" | "gagal";
  detail?: unknown;
}

const potong = (s: string, n = 300) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Ringkas hasil langkah job menjadi kalimat pendek untuk Admin. */
export function ringkasLangkah(hasil: readonly LangkahJob[]): { hasil: HasilJob; ringkasan: string; galat: string | null } {
  const gagal = hasil.filter((l) => l.status === "gagal");
  const outbox = hasil.find((l) => l.langkah === "proses_outbox")?.detail as { diproses?: number; terkirim?: number; gagal?: number; tidakDikirim?: number; dijadwalkanUlang?: number } | undefined;
  const bagian: string[] = [];
  if (outbox) {
    const n = outbox.diproses ?? 0;
    bagian.push(n === 0 ? "antrean kosong" : `${n} antrean diproses (${outbox.terkirim ?? 0} selesai, ${outbox.dijadwalkanUlang ?? 0} dicoba lagi nanti, ${outbox.gagal ?? 0} gagal)`);
  }
  const selesai = hasil.filter((l) => l.status === "selesai" && l.langkah !== "proses_outbox").length;
  if (selesai > 0) bagian.unshift(`${selesai} langkah selesai`);
  const ringkasan = bagian.length ? bagian.join(", ").replace(/^./, (c) => c.toUpperCase()) : "Tidak ada langkah";
  const galat = gagal.length ? potong(gagal.map((l) => `${l.langkah}: ${typeof l.detail === "string" ? l.detail : "gagal"}`).join("; ")) : null;
  return { hasil: gagal.length === 0 ? "berhasil" : gagal.length === hasil.length ? "gagal" : "sebagian_gagal", ringkasan, galat };
}

/**
 * Simpan catatan jalannya job (dipanggil route cron). Tidak pernah melempar: kegagalan pencatatan
 * hanya dilaporkan ke log server agar respons cron tetap terkirim.
 */
export async function catatJalanJob(
  job: NamaJob,
  v: { mulai: Date; selesai: Date; hasil: HasilJob; ringkasan: string; galat: string | null; sumber: string | null },
): Promise<void> {
  try {
    const kunci = KUNCI_JOB[job];
    const lama = (await bacaStatusSistem())[kunci];
    const catatan: CatatanJob = {
      mulai: v.mulai.toISOString(),
      selesai: v.selesai.toISOString(),
      durasiMs: v.selesai.getTime() - v.mulai.getTime(),
      hasil: v.hasil,
      ringkasan: potong(v.ringkasan, 200),
      galat: v.galat ? potong(v.galat) : null,
      sumber: v.sumber,
      terakhirBerhasil: v.hasil === "berhasil" ? v.selesai.toISOString() : (lama?.terakhirBerhasil ?? null),
    };
    await gabungStatusSistem({ [kunci]: catatan });
  } catch (error) {
    console.error(`[cron] gagal mencatat status job ${job}`, error);
  }
}

/* ---------------- Pengumpulan status ---------------- */

async function denganBatasWaktu<T>(p: Promise<T>, ms: number, pesan: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, tolak) => (t = setTimeout(() => tolak(new Error(pesan)), ms)))]);
  } finally {
    if (t) clearTimeout(t);
  }
}

const pesanGalat = (e: unknown) => potong(e instanceof Error ? e.message : String(e), 160);

async function pingDatabase(): Promise<HasilPing> {
  if (dataMode() !== "db") return null;
  const mulai = Date.now();
  try {
    await denganBatasWaktu(getDb().execute(sql`select 1`), 5_000, "tidak menjawab dalam 5 detik");
    return { ok: true, ms: Date.now() - mulai };
  } catch (error) {
    return { ok: false, galat: pesanGalat(error) };
  }
}

/** Pemakaian Storage per bucket dari `storage.objects` (mode db). */
async function pemakaianStorage(): Promise<HasilStorage> {
  if (dataMode() !== "db") return null;
  try {
    const rows = await denganBatasWaktu(
      getDb().execute<{ bucket_id: string; jumlah: string | number; byte: string | number | null }>(
        sql`select bucket_id, count(*) as jumlah, coalesce(sum((metadata->>'size')::bigint), 0) as byte from storage.objects group by bucket_id order by bucket_id`,
      ),
      8_000,
      "tidak menjawab dalam 8 detik",
    );
    const bucket: PemakaianBucket[] = [...rows].map((r) => ({ bucket: r.bucket_id, jumlah: Number(r.jumlah), byte: Number(r.byte ?? 0) }));
    return { ok: true, bucket };
  } catch (error) {
    return { ok: false, galat: pesanGalat(error) };
  }
}

export interface InfoVersi {
  aplikasi: string;
  commit: string | null;
  cabang: string | null;
  pesanCommit: string | null;
  lingkungan: string;
  urlCommit: string | null;
}

function infoVersi(): InfoVersi {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || null;
  const owner = process.env.VERCEL_GIT_REPO_OWNER;
  const slug = process.env.VERCEL_GIT_REPO_SLUG;
  const github = process.env.VERCEL_GIT_PROVIDER === "github" && owner && slug && sha;
  return {
    aplikasi: pkg.version,
    commit: sha ? sha.slice(0, 7) : null,
    cabang: process.env.VERCEL_GIT_COMMIT_REF || null,
    pesanCommit: process.env.VERCEL_GIT_COMMIT_MESSAGE ? potong(process.env.VERCEL_GIT_COMMIT_MESSAGE.split("\n")[0]!, 120) : null,
    lingkungan: process.env.VERCEL_ENV || (process.env.NODE_ENV === "production" ? "production" : "lokal"),
    urlCommit: github ? `https://github.com/${owner}/${slug}/commit/${sha}` : null,
  };
}

export interface EmailBermasalahView {
  id: string;
  penerima: string | null;
  judul: string;
  kategori: string;
  galat: string | null;
  belumDiatur: boolean;
  percobaan: number;
  dibuatPada: string;
}

const keView = (e: EmailBermasalah): EmailBermasalahView => ({
  id: e.id,
  penerima: e.penerima,
  judul: e.judul,
  kategori: e.kategori,
  galat: e.errorTerakhir,
  belumDiatur: e.belumDiatur,
  percobaan: e.percobaan,
  dibuatPada: e.dibuatPada.toISOString(),
});

export interface LaporanStatus {
  diperiksaPada: string;
  ringkasan: { tingkat: Tingkat; masalah: number; perhatian: number };
  mode: Penilaian & { label: string };
  database: Penilaian;
  storage: Penilaian & { bucket: PemakaianBucket[] };
  jeda: Penilaian;
  email: Penilaian & { pengirim: string; kunciTerisi: boolean; penyedia: PenyediaEmail[]; siap: boolean; uji: CatatanEmailUji | null; tujuanUji: string };
  outbox: Penilaian & { daftar: EmailBermasalahView[]; menunggu: number; terkirim: number };
  harian: Penilaian & { catatan: CatatanJob | null };
  tick: Penilaian & { catatan: CatatanJob | null };
  cadangan: Penilaian & { catatan: CatatanCadangan | null };
  versi: InfoVersi;
}

/** Kumpulkan seluruh status untuk halaman Status Sistem. */
export async function ambilStatusSistem(user: SessionUser, now = new Date()): Promise<LaporanStatus> {
  await authorize(user, "sistem.status");
  const mode = dataMode();
  const [tersimpan, ping, storage, statistik, daftar] = await Promise.all([
    bacaStatusSistem(),
    pingDatabase(),
    pemakaianStorage(),
    statistikOutboxEmail(),
    daftarEmailBermasalah(20),
  ]);
  const email = konfigurasiEmail();
  const konteksJob = { dataMode: mode, rahasiaTerisi: Boolean(process.env.CRON_SECRET) };

  const laporan: Omit<LaporanStatus, "ringkasan"> = {
    diperiksaPada: now.toISOString(),
    mode: nilaiMode({ dataMode: mode, authMode: authMode(), demoPublik: modeDemoPublik() }),
    database: nilaiDatabase(mode, ping),
    storage: { ...nilaiStorage(mode, storage), bucket: storage?.ok ? storage.bucket : [] },
    jeda: nilaiJeda(mode, tersimpan.job_tick, tersimpan.job_harian, now),
    email: {
      ...nilaiEmail({ ...email, dataMode: mode }, tersimpan.email_uji),
      pengirim: email.pengirim,
      kunciTerisi: email.kunciTerisi,
      penyedia: email.penyedia,
      siap: email.siap,
      uji: tersimpan.email_uji ?? null,
      tujuanUji: user.email,
    },
    outbox: {
      ...nilaiOutbox({ ...statistik, emailSiap: email.siap }, now),
      daftar: daftar.map(keView),
      menunggu: statistik.menunggu,
      terkirim: statistik.terkirim,
    },
    harian: { ...nilaiJobHarian(konteksJob, tersimpan.job_harian, now), catatan: tersimpan.job_harian ?? null },
    tick: { ...nilaiJobTick(konteksJob, tersimpan.job_tick, now), catatan: tersimpan.job_tick ?? null },
    cadangan: { ...nilaiCadangan(mode, tersimpan.cadangan, now), catatan: tersimpan.cadangan ?? null },
    versi: infoVersi(),
  };
  const semua = [laporan.mode, laporan.database, laporan.storage, laporan.jeda, laporan.email, laporan.outbox, laporan.harian, laporan.tick, laporan.cadangan];
  return { ...laporan, ringkasan: ringkasTingkat(semua) };
}

/** Waktu cadangan terakhir (untuk halaman Cadangan Data). */
export async function infoCadangan(user: SessionUser, now = new Date()): Promise<{ catatan: CatatanCadangan | null; penilaian: Penilaian; mode: "db" | "demo" }> {
  await authorize(user, "sistem.cadangan");
  const mode = dataMode();
  const c = (await bacaStatusSistem()).cadangan;
  return { catatan: c ?? null, penilaian: nilaiCadangan(mode, c, now), mode };
}

/* ---------------- Aksi ---------------- */

export const BATAS_EMAIL_UJI = { maks: 5, jendelaMs: 10 * 60_000 } as const;

/** Kirim email uji ke alamat Admin sendiri; hasilnya dicatat (termasuk bila email belum diatur). */
export async function kirimEmailUji(user: SessionUser, now = new Date()): Promise<CatatanEmailUji> {
  await authorize(user, "sistem.status");
  const laju = batasiLaju(`email-uji:${user.id}`, BATAS_EMAIL_UJI, now.getTime());
  if (!laju.diizinkan) throw new AksiDitolakError(`Terlalu sering. Coba lagi dalam ${Math.ceil(laju.tungguDetik / 60)} menit.`);
  const kirim = await kirimEmailLangsung(user.email, {
    judul: "Email uji dari Status Sistem",
    isi: `Halo ${user.nama},\n\nEmail ini dikirim dari halaman Status Sistem untuk memastikan email Web Pramuka IPB sampai ke kotak masuk. Bila Anda membaca ini, pengiriman email berjalan.\n\nTidak perlu dibalas.`,
    tautan: "/pengurus/admin/status",
  });
  const catatan: CatatanEmailUji = kirim.ok
    ? {
        waktu: now.toISOString(),
        ke: user.email,
        ok: true,
        pesan: `Terkirim${kirim.penyedia ? ` lewat ${NAMA_PENYEDIA_EMAIL[kirim.penyedia]}` : ""}${kirim.galatUtama ? " (cadangan) karena Brevo gagal" : ""}. Periksa kotak masuk dan folder Spam.`,
        ...(kirim.penyedia ? { penyedia: kirim.penyedia } : {}),
        ...(kirim.galatUtama ? { galatUtama: potong(kirim.galatUtama, 220) } : {}),
      }
    : // Galat gabungan Brevo + Resend bisa dua kalimat; beri ruang untuk keduanya.
      { waktu: now.toISOString(), ke: user.email, ok: false, pesan: potong(kirim.error, 420) };
  // Email belum diatur bukan kegagalan pengiriman: jangan menandai email "uji gagal" pada kartu Email.
  const simpan = kirim.ok || !emailBelumDiatur(kirim.error);
  await withTransaction(async (u) => {
    if (simpan) await gabungStatusSistem({ email_uji: catatan }, u.db);
    await u.audit({ pelakuId: user.id, aksi: "email_uji_dikirim", entitas: "sistem", entitasId: "email_uji", sesudah: { ke: catatan.ke, ok: catatan.ok, pesan: catatan.pesan } });
  });
  return catatan;
}

const kirimUlangSchema = z.object({
  ids: z.array(z.string().uuid("ID email tidak valid")).min(1, "Pilih email yang akan dikirim ulang").max(50, "Paling banyak 50 email sekaligus"),
});

/** Kirim ulang email gagal (Admin). */
export async function kirimUlangEmailGagal(user: SessionUser, input: unknown) {
  await authorize(user, "sistem.status");
  const v = parseInput(kirimUlangSchema, input);
  if (!konfigurasiEmail().siap) throw new AksiDitolakError("Email belum diatur, jadi kiriman ulang pasti gagal. Isi BREVO_API_KEY atau RESEND_API_KEY, dan EMAIL_FROM, di Vercel lebih dulu.");
  const hasil = await kirimUlangEmail(v.ids);
  await withTransaction(async (u) => {
    await u.audit({ pelakuId: user.id, aksi: "email_dikirim_ulang", entitas: "notification_outbox", entitasId: v.ids.length === 1 ? v.ids[0]! : null, sesudah: { ids: v.ids, ...hasil } });
  });
  return hasil;
}
