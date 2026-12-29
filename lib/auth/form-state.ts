import type { FieldErrors } from "@/lib/validation/auth";

export interface AuthFormState {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: FieldErrors;
  /** Nilai email untuk diisi ulang setelah galat (Req WCAG 3.3.7). */
  email?: string;
  /** Mode demo saja: tautan reset ditampilkan langsung karena email tidak dikirim. */
  demoLink?: string;
}

export const INITIAL_AUTH_STATE: AuthFormState = { status: "idle" };

/** Panjang minimal kata sandi baru (di sini, bukan di skema Zod, agar klien tidak memuat Zod). */
export const PASSWORD_MIN = 8;

/** Aturan kata sandi baru, sama dengan pengaturan Supabase Auth (minimal 8 karakter, huruf dan angka). */
export const PASSWORD_ATURAN = `Minimal ${PASSWORD_MIN} karakter, berisi huruf dan angka.`;
export const PASSWORD_GALAT_KOMPOSISI = "Kata sandi harus berisi huruf dan angka.";

export function sandiBerisiHurufDanAngka(v: string): boolean {
  return /[A-Za-z]/.test(v) && /\d/.test(v);
}
