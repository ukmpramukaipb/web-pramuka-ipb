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
