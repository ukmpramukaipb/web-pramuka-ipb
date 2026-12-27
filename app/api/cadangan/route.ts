import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { buatCadangan } from "@/lib/services/sistem/cadangan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tolak kiriman lintas situs (lapisan tambahan di atas cookie SameSite). Tanpa header Origin = diizinkan. */
function asalSama(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Unduh cadangan lengkap (ZIP) untuk Admin_Sistem. Otorisasi `sistem.cadangan`, pencatatan waktu
 * unduh, dan Log_Audit ada di service. POST agar tidak terpicu oleh prefetch atau pratinjau tautan.
 */
async function handle(request: Request) {
  if (!asalSama(request)) return NextResponse.json({ error: "Permintaan ditolak." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  try {
    const hasil = await buatCadangan(user);
    return new NextResponse(hasil.zip as BodyInit, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${hasil.nama}"`,
        "Content-Length": String(hasil.zip.byteLength),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Cadangan-Tabel": String(hasil.jumlahTabel),
        "X-Cadangan-Baris": String(hasil.jumlahBaris),
      },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Hanya Admin Sistem yang boleh mengunduh cadangan." }, { status: 403 });
    console.error("[cadangan] gagal", error);
    return NextResponse.json({ error: "Cadangan gagal dibuat. Coba lagi beberapa saat lagi." }, { status: 500 });
  }
}

export const POST = handle;
