import "server-only";
import { notFound } from "next/navigation";
import { ForbiddenError } from "@/lib/authz/can";
import { TidakDitemukanError } from "./errors";

/**
 * Jalankan pemuat data halaman; `{ ok: false }` bila ForbiddenError (sudah diaudit oleh authorize)
 * sehingga halaman dapat merender <AccessDenied />. Galat lain diteruskan ke error boundary.
 */
export async function muatHalaman<T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof ForbiddenError) return { ok: false };
    throw error;
  }
}

/** Seperti `muatHalaman`, dan `TidakDitemukanError` menjadi halaman 404 (halaman detail per ID). */
export async function muatDetail<T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    return await muatHalaman(fn);
  } catch (error) {
    if (error instanceof TidakDitemukanError) notFound();
    throw error;
  }
}
