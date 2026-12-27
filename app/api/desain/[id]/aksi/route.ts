import { NextResponse } from "next/server";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import { DomainError, IllegalTransitionError } from "@/lib/domain/errors";
import { jalankanAksiApi } from "@/lib/services/desain";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "@/lib/services/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/desain/[id]/aksi` dengan JSON `{ aksi, pengerjaId?, alasan?, catatan? }`.
 * Memakai service yang sama dengan Server Action: perpindahan Status_Request di luar alur Req 23.7 dibalas HTTP 409.
 * (Unggah versi memerlukan berkas dan hanya tersedia lewat formulir.)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Masuk terlebih dahulu." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Request tidak ditemukan." }, { status: 404 });
  const input: unknown = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return NextResponse.json({ error: "Isi permintaan harus JSON." }, { status: 400 });
  try {
    const hasil = await jalankanAksiApi(user, id, input);
    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    if (error instanceof ForbiddenError) return NextResponse.json({ error: "Anda tidak memiliki izin untuk aksi ini." }, { status: 403 });
    if (error instanceof TidakDitemukanError) return NextResponse.json({ error: error.message }, { status: 404 });
    if (error instanceof IllegalTransitionError) return NextResponse.json({ error: error.message, kode: error.kode, dari: error.dari, ke: error.ke }, { status: 409 });
    if (error instanceof InputTidakValidError) return NextResponse.json({ error: error.message, fieldErrors: error.fieldErrors }, { status: 422 });
    if (error instanceof AksiDitolakError) return NextResponse.json({ error: error.message, field: error.field }, { status: 409 });
    if (error instanceof DomainError) return NextResponse.json({ error: error.message, kode: error.kode }, { status: 422 });
    console.error("[desain] aksi gagal", error);
    return NextResponse.json({ error: "Terjadi kendala di server." }, { status: 500 });
  }
}
