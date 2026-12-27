import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { tokenHex } from "@/lib/design/tokens";
import { bukaBerkasDesain } from "@/lib/services/desain";
import { TidakDitemukanError } from "@/lib/services/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

/** Gambar contoh untuk data awal demo yang tidak punya berkas sungguhan. */
function placeholderSvg(judul: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="${esc(judul)}"><rect width="800" height="600" fill="${tokenHex("anggrek-50")}"/><rect x="40" y="40" width="720" height="520" rx="24" fill="${tokenHex("putih")}" stroke="${tokenHex("anggrek-300")}" stroke-width="3"/><text x="400" y="290" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="700" fill="${tokenHex("anggrek-800")}">${esc(judul)}</text><text x="400" y="340" text-anchor="middle" font-family="sans-serif" font-size="20" fill="${tokenHex("abu-600")}">Contoh berkas desain (data demo)</text></svg>`;
}

/**
 * `GET /api/desain/berkas?versi=<id>` atau `?request=<id>&n=<indeks lampiran>`.
 * Otorisasi ditegakkan di service (pemohon pemilik atau pengurus Huminfo).
 */
export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const q = new URL(request.url).searchParams;
  const versi = q.get("versi");
  const req = q.get("request");
  const n = Number(q.get("n") ?? "0");
  try {
    const rujukan = versi && UUID.test(versi) ? ({ jenis: "versi", id: versi } as const) : req && UUID.test(req) && Number.isInteger(n) && n >= 0 ? ({ jenis: "lampiran", id: req, n } as const) : null;
    if (!rujukan) return NextResponse.json({ error: "Berkas tidak ditemukan." }, { status: 404 });
    const hasil = await bukaBerkasDesain(user, rujukan);
    if (hasil.jenis === "alihkan") return NextResponse.redirect(hasil.url, 302);
    const aman = hasil.judul.replace(/["\r\n\\]/g, "_");
    if (hasil.jenis === "contoh") {
      return new NextResponse(placeholderSvg(hasil.judul), { headers: { "Content-Type": "image/svg+xml", "Content-Disposition": `inline; filename="${aman}.svg"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" } });
    }
    return new NextResponse(hasil.bytes as BodyInit, { headers: { "Content-Type": hasil.mime, "Content-Disposition": `inline; filename="${aman}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin untuk berkas ini." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    console.error("[desain] berkas gagal", error);
    return NextResponse.json({ error: "Berkas gagal dibuka." }, { status: 500 });
  }
}
