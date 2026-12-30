import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/authz/session";
import { terimaUnggahanLokal } from "@/lib/services/unggah";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tolak permintaan dari situs lain (lapisan kedua; tiket juga terikat ke akun yang masuk). */
function asalSah(request: Request): boolean {
  const asal = request.headers.get("origin");
  if (!asal) return true;
  try {
    return new URL(asal).host === new URL(request.url).host || new URL(asal).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/**
 * `PUT /api/unggah/lokal?tiket=…` (mode demo saja): badan = isi berkas mentah. Pengganti URL unggah bertanda tangan
 * Supabase agar alur unggah langsung bisa dicoba tanpa Storage. Mode db menjawab 404.
 */
export async function PUT(request: Request) {
  if (!asalSah(request)) return NextResponse.json({ pesan: "Permintaan ditolak." }, { status: 403 });
  const user = await getSessionUser();
  const tiket = new URL(request.url).searchParams.get("tiket");
  try {
    const r = await terimaUnggahanLokal(user, tiket, request);
    return NextResponse.json({ ok: r.status === 200, pesan: r.pesan }, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[unggah] unggah lokal gagal", error);
    return NextResponse.json({ ok: false, pesan: "Unggahan gagal di server. Coba lagi beberapa saat lagi." }, { status: 500 });
  }
}
