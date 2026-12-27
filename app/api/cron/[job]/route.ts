import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { type HasilLangkah, isJobName, JOBS } from "@/lib/cron/jobs";
import { authMode } from "@/lib/env";
import { catatJalanJob, ringkasLangkah, sumberPemicu } from "@/lib/services/sistem";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Batas Vercel Hobby. `tick` sendiri berhenti mengambil antrean setelah 20 detik (lihat lib/cron/jobs.ts). */
export const maxDuration = 60;

function samaAman(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Otorisasi cron: header `Authorization: Bearer <CRON_SECRET>` (format Vercel Cron; GitHub Actions
 * dan cron-job.org mengirim header yang sama). Tanpa CRON_SECRET: hanya diizinkan pada mode demo
 * (peninjauan lokal); selain itu 503.
 */
function periksa(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    if (authMode() === "demo") return null;
    return NextResponse.json({ error: "CRON_SECRET belum diatur." }, { status: 503 });
  }
  const header = request.headers.get("authorization") ?? "";
  if (!samaAman(header, `Bearer ${secret}`)) return NextResponse.json({ error: "Tidak berwenang." }, { status: 401 });
  return null;
}

/** true bila putaran ini perlu dicatat di Log_Audit (tick yang kosong setiap 15 menit tidak). */
function perluAudit(job: string, hasil: readonly HasilLangkah[]): boolean {
  if (job !== "tick") return true;
  return hasil.some((l) => l.status === "gagal" || ((l.detail as { diproses?: number } | undefined)?.diproses ?? 0) > 0);
}

async function handle(request: Request, { params }: { params: Promise<{ job: string }> }) {
  const ditolak = periksa(request);
  if (ditolak) return ditolak;
  const { job } = await params;
  if (!isJobName(job)) return NextResponse.json({ error: `Job tidak dikenal: ${job}` }, { status: 404 });
  const mulai = new Date();
  const sumber = sumberPemicu(request.headers.get("user-agent"));
  let hasil: HasilLangkah[];
  try {
    hasil = await JOBS[job](mulai);
  } catch (error) {
    const pesan = error instanceof Error ? error.message : String(error);
    console.error(`[cron] job ${job} gagal`, error);
    await catatJalanJob(job, { mulai, selesai: new Date(), hasil: "gagal", ringkasan: "Job berhenti karena galat", galat: pesan, sumber });
    return NextResponse.json({ job, mulai: mulai.toISOString(), error: "Job gagal. Lihat Status Sistem atau log server." }, { status: 500 });
  }
  const selesai = new Date();
  const durasiMs = selesai.getTime() - mulai.getTime();
  await catatJalanJob(job, { mulai, selesai, ...ringkasLangkah(hasil), sumber });
  if (perluAudit(job, hasil)) {
    await writeAudit({ pelakuId: null, aksi: "cron_dijalankan", entitas: "cron", entitasId: job, sesudah: { durasiMs, hasil, sumber } }).catch((e) =>
      console.error("[cron] gagal mencatat audit", e),
    );
  }
  return NextResponse.json({ job, mulai: mulai.toISOString(), durasiMs, hasil });
}

export const GET = handle;
export const POST = handle;
