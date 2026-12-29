/**
 * Aturan murni Status Sistem: ambang lampu job (26 jam / 1 jam), pengingat cadangan 30 hari, validasi EMAIL_FROM,
 * ringkasan langkah job, pengenalan pemicu, ZIP, dan jangkar panduan yang harus ada di docs/PANDUAN-PENGELOLA.md.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { alamatEmailFrom, konfigurasiEmail } from "@/lib/notif/email";
import { emailBelumDiatur, langkahOutbox, PESAN_EMAIL_BELUM_DIATUR } from "@/lib/notif/outbox";
import type { PenyediaEmail } from "@/lib/notif/types";
import { ringkasLangkah } from "@/lib/services/sistem";
import { slugJudul, uraiMarkdown } from "@/lib/services/sistem/panduan";
import {
  BATAS_HARIAN_MS,
  BATAS_TICK_MS,
  type CatatanJob,
  lamaWaktu,
  nilaiCadangan,
  nilaiEmail,
  nilaiJobHarian,
  nilaiJobTick,
  nilaiMode,
  nilaiOutbox,
  nilaiStorage,
  PANDUAN,
  ringkasTingkat,
  sumberPemicu,
  uraianEmailUji,
  uraianPenyedia,
} from "@/lib/services/sistem/types";
import { bacaZip, buatZip, crc32 } from "@/lib/services/sistem/zip";

const NOW = new Date("2026-12-27T03:00:00Z");
const lalu = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const job = (mulaiMsLalu: number, over: Partial<CatatanJob> = {}): CatatanJob => ({
  mulai: lalu(mulaiMsLalu),
  selesai: lalu(mulaiMsLalu - 1000),
  durasiMs: 1000,
  hasil: "berhasil",
  ringkasan: "Antrean kosong",
  galat: null,
  sumber: "Vercel Cron",
  terakhirBerhasil: lalu(mulaiMsLalu - 1000),
  ...over,
});

afterEach(() => vi.unstubAllEnvs());

describe("lampu tugas terjadwal", () => {
  const db = { dataMode: "db" as const, rahasiaTerisi: true };

  it("tugas harian: hijau sampai 26 jam, merah setelahnya", () => {
    expect(nilaiJobHarian(db, job(BATAS_HARIAN_MS - 60_000), NOW).tingkat).toBe("baik");
    const telat = nilaiJobHarian(db, job(BATAS_HARIAN_MS + 60_000), NOW);
    expect(telat.tingkat).toBe("masalah");
    expect(telat.ringkasan).toMatch(/26 jam lalu/);
    expect(telat.panduan).toBe(PANDUAN.cronTidakJalan);
  });

  it("tugas harian tanpa CRON_SECRET di mode db langsung merah dengan langkah perbaikan", () => {
    const p = nilaiJobHarian({ dataMode: "db", rahasiaTerisi: false }, undefined, NOW);
    expect(p.tingkat).toBe("masalah");
    expect(p.tindakan).toMatch(/CRON_SECRET/);
  });

  it("pemicu 15 menit: belum dipasang = kuning; lebih dari 1 jam = merah; terbaru = hijau", () => {
    expect(nilaiJobTick(db, undefined, NOW).tingkat).toBe("perhatian");
    expect(nilaiJobTick(db, job(BATAS_TICK_MS + 60_000), NOW).tingkat).toBe("masalah");
    expect(nilaiJobTick(db, job(10 * 60_000), NOW).tingkat).toBe("baik");
  });

  it("hasil gagal atau sebagian gagal tidak dianggap hijau", () => {
    expect(nilaiJobHarian(db, job(60_000, { hasil: "gagal", galat: "x" }), NOW).tingkat).toBe("masalah");
    expect(nilaiJobHarian(db, job(60_000, { hasil: "sebagian_gagal", galat: "x" }), NOW).tingkat).toBe("perhatian");
  });

  it("mode demo hanya memberi keterangan (abu-abu), bukan alarm", () => {
    const demo = { dataMode: "demo" as const, rahasiaTerisi: false };
    expect(nilaiJobHarian(demo, undefined, NOW).tingkat).toBe("info");
    expect(nilaiJobTick(demo, job(BATAS_TICK_MS * 3), NOW).tingkat).toBe("info");
  });
});

describe("cadangan, mode, email, antrean, storage", () => {
  it("cadangan lebih dari 30 hari = kuning; belum pernah = kuning di mode db", () => {
    expect(nilaiCadangan("db", { waktu: lalu(31 * 86_400_000), olehNama: "Admin", jumlahTabel: 1, jumlahBaris: 1, ukuranByte: 1 }, NOW).tingkat).toBe("perhatian");
    expect(nilaiCadangan("db", { waktu: lalu(3 * 86_400_000), olehNama: "Admin", jumlahTabel: 1, jumlahBaris: 1, ukuranByte: 1 }, NOW).tingkat).toBe("baik");
    expect(nilaiCadangan("db", undefined, NOW).tingkat).toBe("perhatian");
  });

  it("mode demo yang dibuka untuk umum diberi lampu merah dan tautan panduan", () => {
    const p = nilaiMode({ dataMode: "demo", authMode: "demo", demoPublik: true });
    expect(p.tingkat).toBe("masalah");
    expect(p.panduan).toBe(PANDUAN.modeDemo);
    expect(nilaiMode({ dataMode: "db", authMode: "supabase", demoPublik: false }).tingkat).toBe("baik");
  });

  it("email tanpa kunci: merah di mode db, keterangan di mode demo; pengirim bawaan = kuning", () => {
    const dasar = { kunciTerisi: false, penyedia: [] as PenyediaEmail[], pengirim: "x@y.id", pengirimBawaan: false, pengirimValid: true };
    const aktif = { ...dasar, kunciTerisi: true, penyedia: ["brevo", "resend"] as PenyediaEmail[] };
    const kosong = nilaiEmail({ ...dasar, dataMode: "db" }, undefined);
    expect(kosong.tingkat).toBe("masalah");
    expect(kosong.ringkasan).toMatch(/BREVO_API_KEY dan RESEND_API_KEY kosong/);
    expect(kosong.tindakan).toMatch(/BREVO_API_KEY, RESEND_API_KEY, dan EMAIL_FROM/);
    expect(nilaiEmail({ ...dasar, dataMode: "demo" }, undefined).tingkat).toBe("info");
    expect(nilaiEmail({ ...aktif, pengirimBawaan: true, dataMode: "db" }, undefined).tingkat).toBe("perhatian");
    const baik = nilaiEmail({ ...aktif, dataMode: "db" }, undefined);
    expect(baik.tingkat).toBe("baik");
    expect(baik.ringkasan).toMatch(/^Email dikirim lewat Brevo \(utama\), Resend \(cadangan\) dari x@y\.id\./);
    expect(nilaiEmail({ ...aktif, penyedia: ["resend"], dataMode: "db" }, undefined).ringkasan).toMatch(/^Email dikirim lewat Resend dari/);
  });

  it("email uji lewat cadangan = kuning 'Memakai cadangan' dengan galat Brevo dan tautan panduan", () => {
    const k = { kunciTerisi: true, penyedia: ["brevo", "resend"] as PenyediaEmail[], pengirim: "x@y.id", pengirimBawaan: false, pengirimValid: true, dataMode: "db" as const };
    const uji = { waktu: NOW.toISOString(), ke: "admin@pramukaipb.or.id", ok: true };
    const cadangan = nilaiEmail(k, { ...uji, pesan: "Terkirim lewat Resend (cadangan) karena Brevo gagal.", penyedia: "resend", galatUtama: "Brevo: Key not found (HTTP 401)" });
    expect(cadangan).toMatchObject({ tingkat: "perhatian", label: "Memakai cadangan", panduan: PANDUAN.layananEmail });
    expect(cadangan.ringkasan).toMatch(/terkirim lewat Resend \(cadangan, 100 email per hari\) karena Brevo gagal: Key not found \(HTTP 401\)$/);
    expect(nilaiEmail(k, { ...uji, pesan: "Terkirim lewat Brevo.", penyedia: "brevo" }).tingkat).toBe("baik");
    // Catatan email uji lama (sebelum ada Brevo) tetap terbaca.
    expect(nilaiEmail(k, { ...uji, pesan: "Terkirim ke Resend." }).tingkat).toBe("baik");
  });

  it("teks Status Sistem untuk layanan email dan email uji", () => {
    expect(uraianPenyedia([])).toBe("belum diatur");
    expect(uraianPenyedia(["brevo", "resend"])).toBe("Brevo (utama), Resend (cadangan)");
    expect(uraianPenyedia(["brevo"])).toBe("Brevo (tanpa cadangan)");
    expect(uraianPenyedia(["resend"])).toBe("Resend");
    const uji = { waktu: NOW.toISOString(), ke: "a@b.id", pesan: "x" };
    expect(uraianEmailUji({ ...uji, ok: true, penyedia: "brevo" })).toBe("terkirim lewat Brevo");
    expect(uraianEmailUji({ ...uji, ok: true, penyedia: "resend", galatUtama: "Brevo: x" })).toBe("terkirim lewat Resend (cadangan, karena Brevo gagal)");
    expect(uraianEmailUji({ ...uji, ok: true })).toBe("terkirim");
    expect(uraianEmailUji({ ...uji, ok: false, pesan: "Brevo: Key not found (HTTP 401)" })).toBe("Brevo: Key not found (HTTP 401)");
  });

  it("antrean: gagal = merah; tertahan > 2 jam = kuning", () => {
    expect(nilaiOutbox({ gagal: 2, tidakDikirim: 0, menunggu: 0, menungguTertua: null, emailSiap: true }, NOW).tingkat).toBe("masalah");
    expect(nilaiOutbox({ gagal: 0, tidakDikirim: 0, menunggu: 3, menungguTertua: new Date(NOW.getTime() - 3 * 3_600_000), emailSiap: true }, NOW).tingkat).toBe("perhatian");
    expect(nilaiOutbox({ gagal: 0, tidakDikirim: 0, menunggu: 0, menungguTertua: null, emailSiap: true }, NOW).tingkat).toBe("baik");
  });

  it("storage dibanding kuota 1 GB", () => {
    const gb = 1024 ** 3;
    expect(nilaiStorage("db", { ok: true, bucket: [{ bucket: "desain", jumlah: 10, byte: 0.5 * gb }] }).tingkat).toBe("baik");
    expect(nilaiStorage("db", { ok: true, bucket: [{ bucket: "desain", jumlah: 10, byte: 0.75 * gb }] }).tingkat).toBe("perhatian");
    expect(nilaiStorage("db", { ok: true, bucket: [{ bucket: "desain", jumlah: 10, byte: 0.95 * gb }] }).tingkat).toBe("masalah");
    expect(nilaiStorage("db", { ok: false, galat: "izin" }).tingkat).toBe("perhatian");
  });

  it("ringkasan memilih tingkat terparah", () => {
    expect(ringkasTingkat([{ tingkat: "baik", label: "", ringkasan: "" }, { tingkat: "perhatian", label: "", ringkasan: "" }]).tingkat).toBe("perhatian");
    expect(ringkasTingkat([{ tingkat: "info", label: "", ringkasan: "" }]).tingkat).toBe("baik");
  });

  it("lamaWaktu dalam bahasa awam", () => {
    expect(lamaWaktu(30_000)).toBe("kurang dari 1 menit");
    expect(lamaWaktu(5 * 60_000)).toBe("5 menit");
    expect(lamaWaktu(27 * 3_600_000)).toBe("27 jam");
    expect(lamaWaktu(3 * 86_400_000)).toBe("3 hari");
  });
});

describe("EMAIL_FROM dan status email jujur", () => {
  it("menerima alamat polos dan bernama, menolak format salah", () => {
    expect(alamatEmailFrom("notifikasi@pramuka.ipb.ac.id")).toBe("notifikasi@pramuka.ipb.ac.id");
    expect(alamatEmailFrom("Pramuka IPB <notifikasi@pramuka.ipb.ac.id>")).toBe("notifikasi@pramuka.ipb.ac.id");
    for (const salah of ["", "Pramuka IPB", "notifikasi@", "<a@b.id>", "a b@c.id", "Nama <a@b>", "Nama <a@b.id"]) expect(alamatEmailFrom(salah), salah).toBeNull();
  });

  it("konfigurasiEmail: tanpa kunci tidak siap; EMAIL_FROM kosong memakai pengirim bawaan", () => {
    vi.stubEnv("BREVO_API_KEY", "");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("EMAIL_FROM", "");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: false, penyedia: [], pengirimBawaan: true, pengirimValid: true, siap: false });
    vi.stubEnv("RESEND_API_KEY", "re_uji");
    vi.stubEnv("EMAIL_FROM", "bukan email");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["resend"], pengirimBawaan: false, pengirimValid: false, siap: false });
    vi.stubEnv("EMAIL_FROM", "Pramuka IPB <a@pramuka.id>");
    expect(konfigurasiEmail().siap).toBe(true);
    vi.stubEnv("BREVO_API_KEY", "xkeysib-uji");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["brevo", "resend"], siap: true });
    vi.stubEnv("RESEND_API_KEY", "");
    expect(konfigurasiEmail()).toMatchObject({ kunciTerisi: true, penyedia: ["brevo"], siap: true });
  });

  it("kegagalan permanen langsung berstatus gagal tanpa percobaan ulang", () => {
    const next = langkahOutbox({ retryCount: 0, status: "menunggu", nextAttempt: NOW, errorTerakhir: null }, { ok: false, error: `${PESAN_EMAIL_BELUM_DIATUR} (RESEND_API_KEY kosong)`, permanen: true }, NOW);
    expect(next).toMatchObject({ status: "gagal", retryCount: 0, gagalAkhir: true });
    expect(emailBelumDiatur(next.errorTerakhir)).toBe(true);
    expect(emailBelumDiatur("Domain belum diverifikasi")).toBe(false);
  });
});

describe("ringkasan job dan pemicu", () => {
  it("meringkas langkah dan menandai sebagian gagal", () => {
    const r = ringkasLangkah([
      { langkah: "tagihan_iuran_bulanan", status: "selesai" },
      { langkah: "rekalkulasi_keaktifan", status: "gagal", detail: "timeout" },
      { langkah: "proses_outbox", status: "selesai", detail: { diproses: 3, terkirim: 2, dijadwalkanUlang: 1, gagal: 0 } },
    ]);
    expect(r.hasil).toBe("sebagian_gagal");
    expect(r.galat).toBe("rekalkulasi_keaktifan: timeout");
    expect(r.ringkasan).toMatch(/1 langkah selesai, 3 antrean diproses/);
    expect(ringkasLangkah([{ langkah: "proses_outbox", status: "selesai", detail: { diproses: 0 } }])).toMatchObject({ hasil: "berhasil", ringkasan: "Antrean kosong" });
  });

  it("mengenali Vercel Cron, GitHub Actions, dan cron-job.org dari User-Agent", () => {
    expect(sumberPemicu("vercel-cron/1.0")).toBe("Vercel Cron");
    expect(sumberPemicu("pramuka-ipb-cron (GitHub Actions)")).toBe("GitHub Actions");
    expect(sumberPemicu("Mozilla/5.0 (compatible; cron-job.org; http://cron-job.org/abuse/)")).toBe("cron-job.org");
    expect(sumberPemicu(null)).toBeNull();
  });
});

describe("ZIP", () => {
  it("membaca kembali isi dan nama UTF-8 yang ditulis", () => {
    const zip = buatZip([
      { nama: "README.txt", isi: "Halo\r\n" },
      { nama: "csv/anggota.csv", isi: "\uFEFFnama\r\nCitra Anindya\r\n".repeat(50) },
      { nama: "json/ñame.json", isi: new Uint8Array([1, 2, 3]) },
    ]);
    const isi = bacaZip(zip);
    expect([...isi.keys()]).toEqual(["README.txt", "csv/anggota.csv", "json/ñame.json"]);
    expect(new TextDecoder().decode(isi.get("README.txt"))).toBe("Halo\r\n");
    expect([...isi.get("json/ñame.json")!]).toEqual([1, 2, 3]);
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

describe("panduan pengelola", () => {
  const md = readFileSync(path.join(process.cwd(), "docs", "PANDUAN-PENGELOLA.md"), "utf8");
  const blok = uraiMarkdown(md);
  const id = new Set(blok.flatMap((b) => (b.t === "judul" ? [b.id] : [])));

  it("setiap jangkar yang dipakai Status Sistem ada di docs/PANDUAN-PENGELOLA.md", () => {
    for (const anchor of Object.values(PANDUAN)) expect(id.has(anchor), anchor).toBe(true);
  });

  it("tautan internal (#...) di panduan menunjuk ke judul yang ada", () => {
    const tautan = [...md.matchAll(/\]\(#([^)]+)\)/g)].map((m) => m[1]!);
    expect(tautan.length).toBeGreaterThan(5);
    for (const t of tautan) expect(id.has(t), t).toBe(true);
  });

  it("slug judul mengikuti gaya GitHub", () => {
    expect(slugJudul("Pemicu 15 menit untuk pengingat dan email")).toBe("pemicu-15-menit-untuk-pengingat-dan-email");
    expect(slugJudul("Pilihan A cron-job.org tanpa kode")).toBe("pilihan-a-cron-joborg-tanpa-kode");
  });

  it("mengurai tabel, daftar bernomor, dan blok kode", () => {
    expect(blok.some((b) => b.t === "tabel" && b.kepala.length >= 3)).toBe(true);
    expect(blok.some((b) => b.t === "daftar" && b.urut && b.butir.length >= 5)).toBe(true);
    expect(blok.some((b) => b.t === "kode" && b.v.includes("peran_assignment"))).toBe(true);
  });
});
