import { z } from "zod";
import { PASSWORD_GALAT_KOMPOSISI, PASSWORD_MIN, sandiBerisiHurufDanAngka } from "@/lib/auth/form-state";

/** Pesan generik login (Req 1.2): tidak menyebut bagian mana yang salah. */
export const LOGIN_GENERIC_ERROR = "Email atau kata sandi salah";

const email = z
  .string()
  .trim()
  .min(1, "Isi alamat email Anda.")
  .max(254, "Alamat email terlalu panjang.")
  .pipe(z.email("Tulis email lengkap, mis. nama@apps.ipb.ac.id."))
  .transform((v) => v.toLowerCase());

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Isi kata sandi Anda.").max(256, "Kata sandi terlalu panjang."),
  next: z.string().max(512).optional(),
});

export const forgotPasswordSchema = z.object({ email });

export { PASSWORD_MIN };

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN, `Kata sandi minimal ${PASSWORD_MIN} karakter.`)
      .max(72, "Kata sandi maksimal 72 karakter.")
      .refine(sandiBerisiHurufDanAngka, PASSWORD_GALAT_KOMPOSISI),
    konfirmasi: z.string(),
    token: z.string().max(2048).optional(),
  })
  .refine((v) => v.password === v.konfirmasi, { path: ["konfirmasi"], message: "Konfirmasi tidak sama dengan kata sandi baru." });

export type FieldErrors = Partial<Record<string, string>>;

/** Ambil pesan pertama per field dari ZodError. */
export function firstFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    out[key] ??= issue.message;
  }
  return out;
}
