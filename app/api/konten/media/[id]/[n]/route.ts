import { NextResponse } from "next/server";
import { can } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { bukaMediaKontenIndeks } from "@/lib/services/konten";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Rute lama (foto ke-`n`), dipertahankan untuk tautan yang sudah terlanjur dibagikan. Halaman situs kini memakai
 * `/api/konten/gambar/<id>/<idFoto>` yang alamatnya tetap meski urutan foto berubah.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  const indeks = Number(n);
  const tidakAda = () => NextResponse.json({ error: "Gambar tidak ditemukan." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(indeks) || indeks < 0) return tidakAda();
  try {
    const staf = async () => can(await getSessionUser(), "konten.kelola");
    const hasil = await bukaMediaKontenIndeks(id, indeks, staf);
    if (!hasil) return tidakAda();
    const cache = hasil.publik ? "public, max-age=300, s-maxage=3600" : "private, no-store";
    if (hasil.isi.jenis === "alihkan") return NextResponse.redirect(hasil.isi.url, { status: 302, headers: { "Cache-Control": cache } });
    return new NextResponse(hasil.isi.bytes as BodyInit, { headers: { "Content-Type": hasil.isi.mime, "Cache-Control": cache, "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    console.error("[konten] media gagal", error);
    return NextResponse.json({ error: "Gambar gagal dibuka." }, { status: 500 });
  }
}
