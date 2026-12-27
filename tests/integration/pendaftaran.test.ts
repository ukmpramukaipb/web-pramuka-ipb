/**
 * Integrasi pendaftaran Tamu Racana pada mode demo (tugas 20.2, Req 29): pendaftaran valid tersimpan berstatus Pendaftar
 * dan memicu email konfirmasi, NIM ganda ditolak, masa pendaftaran tertutup menolak, honeypot dan batas laju melindungi
 * endpoint publik, dan pelantikan membuat akun Anggota berjenjang Tamu Racana. Tanpa basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { resetBatasLaju } from "@/lib/rate-limit";
import { daftarPendaftar, aturPendaftaran, BATAS_PENDAFTARAN, catatPelantikanTamu, daftarTamu } from "@/lib/services/anggota/pendaftaran";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError } from "@/lib/services/errors";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { strukturPublik } from "@/lib/services/publik";
import { hariIni } from "@/lib/services/organisasi/types";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const IP = { ip: "203.0.113.7" };

const form = (over: Record<string, string> = {}) => ({
  nama: "Rani Wulandari",
  nim: "g6402512345",
  fakultas: "Pertanian",
  angkatan: "2025",
  jenisKelamin: "P",
  kontak: "0812 3456 7890",
  email: "rani@apps.ipb.ac.id",
  motivasi: "Ingin belajar mandiri dan berorganisasi di kepanduan.",
  situs: "",
  ...over,
});

beforeEach(() => {
  resetDemoStore();
  resetBatasLaju();
});

describe("pendaftaran Tamu Racana (Req 29.1, 29.2)", () => {
  it("menyimpan Pendaftar berjenjang Tamu, racana mengikuti jenis kelamin, dan mengirim email konfirmasi", async () => {
    const hasil = await daftarTamu(form(), IP);
    // Tanpa RESEND_API_KEY email tidak benar-benar dikirim (dilaporkan jujur), tetapi isinya tetap dicatat.
    expect(hasil.emailTerkirim).toBe(false);
    const [rec] = await anggotaRepo().findByNims(["G6402512345"]);
    expect(rec).toMatchObject({ status: "pendaftar", jenjang: "tamu", racana: "ipk", nim: "G6402512345", motivasi: expect.stringContaining("belajar mandiri"), userId: null });
    expect(demoNotifikasi().emailTerkirim.some((e) => e.ke === "rani@apps.ipb.ac.id")).toBe(true);

    const putra = await daftarTamu(form({ nim: "G6402512346", jenisKelamin: "L", email: "budi@apps.ipb.ac.id" }), IP);
    expect(putra.nama).toBe("Rani Wulandari");
    expect((await anggotaRepo().findByNims(["G6402512346"]))[0]?.racana).toBe("stk");
  });

  it("menolak masukan tidak valid dengan galat per kolom", async () => {
    const galat = await daftarTamu(form({ nim: "123", email: "bukan-email", motivasi: "pendek" }), IP).catch((e) => e);
    expect(galat).toBeInstanceOf(InputTidakValidError);
    expect(Object.keys((galat as InputTidakValidError).fieldErrors).sort()).toEqual(["email", "motivasi", "nim"]);
  });
});

describe("NIM ganda (Req 29.3)", () => {
  it("menolak NIM yang sudah menjadi Pendaftar", async () => {
    await daftarTamu(form(), IP);
    const galat = await daftarTamu(form({ email: "lain@apps.ipb.ac.id" }), IP).catch((e) => e);
    expect(galat).toBeInstanceOf(AksiDitolakError);
    expect((galat as AksiDitolakError).field).toBe("nim");
    expect((galat as AksiDitolakError).message).toMatch(/NIM ini sudah terdaftar/);
  });

  it("menolak NIM yang sudah menjadi Anggota", async () => {
    const anggota = (await anggotaRepo().listAll({ status: ["aktif"] })).find((a) => a.nim);
    const galat = await daftarTamu(form({ nim: anggota!.nim!.toLowerCase() }), IP).catch((e) => e);
    expect(galat).toBeInstanceOf(AksiDitolakError);
  });
});

describe("masa pendaftaran ditutup (Req 29.5)", () => {
  it("menolak formulir dan tidak menyimpan apa pun", async () => {
    await aturPendaftaran(sekretaris, { buka: "false" });
    await expect(daftarTamu(form(), IP)).rejects.toThrow(/ditutup/);
    expect(await anggotaRepo().findByNims(["G6402512345"])).toHaveLength(0);
    await aturPendaftaran(sekretaris, { buka: "true" });
    await expect(daftarTamu(form(), IP)).resolves.toBeDefined();
  });

  it("Anggota biasa tidak boleh membuka atau menutup pendaftaran", async () => {
    await expect(aturPendaftaran(citra, { buka: "false" })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await organisasiRepo().pengaturan()).pendaftaranDibuka).toBe(true);
  });
});

describe("perlindungan penyalahgunaan", () => {
  it("honeypot terisi: pura-pura berhasil tanpa menyimpan atau mengirim email", async () => {
    const hasil = await daftarTamu(form({ situs: "https://spam.example" }), IP);
    expect(hasil.emailTerkirim).toBe(false);
    expect(await anggotaRepo().findByNims(["G6402512345"])).toHaveLength(0);
    expect(demoNotifikasi().emailTerkirim.some((e) => e.ke === "rani@apps.ipb.ac.id")).toBe(false);
  });

  it("membatasi percobaan per alamat IP, alamat lain tidak terpengaruh", async () => {
    for (let i = 0; i < BATAS_PENDAFTARAN.maks; i++) await daftarTamu(form({ nim: `G64025000${i}1`, email: `u${i}@apps.ipb.ac.id` }), IP);
    await expect(daftarTamu(form({ nim: "G6402599999" }), IP)).rejects.toThrow(/Terlalu banyak percobaan/);
    await expect(daftarTamu(form({ nim: "G6402599999" }), { ip: "198.51.100.9" })).resolves.toBeDefined();
  });
});

describe("pelantikan Tamu Racana (Req 29.4)", () => {
  it("Sekretaris melantik Pendaftar: Anggota aktif Tamu, akun dan Peran Anggota terbentuk, undangan terkirim", async () => {
    await daftarTamu(form(), IP);
    const [pendaftar] = (await daftarPendaftar(sekretaris)).pendaftar.filter((p) => p.nim === "G6402512345");
    const hasil = await catatPelantikanTamu(sekretaris, { anggotaId: pendaftar!.id, tanggal: hariIni() });
    // Mode demo tanpa RESEND_API_KEY: undangan tidak dikirim (jujur), isinya dicatat di log demo.
    expect(hasil.undanganTerkirim).toBe(false);

    const setelah = await anggotaRepo().get(pendaftar!.id);
    expect(setelah).toMatchObject({ status: "aktif", jenjang: "tamu", tglPelantikanTamu: hariIni() });
    expect(setelah!.userId).toBeTruthy();
    const akun = await organisasiRepo().findAkunByEmail("rani@apps.ipb.ac.id");
    expect(akun?.id).toBe(setelah!.userId);
    const peran = await organisasiRepo().listPeran(akun!.id);
    expect(peran.map((p) => p.role)).toEqual(["Anggota"]);
    expect(demoNotifikasi().emailTerkirim.some((e) => e.ke === "rani@apps.ipb.ac.id" && /undangan akun/i.test(e.subjek))).toBe(true);
    // Tidak dapat dilantik dua kali.
    await expect(catatPelantikanTamu(sekretaris, { anggotaId: pendaftar!.id, tanggal: hariIni() })).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("Anggota biasa tidak boleh melantik", async () => {
    await daftarTamu(form(), IP);
    const [pendaftar] = (await daftarPendaftar(sekretaris)).pendaftar;
    await expect(catatPelantikanTamu(citra, { anggotaId: pendaftar!.id, tanggal: hariIni() })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("struktur organisasi publik (Req 28.3, 28.6)", () => {
  it("memuat nama dan jabatan Periode berjalan tanpa NIM, kontak, atau email", async () => {
    const s = await strukturPublik();
    expect(s.periode).toBeTruthy();
    expect(s.inti.map((o) => o.jabatan)).toContain("Ketua Dewan Racana");
    const json = JSON.stringify(s);
    expect(json).not.toMatch(/@|"nim"|"kontak"|"email"/i);
    for (const o of [...s.pembina, ...s.inti, ...s.bidang.flatMap((b) => b.kepala)]) expect(Object.keys(o).sort()).toEqual(["jabatan", "nama"]);
  });
});
