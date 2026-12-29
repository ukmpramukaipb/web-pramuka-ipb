/**
 * Integrasi Status Sistem dan Cadangan Data pada mode demo:
 * - email tanpa BREVO_API_KEY dan RESEND_API_KEY ditandai "Tidak dikirim: email belum diatur" (bukan terkirim), notifikasi in-app tetap jalan;
 * - email uji menyebut layanan yang mengirim (Brevo, atau Resend sebagai cadangan); fetch ditiru, tanpa jaringan;
 * - /api/cron/tick: otorisasi Bearer CRON_SECRET, pencatatan jalannya job, idempoten dan aman dipanggil bersamaan;
 * - ZIP cadangan: isi lengkap, tanpa kolom kata sandi/token/nonce, hanya Admin_Sistem;
 * - situs demonstrasi publik: robots disallow semua, noindex, /daftar keluar dari sitemap.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as cronGET, POST as cronPOST } from "@/app/api/cron/[job]/route";
import { generateMetadata as metadataPublik } from "@/app/(publik)/layout";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { DEMO_PASSWORD, findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import { daftarNotifikasi, jadwalkanPengingat, kirimNotifikasi, prosesOutbox, simpanPreferensi, statistikOutboxEmail, type PreferensiEmail } from "@/lib/notif";
import { resendSender } from "@/lib/notif/email";
import { KATEGORI_NOTIFIKASI } from "@/lib/notif/types";
import { resetBatasLaju } from "@/lib/rate-limit";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { ambilStatusSistem, kirimEmailUji, kirimUlangEmailGagal } from "@/lib/services/sistem";
import { buatCadangan, kolomRahasia } from "@/lib/services/sistem/cadangan";
import { modeDemoPublik } from "@/lib/services/sistem/demo-publik";
import { bacaStatusSistem } from "@/lib/services/sistem/repo";
import { bacaZip } from "@/lib/services/sistem/zip";

const sesi = (email: string) => demoSessionUser(findDemoUserByEmail(email)!);
const admin = sesi("admin@demo.racana-ipb.id");
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const CITRA = findDemoUserByEmail("anggota@demo.racana-ipb.id")!.id;
const semuaEmail = Object.fromEntries(KATEGORI_NOTIFIKASI.map((k) => [k, true])) as PreferensiEmail;

const panggil = (job: string, opsi: { auth?: string; ua?: string; metode?: "GET" | "POST" } = {}) => {
  const headers = new Headers();
  if (opsi.auth) headers.set("authorization", opsi.auth);
  if (opsi.ua) headers.set("user-agent", opsi.ua);
  const req = new Request(`http://localhost/api/cron/${job}`, { method: opsi.metode ?? "GET", headers });
  return (opsi.metode === "POST" ? cronPOST : cronGET)(req, { params: Promise.resolve({ job }) });
};

beforeEach(() => {
  resetDemoStore();
  resetBatasLaju();
  vi.stubEnv("BREVO_API_KEY", "");
  vi.stubEnv("RESEND_API_KEY", "");
  vi.stubEnv("CRON_SECRET", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** `fetch` tiruan untuk Brevo dan Resend (paket `resend` juga memakai fetch global): tidak ada jaringan. */
function tiruanLayananEmail(jawab: { brevo: () => Response; resend?: () => Response }) {
  const tujuan: string[] = [];
  const f = vi.fn<typeof fetch>(async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    tujuan.push(new URL(url).host);
    if (url.startsWith("https://api.brevo.com/")) return jawab.brevo();
    if (url.startsWith("https://api.resend.com/") && jawab.resend) return jawab.resend();
    throw new Error(`permintaan tak terduga ke ${url}`);
  });
  vi.stubGlobal("fetch", f);
  return tujuan;
}
const json = (status: number, badan: unknown) => new Response(JSON.stringify(badan), { status, headers: { "content-type": "application/json" } });

describe("email uji menyebut layanan yang mengirim", () => {
  beforeEach(() => {
    vi.stubEnv("EMAIL_FROM", "Pramuka IPB <notifikasi@pramukaipb.or.id>");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("Brevo berhasil: email uji 'lewat Brevo', kartu Email hijau dengan layanan yang terpasang", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-uji");
    vi.stubEnv("RESEND_API_KEY", "re_uji");
    const tujuan = tiruanLayananEmail({ brevo: () => json(201, { messageId: "<1@relay>" }) });
    const hasil = await kirimEmailUji(admin);
    expect(hasil).toMatchObject({ ok: true, penyedia: "brevo", ke: admin.email });
    expect(hasil.galatUtama).toBeUndefined();
    expect(hasil.pesan).toMatch(/^Terkirim lewat Brevo\./);
    expect(tujuan).toEqual(["api.brevo.com"]);
    const status = await ambilStatusSistem(admin);
    expect(status.email).toMatchObject({ tingkat: "baik", penyedia: ["brevo", "resend"], kunciTerisi: true });
    expect(status.email.ringkasan).toMatch(/Brevo \(utama\), Resend \(cadangan\)/);
  });

  it("Brevo 402: email uji terkirim lewat Resend, kartu Email kuning 'Memakai cadangan'", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-uji");
    vi.stubEnv("RESEND_API_KEY", "re_uji");
    const tujuan = tiruanLayananEmail({
      brevo: () => json(402, { code: "not_enough_credits", message: "Free plan daily sending limit reached" }),
      resend: () => json(200, { id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c" }),
    });
    const hasil = await kirimEmailUji(admin);
    expect(hasil).toMatchObject({ ok: true, penyedia: "resend", galatUtama: "Brevo: Free plan daily sending limit reached (HTTP 402)" });
    expect(hasil.pesan).toMatch(/^Terkirim lewat Resend \(cadangan\) karena Brevo gagal\./);
    expect(tujuan).toEqual(["api.brevo.com", "api.resend.com"]);
    const status = await ambilStatusSistem(admin);
    expect(status.email).toMatchObject({ tingkat: "perhatian", label: "Memakai cadangan" });
  });

  it("antrean: Brevo menolak alamat penerima (400) = gagal permanen tanpa mencoba Resend", async () => {
    vi.stubEnv("BREVO_API_KEY", "xkeysib-uji");
    vi.stubEnv("RESEND_API_KEY", "re_uji");
    const tujuan = tiruanLayananEmail({ brevo: () => json(400, { code: "invalid_parameter", message: "email is not valid in to" }), resend: () => json(200, { id: "x" }) });
    await simpanPreferensi(CITRA, semuaEmail);
    const now = new Date();
    await kirimNotifikasi({ userIds: [CITRA], kategori: "rapat", judul: "Rapat Pleno" }, { now });
    const r = await prosesOutbox({ now });
    expect(r).toMatchObject({ diproses: 1, terkirim: 0, gagal: 1, tidakDikirim: 0, dijadwalkanUlang: 0 });
    expect(demoNotifikasi().outbox[0]).toMatchObject({ status: "gagal", retryCount: 0, errorTerakhir: "Brevo: email is not valid in to (HTTP 400)" });
    expect(tujuan).toEqual(["api.brevo.com"]);
  });
});

describe("email tanpa RESEND_API_KEY dilaporkan jujur", () => {
  it("pengirim bawaan mengembalikan gagal permanen, bukan sukses", async () => {
    const r = await resendSender({ to: "a@b.id", subject: "x", text: "x", html: "x" });
    expect(r).toMatchObject({ ok: false, permanen: true });
    expect(r.ok ? "" : r.error).toMatch(/^Tidak dikirim: email belum diatur/);
  });

  it("outbox menandai email 'tidak dikirim' tanpa percobaan ulang; notifikasi in-app tetap terkirim", async () => {
    await simpanPreferensi(CITRA, semuaEmail);
    const now = new Date("2026-12-01T01:00:00Z");
    await kirimNotifikasi({ userIds: [CITRA], kategori: "rapat", judul: "Rapat Pleno" }, { now });
    expect((await daftarNotifikasi(CITRA)).items.some((n) => n.judul === "Rapat Pleno")).toBe(true);

    const r = await prosesOutbox({ now });
    expect(r).toMatchObject({ diproses: 1, terkirim: 0, gagal: 1, tidakDikirim: 1, dijadwalkanUlang: 0 });
    const [entri] = demoNotifikasi().outbox;
    expect(entri).toMatchObject({ status: "gagal", retryCount: 0 });
    expect(entri!.status).not.toBe("terkirim");
    expect(entri!.errorTerakhir).toMatch(/^Tidak dikirim: email belum diatur/);
    expect(await statistikOutboxEmail()).toMatchObject({ gagal: 0, tidakDikirim: 1, terkirim: 0 });
  });

  it("email uji di mode demo: tidak dikirim, tidak dianggap 'uji gagal', dicatat di Log Audit", async () => {
    const hasil = await kirimEmailUji(admin);
    expect(hasil).toMatchObject({ ok: false, ke: admin.email });
    expect((await bacaStatusSistem()).email_uji).toBeUndefined();
    const status = await ambilStatusSistem(admin);
    expect(status.email.tingkat).toBe("info");
    await expect(kirimEmailUji(sekretaris)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("kirim ulang ditolak dengan pesan jelas selama email belum diatur", async () => {
    await expect(kirimUlangEmailGagal(admin, { ids: [crypto.randomUUID()] })).rejects.toThrow(/Email belum diatur/);
  });

  it("kirim ulang dengan email aktif mengirim ulang entri gagal", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_uji");
    vi.stubEnv("EMAIL_FROM", "Pramuka IPB <notifikasi@pramuka.id>");
    await simpanPreferensi(CITRA, semuaEmail);
    const now = new Date();
    await kirimNotifikasi({ userIds: [CITRA], kategori: "tugas", judul: "Tugas baru" }, { now });
    const entri = demoNotifikasi().outbox[0]!;
    Object.assign(entri, { status: "gagal", retryCount: 3, errorTerakhir: "Domain belum diverifikasi" });
    const { kirimUlangEmail } = await import("@/lib/notif");
    const terkirim: string[] = [];
    const r = await kirimUlangEmail([entri.id], { now, sender: async (m) => (terkirim.push(m.to), { ok: true }) });
    expect(r).toMatchObject({ diantrekan: 1, terkirim: 1 });
    expect(terkirim).toEqual(["anggota@demo.racana-ipb.id"]);
    expect(entri.status).toBe("terkirim");
  });
});

describe("/api/cron/tick: otorisasi, pencatatan, idempoten", () => {
  it("dengan CRON_SECRET: tanpa header atau salah = 401; benar = 200", async () => {
    vi.stubEnv("CRON_SECRET", "rahasia-cron-uji-0123456789-abcdefghij");
    expect((await panggil("tick")).status).toBe(401);
    expect((await panggil("tick", { auth: "Bearer salah" })).status).toBe(401);
    expect((await panggil("tick", { auth: "rahasia-cron-uji-0123456789-abcdefghij" })).status).toBe(401);
    const ok = await panggil("tick", { auth: "Bearer rahasia-cron-uji-0123456789-abcdefghij", metode: "POST" });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ job: "tick", hasil: [{ langkah: "proses_outbox", status: "selesai" }] });
  });

  it("job tidak dikenal = 404", async () => {
    expect((await panggil("hapus-semua")).status).toBe(404);
  });

  it("mencatat waktu, hasil, dan pemicu terakhir setiap job di status_sistem", async () => {
    await panggil("tick", { ua: "pramuka-ipb-cron (GitHub Actions)" });
    const s1 = await bacaStatusSistem();
    expect(s1.job_tick).toMatchObject({ hasil: "berhasil", sumber: "GitHub Actions", galat: null, ringkasan: "Antrean kosong" });
    expect(Date.now() - new Date(s1.job_tick!.mulai).getTime()).toBeLessThan(60_000);
    expect(s1.job_tick!.terakhirBerhasil).toBeTruthy();

    await panggil("harian", { ua: "vercel-cron/1.0" });
    const s2 = await bacaStatusSistem();
    expect(s2.job_harian).toMatchObject({ sumber: "Vercel Cron" });
    expect(["berhasil", "sebagian_gagal"]).toContain(s2.job_harian!.hasil);
    // Catatan job lain tidak tertimpa.
    expect(s2.job_tick).toEqual(s1.job_tick);

    const status = await ambilStatusSistem(admin);
    expect(status.tick.tingkat).toBe("baik");
    expect(status.tick.catatan?.sumber).toBe("GitHub Actions");
  });

  it("dipanggil berulang: pengingat yang sama tidak diterbitkan dua kali", async () => {
    const kirimPada = new Date(Date.now() - 60_000);
    await jadwalkanPengingat({ userIds: [CITRA], kategori: "rapat", judul: "Pengingat uji tick", kirimPada, dedupeKey: "uji:tick" });
    for (let i = 0; i < 3; i++) expect((await panggil("tick")).status).toBe(200);
    expect((await daftarNotifikasi(CITRA, 100)).items.filter((n) => n.judul === "Pengingat uji tick")).toHaveLength(1);
  });

  it("dua putaran bersamaan tidak memproses entri yang sama (klaim sebelum kirim)", async () => {
    await simpanPreferensi(CITRA, semuaEmail);
    const now = new Date();
    for (let i = 0; i < 5; i++) await kirimNotifikasi({ userIds: [CITRA], kategori: "tugas", judul: `Tugas ${i}` }, { now });
    const dikirim: string[] = [];
    const sender = async (m: { subject: string }) => {
      await new Promise((r) => setTimeout(r, 5));
      dikirim.push(m.subject);
      return { ok: true } as const;
    };
    const [a, b] = await Promise.all([prosesOutbox({ now, sender }), prosesOutbox({ now, sender })]);
    expect(a.diproses + b.diproses).toBe(5);
    expect(new Set(dikirim).size).toBe(5);
    expect(dikirim).toHaveLength(5);
  });

  it("batas waktu putaran mengembalikan sisa antrean, bukan membuangnya", async () => {
    await simpanPreferensi(CITRA, semuaEmail);
    const now = new Date();
    for (let i = 0; i < 3; i++) await kirimNotifikasi({ userIds: [CITRA], kategori: "tugas", judul: `Lambat ${i}` }, { now });
    const lambat = async () => {
      await new Promise((r) => setTimeout(r, 30));
      return { ok: true } as const;
    };
    const r = await prosesOutbox({ now, sender: lambat, anggaranMs: 10 });
    expect(r.diproses).toBe(1);
    expect(r.ditunda).toBe(2);
    const menunggu = demoNotifikasi().outbox.filter((o) => o.status === "menunggu");
    expect(menunggu).toHaveLength(2);
    for (const o of menunggu) expect(o.nextAttempt.getTime()).toBeLessThanOrEqual(now.getTime());
  });
});

describe("Cadangan Data", () => {
  it("ZIP berisi README, ringkasan, CSV ber-BOM dan JSON per tabel, tanpa rahasia", async () => {
    const hasil = await buatCadangan(admin, new Date("2026-12-27T03:00:00Z"));
    expect(hasil.nama).toBe("cadangan-pramuka-ipb-2026-12-27-demo.zip");
    const isi = bacaZip(hasil.zip);
    const nama = [...isi.keys()];
    expect(nama).toEqual(expect.arrayContaining(["README.txt", "ringkasan.json", "berkas-storage.csv", "csv/organisasi-akun.csv", "json/organisasi-akun.json", "csv/anggota-anggota.csv"]));
    expect(nama.filter((n) => n.startsWith("csv/")).length).toBe(nama.filter((n) => n.startsWith("json/")).length);
    expect(hasil.jumlahTabel).toBeGreaterThan(10);

    // ignoreBOM: pertahankan BOM agar terlihat (TextDecoder bawaan membuangnya).
    const dec = new TextDecoder("utf-8", { ignoreBOM: true });
    const akunCsv = dec.decode(isi.get("csv/organisasi-akun.csv"));
    expect([...isi.get("csv/organisasi-akun.csv")!.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(akunCsv.startsWith("\uFEFF")).toBe(true);
    expect(akunCsv).toContain("admin@demo.racana-ipb.id");
    const akun = JSON.parse(dec.decode(isi.get("json/organisasi-akun.json"))) as Record<string, unknown>[];
    expect(akun.length).toBeGreaterThan(5);

    for (const [n, data] of isi) {
      const teks = dec.decode(data);
      expect(teks, n).not.toContain(DEMO_PASSWORD);
      expect(teks, n).not.toMatch(/"(password|passwordHash|token|nonce|secret)"\s*:/i);
      if (n.endsWith(".json") && n !== "ringkasan.json") {
        const baris = JSON.parse(teks) as Record<string, unknown>[];
        for (const r of baris) for (const k of Object.keys(r)) expect(kolomRahasia(k), `${n}: ${k}`).toBe(false);
      }
      if (n.endsWith(".csv")) {
        const kepala = teks.replace(/^\uFEFF/, "").split("\r\n")[0]!.split(",");
        for (const k of kepala) expect(kolomRahasia(k), `${n}: ${k}`).toBe(false);
      }
    }
    expect(dec.decode(isi.get("README.txt"))).toMatch(/Kata sandi akun/);
  });

  it("mencatat waktu unduh di Status Sistem dan hanya Admin_Sistem yang boleh", async () => {
    await expect(buatCadangan(sekretaris)).rejects.toBeInstanceOf(ForbiddenError);
    expect((await ambilStatusSistem(admin)).cadangan.catatan).toBeNull();
    await buatCadangan(admin);
    const status = await ambilStatusSistem(admin);
    expect(status.cadangan.catatan).toMatchObject({ olehNama: admin.nama });
    expect(status.cadangan.tingkat).toBe("baik");
  });
});

describe("situs demonstrasi publik", () => {
  it("ALLOW_DEMO_MODE=true: robots menolak semua, halaman publik noindex, /daftar keluar dari sitemap", async () => {
    vi.stubEnv("ALLOW_DEMO_MODE", "true");
    expect(modeDemoPublik()).toBe(true);
    const r = robots();
    const aturan = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    expect(aturan.disallow).toContain("/");
    expect(r.sitemap).toBeUndefined();
    expect(metadataPublik().robots).toMatchObject({ index: false, follow: false });
    const peta = await sitemap();
    expect(peta.some((p) => p.url.endsWith("/daftar"))).toBe(false);
    expect(peta.some((p) => p.url.endsWith("/tentang"))).toBe(true);
  });

  it("tanpa izin demo: perilaku biasa tidak berubah", async () => {
    vi.stubEnv("ALLOW_DEMO_MODE", "");
    expect(modeDemoPublik()).toBe(false);
    const r = robots();
    const aturan = Array.isArray(r.rules) ? r.rules[0]! : r.rules;
    expect(aturan.allow).toBe("/");
    expect(aturan.disallow).not.toContain("/");
    expect(metadataPublik()).toEqual({});
    expect((await sitemap()).some((p) => p.url.endsWith("/daftar"))).toBe(true);
  });

  it("mode sungguhan (Supabase) tidak pernah dianggap situs demo", () => {
    vi.stubEnv("ALLOW_DEMO_MODE", "true");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://contoh.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    expect(modeDemoPublik()).toBe(false);
  });
});
