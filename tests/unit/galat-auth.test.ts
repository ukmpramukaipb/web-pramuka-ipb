/** Terjemahan galat Supabase Auth dan Resend ke Bahasa Indonesia (lib/supabase/galat.ts). */
import { describe, expect, it } from "vitest";
import { galatBatasKirim, galatEmailTerdaftar, PESAN_GALAT_UMUM, terjemahkanGalatAuth } from "@/lib/supabase/galat";

describe("terjemahkanGalatAuth", () => {
  it.each([
    [{ message: "Email address not authorized", status: 400 }, /hanya mengirim ke anggota tim proyek/],
    [{ message: "email rate limit exceeded", code: "over_email_send_rate_limit", status: 429 }, /Tunggu sekitar satu jam/],
    [{ message: "For security purposes, you can only request this after 42 seconds.", status: 429 }, /Tunggu 42 detik/],
    [{ message: "A user with this email address has already been registered", code: "email_exists", status: 422 }, /sudah dipakai akun lain/],
    [{ message: "User already registered" }, /sudah dipakai akun lain/],
    [{ message: 'Unable to validate email address: invalid format', code: "validation_failed" }, /Alamat email tidak valid/],
    [{ message: "Email link is invalid or has expired", code: "otp_expired" }, /kedaluwarsa/],
    [{ message: "Signups not allowed for this instance" }, /dimatikan di pengaturan Supabase/],
    [{ message: "Error sending invite email" }, /SMTP/],
    [{ message: "New password should be different from the old password.", code: "same_password" }, /harus berbeda/],
    [{ message: "The gmail.com domain is not verified. Please, add and verify your domain." }, /belum diverifikasi di Resend/],
    [{ message: "fetch failed" }, /Tidak dapat terhubung/],
    ["Tidak dikirim: email belum diatur (RESEND_API_KEY kosong)", /RESEND_API_KEY/],
    ["Tidak dikirim: email belum diatur (BREVO_API_KEY dan RESEND_API_KEY kosong)", /BREVO_API_KEY atau RESEND_API_KEY/],
    ["Brevo: Key not found (HTTP 401)", /Kunci layanan email \(BREVO_API_KEY atau RESEND_API_KEY\) tidak valid/],
    ["Brevo: We have detected you are using an unrecognised IP address 1.2.3.4 (HTTP 401); Resend: x", /Authorised IPs/],
    ["Brevo: Sending has been rejected because the sender you used a@b.id is not valid. (HTTP 400)", /belum diautentikasi di Brevo/],
  ])("%j", (galat, harap) => {
    const pesan = terjemahkanGalatAuth(galat);
    expect(pesan).toMatch(harap);
    // Tidak ada teks Inggris mentah yang bocor ke pengguna.
    expect(pesan).not.toMatch(/already registered|rate limit|not authorized/i);
  });

  it("galat tak dikenal menjadi pesan umum dengan kode teknis bila ada", () => {
    expect(terjemahkanGalatAuth({ message: "Something odd happened" })).toBe(PESAN_GALAT_UMUM);
    expect(terjemahkanGalatAuth({ message: "Something odd", code: "unexpected_failure" })).toMatch(/Kode untuk pengelola teknis: unexpected_failure/);
    expect(terjemahkanGalatAuth(null)).toBe(PESAN_GALAT_UMUM);
  });

  it("mengenali batas kirim dan email terdaftar", () => {
    expect(galatBatasKirim({ status: 429, message: "x" })).toBe(true);
    expect(galatBatasKirim({ code: "over_email_send_rate_limit" })).toBe(true);
    expect(galatBatasKirim({ message: "Email address not authorized" })).toBe(false);
    expect(galatEmailTerdaftar({ code: "email_exists" })).toBe(true);
    expect(galatEmailTerdaftar({ message: "A user with this email address has already been registered" })).toBe(true);
    expect(galatEmailTerdaftar({ message: "fetch failed" })).toBe(false);
  });
});
