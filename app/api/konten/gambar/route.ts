import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "@/lib/services/errors";
import { buangGambarKonten, unggahGambarKonten } from "@/lib/services/konten";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tolak permintaan dari situs lain (cookie sesi SameSite=Lax sudah menahan sebagian besar, ini lapisan kedua). */
function asalSah(request: Request): boolean {
  const asal = request.headers.get("origin");
  if (!asal) return true;
  try {
    return new URL(asal).host === new URL(request.url).host || new URL(asal).host === request.headers.get("host");
  } catch {
    return false;
  }
}

function galat(error: unknown) {
  if (error instanceof ForbiddenError) return NextResponse.json({ pesan: "Akun Anda tidak berhak mengunggah foto konten." }, { status: 403 });
  if (error instanceof AksiDitolakError || error instanceof TidakDitemukanError) return NextResponse.json({ pesan: error.message }, { status: 422 });
  if (error instanceof InputTidakValidError) return NextResponse.json({ pesan: Object.values(error.fieldErrors)[0] ?? error.message }, { status: 422 });
  console.error("[konten] unggah foto gagal", error);
  return NextResponse.json({ pesan: "Server sedang bermasalah. Tunggu sebentar lalu tekan Coba lagi." }, { status: 500 });
}

/**
 * `POST /api/konten/gambar` (multipart): satu foto per permintaan, sudah dikecilkan di peramban.
 * Field: `kontenId`, `nama`, `lebar`, `tinggi`, berkas `besar` (≤ 3 MB) dan `kecil` (≤ 600 KB).
 */
export async function POST(request: Request) {
  if (!asalSah(request)) return NextResponse.json({ pesan: "Permintaan ditolak." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ pesan: "Sesi Anda berakhir. Masuk kembali, tulisan Anda tetap tersimpan di perangkat ini." }, { status: 401 });
  let fd: FormData;
  try {
    fd = await request.formData();
  } catch {
    return NextResponse.json({ pesan: "Foto tidak terkirim utuh. Periksa sinyal lalu tekan Coba lagi." }, { status: 400 });
  }
  const teks = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  const berkas = (k: string) => {
    const v = fd.get(k);
    return v instanceof File ? v : null;
  };
  try {
    const foto = await unggahGambarKonten(user, { kontenId: teks("kontenId"), nama: teks("nama"), lebar: teks("lebar"), tinggi: teks("tinggi") }, berkas("besar"), berkas("kecil"));
    return NextResponse.json({ foto }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return galat(error);
  }
}

/** `DELETE /api/konten/gambar` (JSON `{ kontenId, id }`): buang foto yang belum tersimpan di konten. */
export async function DELETE(request: Request) {
  if (!asalSah(request)) return NextResponse.json({ pesan: "Permintaan ditolak." }, { status: 403 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ pesan: "Sesi Anda berakhir. Masuk kembali." }, { status: 401 });
  try {
    const body: unknown = await request.json().catch(() => ({}));
    const r = await buangGambarKonten(user, body);
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return galat(error);
  }
}
