import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ForbiddenError } from "@/lib/authz/can";
import { getSessionUser } from "@/lib/authz/session";
import type { SessionUser } from "@/lib/authz/types";
import { DomainError } from "@/lib/domain/errors";
import type { ActionState } from "./action-state";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "./errors";

export interface ActionResult<D> {
  message: string;
  data?: D;
}

/**
 * Pembungkus Server Action: ambil sesi, jalankan service, petakan galat ke `ActionState`.
 * Service sendiri yang memanggil `authorize()` (audit penolakan) dan `withTransaction()` (audit perubahan).
 */
export async function runAction<D = undefined>(fn: (user: SessionUser) => Promise<ActionResult<D>>): Promise<ActionState<D>> {
  const user = await getSessionUser();
  if (!user) return { status: "error", message: "Sesi Anda berakhir. Masuk kembali untuk melanjutkan.", at: Date.now() };
  try {
    const result = await fn(user);
    return { status: "success", message: result.message, data: result.data, at: Date.now() };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error", at: Date.now(), ...mapError(error) };
  }
}

/**
 * Pembungkus Server Action untuk endpoint publik tanpa sesi (mis. pendaftaran Tamu Racana).
 * Galat dipetakan sama seperti `runAction`; service wajib memvalidasi masukan dan membatasi laju sendiri.
 */
export async function runPublicAction<D = undefined>(fn: () => Promise<ActionResult<D>>): Promise<ActionState<D>> {
  try {
    const result = await fn();
    return { status: "success", message: result.message, data: result.data, at: Date.now() };
  } catch (error) {
    unstable_rethrow(error);
    return { status: "error", at: Date.now(), ...mapError(error) };
  }
}

function mapError(error: unknown): Pick<ActionState, "message" | "fieldErrors"> {
  if (error instanceof ForbiddenError) return { message: "Anda tidak memiliki izin untuk aksi ini. Percobaan ini dicatat di Log Audit." };
  if (error instanceof InputTidakValidError) return { message: error.message, fieldErrors: error.fieldErrors };
  if (error instanceof AksiDitolakError) {
    return { message: error.message, fieldErrors: error.field ? { [error.field]: error.message } : undefined };
  }
  if (error instanceof TidakDitemukanError) return { message: error.message };
  if (error instanceof DomainError) return { message: error.message };
  console.error("[aksi] galat tak terduga", error);
  return { message: "Terjadi kendala di server. Coba lagi beberapa saat lagi." };
}

/** FormData → objek string (nilai terakhir per kunci); berkas diabaikan. */
export function formToObject(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}
