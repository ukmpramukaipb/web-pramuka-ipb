import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { InputTidakValidError } from "@/lib/services/errors";
import { catatPresensiKode } from "@/lib/services/rapat/presensi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" } as const;

/**
 * Validasi Kode_Presensi dari Anggota yang login (Req 6.2–6.5).
 * Body JSON: `{ kode: string, rapatId?: string }` — `kode` = isi QR (token) atau 6 karakter.
 * 200 sukses (`hasil`: dicatat | sudah_tercatat | diperbarui); 400 "Kode presensi tidak berlaku";
 * 401 tanpa sesi; 403 bukan peserta wajib / tanpa profil / tanpa izin; 429 terlalu banyak percobaan.
 */
export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, pesan: "Sesi Anda berakhir. Masuk kembali untuk presensi." }, { status: 401, headers });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, pesan: "Permintaan tidak valid." }, { status: 400, headers });
  }
  try {
    const hasil = await catatPresensiKode(user, body);
    if (hasil.ok) return NextResponse.json(hasil, { headers });
    const status = hasil.alasan === "tidak_berlaku" ? 400 : hasil.alasan === "terlalu_banyak" ? 429 : 403;
    return NextResponse.json(hasil, { status, headers });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ ok: false, pesan: "Anda tidak memiliki izin untuk presensi." }, { status: 403, headers });
    if (error instanceof InputTidakValidError) return NextResponse.json({ ok: false, pesan: error.fieldErrors.kode ?? error.message }, { status: 400, headers });
    console.error("[presensi] validasi gagal", error);
    return NextResponse.json({ ok: false, pesan: "Terjadi kendala di server. Coba lagi." }, { status: 500, headers });
  }
}
