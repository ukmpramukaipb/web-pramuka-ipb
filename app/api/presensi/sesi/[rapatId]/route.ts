import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { TidakDitemukanError } from "@/lib/services/errors";
import { statusSesi } from "@/lib/services/rapat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" } as const;

/**
 * Status sesi presensi untuk layar penyelenggara: Kode_Presensi yang berlaku, hitungan Hadir/Terlambat/Izin/
 * Sakit/belum presensi, dan status kuorum. Dipoll klien tiap 3–5 detik (Req 8.1). Hanya penyelenggara berwenang.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ rapatId: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401, headers });
  const { rapatId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(rapatId)) return NextResponse.json({ error: "Rapat tidak ditemukan." }, { status: 404, headers });
  try {
    return NextResponse.json(await statusSesi(user, rapatId), { headers });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak berwenang atas sesi presensi ini." }, { status: 403, headers });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404, headers });
    console.error("[presensi] status sesi gagal", error);
    return NextResponse.json({ error: "Status sesi gagal dimuat." }, { status: 500, headers });
  }
}
