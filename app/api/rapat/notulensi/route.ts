import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { TidakDitemukanError } from "@/lib/services/errors";
import { bukaNotulensi, contentDisposition } from "@/lib/services/rapat/notulensi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `GET /api/rapat/notulensi?rapat=<id>`: lampiran notulensi Risalah_Rapat. Hak akses ditegakkan di service
 * (pengelola rapat kapan pun, Peserta_Wajib hanya setelah risalah terbit); penolakan dijawab 403 dan dicatat di Log Audit.
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("rapat") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
  try {
    const b = await bukaNotulensi(user, id);
    return new NextResponse(b.bytes as BodyInit, {
      headers: { "Content-Type": b.mime, "Content-Disposition": contentDisposition(b.disposisi, b.nama), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin untuk berkas ini." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("[rapat] notulensi gagal dibuka", error);
    return NextResponse.json({ error: "Berkas gagal dibuka." }, { status: 500 });
  }
}
