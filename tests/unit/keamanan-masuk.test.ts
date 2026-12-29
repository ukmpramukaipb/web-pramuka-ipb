import { beforeEach, describe, expect, it } from "vitest";
import { alamatKlien, ATURAN, kunciBatas, menitTunggu } from "@/lib/auth/batas";
import { kosongkanBatasMemori, penyimpanMemori } from "@/lib/auth/batas-store";
import { adaTandaSesiDiPeramban, halamanPublikMengakhiriSesi, lihatDariPortal, namaCookieSesi } from "@/lib/auth/sesi-publik";
import { metodeMasuk, sesiDariTautanEmail } from "@/lib/auth/tautan";
import { sandiBerisiHurufDanAngka } from "@/lib/auth/form-state";
import { FIELD_CAPTCHA, galatCaptcha, siteKeyTurnstileValid, tokenCaptcha } from "@/lib/auth/captcha";
import { resetPasswordSchema } from "@/lib/validation/auth";

const RAHASIA = "rahasia-uji-minimal-tiga-puluh-dua-karakter!!";
const MIN = 60_000;

describe("penyimpanan batas percobaan", () => {
  beforeEach(() => kosongkanBatasMemori());

  it("permintaan serentak tidak bisa menembus batas: hanya 5 yang lolos dari 20", async () => {
    const now = new Date(Date.UTC(2026, 0, 1));
    const hasil = await Promise.all(Array.from({ length: 20 }, () => penyimpanMemori.catat("masuk:akun:x", ATURAN.masukAkun, now)));
    expect(hasil.filter((h) => h.hasil.diizinkan)).toHaveLength(5);
  });

  it("login berhasil mengosongkan hitungan akun", async () => {
    const now = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < 4; i++) await penyimpanMemori.catat("masuk:akun:y", ATURAN.masukAkun, now);
    await penyimpanMemori.hapusKunci("masuk:akun:y");
    const r = await penyimpanMemori.catat("masuk:akun:y", ATURAN.masukAkun, now);
    expect(r.hasil.sisa).toBe(4);
  });

  it("percobaan yang ditolak bisa dihapus agar tidak memperpanjang kunci", async () => {
    const now = new Date(Date.UTC(2026, 0, 1));
    for (let i = 0; i < 5; i++) await penyimpanMemori.catat("masuk:akun:z", ATURAN.masukAkun, now);
    const ditolak = await penyimpanMemori.catat("masuk:akun:z", ATURAN.masukAkun, now);
    expect(ditolak.hasil.diizinkan).toBe(false);
    await penyimpanMemori.hapus(ditolak.id);
    const lagi = await penyimpanMemori.catat("masuk:akun:z", ATURAN.masukAkun, new Date(now.getTime() + 16 * MIN));
    expect(lagi.hasil.diizinkan).toBe(true);
  });
});

describe("kunci dan alamat klien", () => {
  it("kunci tidak memuat email mentah dan tidak peka huruf besar", () => {
    const a = kunciBatas("masuk:akun", "Citra@Apps.IPB.ac.id", RAHASIA);
    expect(a).toBe(kunciBatas("masuk:akun", "citra@apps.ipb.ac.id", RAHASIA));
    expect(a).not.toContain("citra");
    expect(a.startsWith("masuk:akun:")).toBe(true);
  });

  it("membaca IP dari x-real-ip lalu x-forwarded-for", () => {
    expect(alamatKlien(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(alamatKlien(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(alamatKlien(new Headers())).toBe("tanpa-ip");
  });

  it("menit tunggu dibulatkan ke atas", () => {
    expect(menitTunggu(1)).toBe(1);
    expect(menitTunggu(10 * MIN + 1)).toBe(11);
  });
});

describe("keluar otomatis di halaman publik", () => {
  it("Beranda dan halaman publik mengakhiri sesi", () => {
    for (const p of ["/", "/tentang", "/tentang/sejarah", "/kegiatan", "/kegiatan/kemah-bakti", "/galeri", "/kontak", "/daftar"]) {
      expect(halamanPublikMengakhiriSesi(p), p).toBe(true);
    }
  });

  it("portal, bantuan, pratinjau, dan tautan Lihat di situs dari portal tidak mengakhiri sesi", () => {
    for (const p of ["/anggota", "/login", "/bantuan", "/bantuan/presensi-rapat", "/kegiatan/pratinjau/abc", "/tentangkami"]) {
      expect(halamanPublikMengakhiriSesi(p), p).toBe(false);
    }
    const url = new URL(lihatDariPortal("/kegiatan/kemah"), "https://pramukaipb.or.id");
    expect(halamanPublikMengakhiriSesi(url.pathname, url.searchParams)).toBe(false);
  });

  it("mengenali cookie sesi Supabase (termasuk pecahan) dan cookie aplikasi", () => {
    expect(namaCookieSesi("sb-slnxdbgjkswdhhljheal-auth-token")).toBe(true);
    expect(namaCookieSesi("sb-slnxdbgjkswdhhljheal-auth-token.1")).toBe(true);
    expect(namaCookieSesi("rp_aktif")).toBe(true);
    expect(namaCookieSesi("rp_keluar")).toBe(false);
    expect(namaCookieSesi("_ga")).toBe(false);
  });

  it("peramban hanya memanggil server bila ada penanda masuk atau cookie Supabase", () => {
    expect(adaTandaSesiDiPeramban("rp_masuk=1")).toBe(true);
    expect(adaTandaSesiDiPeramban("_ga=GA1.1; sb-slnxdbgjkswdhhljheal-auth-token.0=base64-abc")).toBe(true);
    expect(adaTandaSesiDiPeramban("")).toBe(false);
    expect(adaTandaSesiDiPeramban("_ga=GA1.1; rp_masukx=1; tema=gelap")).toBe(false);
  });
});

describe("tautan email dan kata sandi", () => {
  const token = (amr: unknown) => `x.${Buffer.from(JSON.stringify({ sub: "u1", amr })).toString("base64url")}.sig`;

  it("hanya sesi dari tautan email yang diterima /tautan", () => {
    expect(sesiDariTautanEmail(token([{ method: "recovery", timestamp: 1 }]))).toBe(true);
    expect(sesiDariTautanEmail(token([{ method: "invite", timestamp: 1 }]))).toBe(true);
    expect(sesiDariTautanEmail(token([{ method: "otp", timestamp: 1 }]))).toBe(true);
    expect(sesiDariTautanEmail(token([{ method: "password", timestamp: 1 }]))).toBe(false);
    expect(sesiDariTautanEmail(token(undefined))).toBe(false);
    expect(sesiDariTautanEmail("bukan-jwt")).toBe(false);
    expect(metodeMasuk(token(["password", { method: "token_refresh" }]))).toEqual(["password", "token_refresh"]);
  });

  it("kata sandi baru wajib berisi huruf dan angka", () => {
    expect(sandiBerisiHurufDanAngka("pramukaipb")).toBe(false);
    expect(sandiBerisiHurufDanAngka("12345678")).toBe(false);
    expect(sandiBerisiHurufDanAngka("pramuka2026")).toBe(true);
    expect(resetPasswordSchema.safeParse({ password: "pramukaipb", konfirmasi: "pramukaipb" }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ password: "pramuka2026", konfirmasi: "pramuka2026" }).success).toBe(true);
  });
});

describe("CAPTCHA Turnstile", () => {
  const fd = (nilai?: string) => {
    const f = new FormData();
    if (nilai !== undefined) f.set(FIELD_CAPTCHA, nilai);
    return f;
  };
  it("membaca token dari formulir; kosong dianggap tidak ada", () => {
    expect(tokenCaptcha(fd("  abc.def  "))).toBe("abc.def");
    expect(tokenCaptcha(fd(""))).toBeUndefined();
    expect(tokenCaptcha(fd())).toBeUndefined();
    expect(tokenCaptcha(fd("x".repeat(10_000)))).toHaveLength(4096);
  });
  it("mengenali penolakan CAPTCHA dari Supabase, bukan galat lain", () => {
    expect(galatCaptcha({ code: "captcha_failed", message: "captcha protection: request disallowed (no captcha_token found)" })).toBe(true);
    expect(galatCaptcha({ message: "captcha protection: request disallowed (invalid-input-response)" })).toBe(true);
    expect(galatCaptcha({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(false);
    expect(galatCaptcha(null)).toBe(false);
  });
  it("hanya site key berformat Turnstile yang dipakai", () => {
    expect(siteKeyTurnstileValid("0x4AAAAAAHIMz3GPIfCxE-Xo")).toBe(true);
    expect(siteKeyTurnstileValid("1x00000000000000000000AA")).toBe(true);
    expect(siteKeyTurnstileValid("")).toBe(false);
    expect(siteKeyTurnstileValid(undefined)).toBe(false);
    expect(siteKeyTurnstileValid("<script>")).toBe(false);
  });
});
