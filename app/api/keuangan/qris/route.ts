import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { TidakDitemukanError } from "@/lib/services/errors";
import { bukaGambarQris } from "@/lib/services/keuangan/tagihan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `GET /api/keuangan/qris[?unduh=1]`: gambar QRIS pembayaran bagi setiap Anggota yang masuk (bucket privat `bukti`).
 * Disajikan dari server (bukan alihan ke URL bertanda tangan) agar bisa di-cache peramban 5 menit; alamatnya memuat
 * `?v=<waktu ubah>` sehingga QRIS yang diganti langsung terlihat. `unduh=1` = simpan sebagai berkas.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const unduh = new URL(request.url).searchParams.get("unduh") === "1";
  try {
    const g = await bukaGambarQris(user);
    return new NextResponse(g.bytes as BodyInit, {
      headers: {
        "Content-Type": g.mime,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        ...(unduh ? { "Content-Disposition": `attachment; filename="${g.nama}"` } : {}),
      },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("[keuangan] gambar QRIS gagal dibuka", error);
    return NextResponse.json({ error: "Gambar QRIS gagal dibuka." }, { status: 500 });
  }
}
