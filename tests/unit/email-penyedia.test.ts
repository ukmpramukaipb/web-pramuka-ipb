/**
 * Pengirim email aplikasi (lib/notif/email.ts): Brevo utama, Resend cadangan. Tanpa jaringan:
 * `fetch` untuk Brevo dan klien Resend diganti tiruan.
 *
 * Aturan pengalihan yang diuji: jaringan putus/batas waktu, 5xx, 429, 401/402/403, dan 400 karena
 * akun/kuota/pengirim dialihkan ke Resend; 400 lain (alamat penerima ditolak) berhenti dan permanen.
 */
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import {
  BATAS_WAKTU_BREVO_MS,
  buatPengirimEmail,
  type EmailMessage,
  type KlienResend,
  konfigurasiEmail,
  pengirimEmail,
  resendSender,
  uraiEmailFrom,
  URL_BREVO,
} from "@/lib/notif/email";

const KUNCI_BREVO = "xkeysib-uji-rahasia-brevo";
const KUNCI_RESEND = "re_uji_rahasia_resend";
const PESAN: EmailMessage = {
  to: "citra@apps.ipb.ac.id",
  subject: "[Pramuka IPB] Rapat Pleno",
  text: "Rapat Pleno\n\nBesok pukul 16.00.",
  html: "<p><strong>Rapat Pleno</strong></p><p>Besok pukul 16.00.</p>",
};

type Jawaban = Response | Error;
const json = (status: number, badan: unknown) => new Response(JSON.stringify(badan), { status, headers: { "content-type": "application/json" } });

/** `fetch` tiruan yang menjawab berurutan dan mencatat setiap permintaan. */
function tiruanFetch(...jawaban: Jawaban[]) {
  return vi.fn<typeof fetch>(async () => {
    const j = jawaban.shift();
    if (!j) throw new Error("permintaan fetch tidak terduga");
    if (j instanceof Error) throw j;
    return j;
  });
}

type KirimanResend = Parameters<KlienResend["emails"]["send"]>[0];
/** Klien Resend tiruan; `error` null = berhasil. */
function tiruanResend(error: { message: string } | null = null) {
  const kiriman: KirimanResend[] = [];
  const kunci: string[] = [];
  const buat = (k: string): KlienResend => {
    kunci.push(k);
    return {
      emails: {
        send: async (p) => {
          kiriman.push(p);
          return { error };
        },
      },
    };
  };
  return { buat, kiriman, kunci };
}

function permintaan(f: ReturnType<typeof tiruanFetch>, i = 0) {
  const [url, init] = f.mock.calls[i]!;
  return { url: String(url), init: init!, headers: init!.headers as Record<string, string>, body: JSON.parse(String(init!.body)) as Record<string, unknown> };
}

let peringatan: MockInstance<typeof console.warn>;
beforeEach(() => {
  vi.stubEnv("BREVO_API_KEY", KUNCI_BREVO);
  vi.stubEnv("RESEND_API_KEY", KUNCI_RESEND);
  vi.stubEnv("EMAIL_FROM", "Pramuka IPB <notifikasi@pramukaipb.or.id>");
  peringatan = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Brevo sebagai pengirim utama", () => {
  it("berhasil: permintaan sesuai API transaksional Brevo dan Resend tidak dipakai", async () => {
    const f = tiruanFetch(json(201, { messageId: "<202612.1@smtp-relay.mailin.fr>" }));
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: f, resend: r.buat })(PESAN);

    expect(hasil).toEqual({ ok: true, penyedia: "brevo" });
    expect(f).toHaveBeenCalledTimes(1);
    const { url, init, headers, body } = permintaan(f);
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(url).toBe(URL_BREVO);
    expect(init.method).toBe("POST");
    expect(headers).toEqual({ "api-key": KUNCI_BREVO, accept: "application/json", "content-type": "application/json" });
    expect(body).toEqual({
      sender: { name: "Pramuka IPB", email: "notifikasi@pramukaipb.or.id" },
      to: [{ email: "citra@apps.ipb.ac.id" }],
      subject: PESAN.subject,
      htmlContent: PESAN.html,
      textContent: PESAN.text,
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(BATAS_WAKTU_BREVO_MS).toBe(15_000);
    expect(r.kiriman).toHaveLength(0);
  });

  it("EMAIL_FROM tanpa nama: pengirim Brevo hanya berisi alamat", async () => {
    vi.stubEnv("EMAIL_FROM", "notifikasi@pramukaipb.or.id");
    const f = tiruanFetch(json(201, { messageId: "x" }));
    await buatPengirimEmail({ fetch: f, resend: tiruanResend().buat })(PESAN);
    expect(permintaan(f).body.sender).toEqual({ email: "notifikasi@pramukaipb.or.id" });
  });

  it("Brevo 402 (kuota habis): dialihkan sekali ke Resend dan galat Brevo dilaporkan", async () => {
    const f = tiruanFetch(json(402, { code: "not_enough_credits", message: "Free plan daily sending limit reached" }));
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: f, resend: r.buat })(PESAN);

    expect(hasil).toEqual({ ok: true, penyedia: "resend", galatUtama: "Brevo: Free plan daily sending limit reached (HTTP 402)" });
    expect(r.kunci).toEqual([KUNCI_RESEND]);
    expect(r.kiriman).toEqual([{ from: "Pramuka IPB <notifikasi@pramukaipb.or.id>", to: PESAN.to, subject: PESAN.subject, text: PESAN.text, html: PESAN.html }]);
    expect(peringatan).toHaveBeenCalledTimes(1);
    const log = JSON.stringify(peringatan.mock.calls);
    expect(log).toMatch(/resend/);
    expect(log).not.toContain(KUNCI_BREVO);
    expect(log).not.toContain(KUNCI_RESEND);
  });

  it.each<[string, () => Jawaban]>([
    ["500", () => json(500, { code: "internal_error", message: "Internal error" })],
    ["503 tanpa badan JSON", () => new Response("Service Unavailable", { status: 503, statusText: "Service Unavailable" })],
    ["429", () => json(429, { code: "too_many_requests", message: "Too many requests" })],
    ["401 kunci dicabut", () => json(401, { code: "unauthorized", message: "Key not found" })],
    ["401 IP tidak dikenal", () => json(401, { code: "unauthorized", message: "We have detected you are using an unrecognised IP address 1.2.3.4" })],
    ["403", () => json(403, { code: "permission_denied", message: "Account suspended" })],
    ["400 kredit habis", () => json(400, { code: "not_enough_credits", message: "Not enough credits" })],
    ["400 akun ditinjau", () => json(400, { code: "account_under_validation", message: "Your account is under validation" })],
    ["400 pengirim belum sah", () => json(400, { code: "invalid_parameter", message: "Sending has been rejected because the sender you used notifikasi@pramukaipb.or.id is not valid." })],
    ["jaringan putus", () => new TypeError("fetch failed")],
    ["batas waktu", () => new DOMException("The operation was aborted due to timeout", "TimeoutError")],
  ])("Brevo %s: dialihkan ke Resend", async (_nama, jawab) => {
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(jawab()), resend: r.buat })(PESAN);
    expect(hasil).toMatchObject({ ok: true, penyedia: "resend" });
    expect(hasil.ok && hasil.galatUtama).toMatch(/^Brevo: /);
    expect(r.kiriman).toHaveLength(1);
  });

  it("batas waktu dan jaringan putus dijelaskan dalam galat", async () => {
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(new DOMException("The operation was aborted due to timeout", "TimeoutError")), resend: tiruanResend().buat })(PESAN);
    expect(hasil.ok && hasil.galatUtama).toBe("Brevo: tidak menjawab dalam 15 detik (timeout)");
    const putus = await buatPengirimEmail({ fetch: tiruanFetch(new TypeError("fetch failed")), resend: tiruanResend().buat })(PESAN);
    expect(putus.ok && putus.galatUtama).toBe("Brevo: tidak dapat terhubung (fetch failed)");
  });

  it("Brevo 400 karena alamat penerima: tidak dialihkan, gagal permanen", async () => {
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(json(400, { code: "invalid_parameter", message: "email is not valid in to" })), resend: r.buat })(PESAN);
    expect(hasil).toEqual({ ok: false, error: "Brevo: email is not valid in to (HTTP 400)", permanen: true });
    expect(r.kiriman).toHaveLength(0);
  });

  it("Brevo dan Resend sama-sama gagal: galat gabungan, dicoba ulang nanti (bukan permanen)", async () => {
    const r = tiruanResend({ message: "You have reached your daily email sending quota." });
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(json(503, { message: "Service unavailable" })), resend: r.buat })(PESAN);
    expect(hasil).toEqual({ ok: false, error: "Brevo: Service unavailable (HTTP 503); Resend: You have reached your daily email sending quota." });
  });

  it("pesan galat layanan dipotong sekitar 200 karakter dan tidak memuat kunci API", async () => {
    const panjang = "x".repeat(1000);
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(json(500, { message: panjang })), resend: tiruanResend({ message: panjang }).buat })(PESAN);
    expect(hasil.ok).toBe(false);
    const error = hasil.ok ? "" : hasil.error;
    const [brevo, resend] = error.split("; ");
    expect(brevo!.length).toBeLessThanOrEqual("Brevo: ".length + 200 + " (HTTP 500)".length);
    expect(resend!.length).toBeLessThanOrEqual("Resend: ".length + 200);
    expect(error).not.toContain(KUNCI_BREVO);
    expect(error).not.toContain(KUNCI_RESEND);
  });

  it("hanya Brevo terpasang: kegagalan sementara dicoba ulang nanti, tanpa Resend", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(json(503, { message: "Service unavailable" })), resend: r.buat })(PESAN);
    expect(hasil).toEqual({ ok: false, error: "Brevo: Service unavailable (HTTP 503)" });
    expect(r.kunci).toHaveLength(0);
  });
});

describe("Resend saja dan tanpa layanan", () => {
  it("hanya RESEND_API_KEY: dikirim lewat Resend tanpa memanggil Brevo", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    const f = tiruanFetch();
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: f, resend: r.buat })(PESAN);
    expect(hasil).toEqual({ ok: true, penyedia: "resend" });
    expect(f).not.toHaveBeenCalled();
    expect(r.kiriman).toHaveLength(1);
    expect(peringatan).not.toHaveBeenCalled();
  });

  it("hanya RESEND_API_KEY dan Resend menolak: galat Resend, dicoba ulang nanti", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    const hasil = await buatPengirimEmail({ fetch: tiruanFetch(), resend: tiruanResend({ message: "The pramukaipb.or.id domain is not verified." }).buat })(PESAN);
    expect(hasil).toEqual({ ok: false, error: "Resend: The pramukaipb.or.id domain is not verified." });
  });

  it("tanpa kedua kunci: tidak dikirim, gagal permanen 'email belum diatur'", async () => {
    vi.stubEnv("BREVO_API_KEY", "");
    vi.stubEnv("RESEND_API_KEY", " ");
    const f = tiruanFetch();
    const r = tiruanResend();
    const hasil = await buatPengirimEmail({ fetch: f, resend: r.buat })(PESAN);
    expect(hasil).toMatchObject({ ok: false, permanen: true });
    expect(hasil.ok ? "" : hasil.error).toMatch(/^Tidak dikirim: email belum diatur \(BREVO_API_KEY dan RESEND_API_KEY kosong\)$/);
    expect(f).not.toHaveBeenCalled();
    expect(r.kunci).toHaveLength(0);
  });

  it("EMAIL_FROM salah format: tidak dikirim ke layanan mana pun", async () => {
    vi.stubEnv("EMAIL_FROM", "Pramuka IPB");
    const f = tiruanFetch();
    const hasil = await buatPengirimEmail({ fetch: f, resend: tiruanResend().buat })(PESAN);
    expect(hasil).toMatchObject({ ok: false, permanen: true });
    expect(f).not.toHaveBeenCalled();
  });

  it("pengirim bawaan memakai fetch global (dapat ditiru) dan nama lama resendSender tetap ada", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const f = tiruanFetch(json(201, { messageId: "x" }));
    vi.stubGlobal("fetch", f);
    expect(resendSender).toBe(pengirimEmail);
    expect(await pengirimEmail(PESAN)).toEqual({ ok: true, penyedia: "brevo" });
    expect(permintaan(f).headers["api-key"]).toBe(KUNCI_BREVO);
  });
});

describe("konfigurasi email", () => {
  it("melaporkan layanan yang terpasang, urut prioritas", () => {
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["brevo", "resend"], siap: true });
    vi.stubEnv("RESEND_API_KEY", "");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["brevo"], siap: true });
    vi.stubEnv("BREVO_API_KEY", "");
    vi.stubEnv("RESEND_API_KEY", KUNCI_RESEND);
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["resend"], siap: true });
    vi.stubEnv("RESEND_API_KEY", "");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: false, penyedia: [], siap: false });
    expect(JSON.stringify(konfigurasiEmail())).not.toContain(KUNCI_BREVO);
  });

  it("mengurai nama dan alamat EMAIL_FROM", () => {
    expect(uraiEmailFrom("Pramuka IPB <notifikasi@pramukaipb.or.id>")).toEqual({ nama: "Pramuka IPB", email: "notifikasi@pramukaipb.or.id" });
    expect(uraiEmailFrom("  notifikasi@pramukaipb.or.id ")).toEqual({ nama: null, email: "notifikasi@pramukaipb.or.id" });
    expect(uraiEmailFrom("Pramuka IPB")).toBeNull();
    expect(uraiEmailFrom(" <a@b.id>")).toBeNull();
  });
});
