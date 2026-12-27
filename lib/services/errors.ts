import type { z } from "zod";

/** Galat validasi input layanan; `fieldErrors` ditampilkan inline di formulir. */
export class InputTidakValidError extends Error {
  readonly kode = "INPUT_TIDAK_VALID";
  constructor(
    readonly fieldErrors: Record<string, string>,
    message = "Periksa kembali isian yang ditandai.",
  ) {
    super(message);
    this.name = "InputTidakValidError";
  }
}

/** Data yang dirujuk tidak ada (atau di luar cakupan pengguna). */
export class TidakDitemukanError extends Error {
  readonly kode = "TIDAK_DITEMUKAN";
  constructor(message = "Data tidak ditemukan.") {
    super(message);
    this.name = "TidakDitemukanError";
  }
}

/** Aturan bisnis menolak aksi (mis. NIM sudah terdaftar). Pesan aman ditampilkan ke pengguna. */
export class AksiDitolakError extends Error {
  readonly kode = "AKSI_DITOLAK";
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "AksiDitolakError";
  }
}

/** Ambil satu pesan pertama per field dari ZodError. */
export function zodFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Validasi `input` dengan skema; lempar InputTidakValidError bila gagal. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new InputTidakValidError(zodFieldErrors(result.error));
  return result.data;
}
