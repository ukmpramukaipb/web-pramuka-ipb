import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { TidakDitemukanError } from "@/lib/services/errors";
import { bukaFotoBarang } from "@/lib/services/inventaris";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** `GET /api/inventaris/foto?id=<barang>`: foto barang bagi siapa pun yang boleh melihat katalog. */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
  try {
    const hasil = await bukaFotoBarang(user, id);
    if (hasil.jenis === "alihkan") return NextResponse.redirect(hasil.url, 302);
    if (hasil.jenis === "contoh") return NextResponse.json({ error: "Foto tidak ditemukan." }, { status: 404 });
    return new NextResponse(hasil.bytes as BodyInit, { headers: { "Content-Type": hasil.mime, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("[inventaris] foto gagal", error);
    return NextResponse.json({ error: "Foto gagal dibuka." }, { status: 500 });
  }
}
