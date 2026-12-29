/**
 * Integrasi akun Anggota pada mode demo: buat akun satu per satu dan massal (yang sudah punya akun
 * dilewati), penautan akun lama, "Tambah pengguna" tiga cara, Kepala Bidang satu tindakan, hak Admin
 * atas halaman Pendaftar, jadwal pendaftaran, serta tombol kirim ulang undangan dan atur ulang sandi.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { resetBatasLaju } from "@/lib/rate-limit";
import { buatAkunAnggota, buatAkunMassal, pratinjauAkunMassal } from "@/lib/services/anggota/akun";
import { aturJadwalPendaftaran, aturPendaftaran, daftarPendaftar } from "@/lib/services/anggota/pendaftaran";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError } from "@/lib/services/errors";
import { beriPeran, cabutPeran, daftarPengguna, kirimAturUlangSandi, kirimUlangUndanganAkun, tambahPengguna, ubahBidang, ubahStatusAkun } from "@/lib/services/organisasi";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { hariIni, peranBerlaku } from "@/lib/services/organisasi/types";
import { strukturPublik } from "@/lib/services/publik";
import { tambahPenggunaSchema } from "@/lib/validation/akun";
import { PESAN } from "@/lib/validation/anggota";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const admin = sesi("admin@demo.racana-ipb.id");
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");

async function tanpaAkun(n: number) {
  return (await anggotaRepo().listAll({ status: ["aktif"] })).filter((a) => !a.userId).slice(0, n);
}
const peranAktif = async (userId: string) => (await organisasiRepo().listPeran(userId)).filter((p) => peranBerlaku(p, hariIni())).map((p) => p.role);

// Data demo diisi ulang setiap uji; beri waktu lebih saat mesin sibuk.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  resetDemoStore();
  resetBatasLaju();
});

describe("buat akun untuk Anggota", () => {
  it("satu Anggota: akun tertaut, Peran Anggota otomatis, nama tersimpan", async () => {
    const [a] = await tanpaAkun(1);
    const r = await buatAkunAnggota(sekretaris, { anggotaId: a!.id, email: "" });
    expect(r).toMatchObject({ jenis: "dibuat", jalur: "demo", email: a!.email });
    const setelah = await anggotaRepo().get(a!.id);
    expect(setelah?.userId).toBe(r.userId);
    expect(await peranAktif(r.userId)).toEqual(["Anggota"]);
    expect((await organisasiRepo().getAkun(r.userId))?.nama).toBe(a!.nama);
    await expect(buatAkunAnggota(sekretaris, { anggotaId: a!.id, email: "" })).rejects.toThrow(/sudah punya akun/);
  });

  it("meminta email bila buku induk belum punya, lalu menyimpannya", async () => {
    const [a] = await tanpaAkun(1);
    await anggotaRepo().update(a!.id, { email: null });
    await expect(buatAkunAnggota(sekretaris, { anggotaId: a!.id, email: "" })).rejects.toMatchObject({ field: "email" });
    await buatAkunAnggota(sekretaris, { anggotaId: a!.id, email: "Baru.Sekali@Apps.IPB.ac.id" });
    expect((await anggotaRepo().get(a!.id))?.email).toBe("baru.sekali@apps.ipb.ac.id");
  });

  it("Anggota biasa tidak boleh membuat akun", async () => {
    const [a] = await tanpaAkun(1);
    await expect(buatAkunAnggota(citra, { anggotaId: a!.id, email: "" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("akun lama dengan email yang sama ditautkan, bukan dibuat ulang", async () => {
    const [a] = await tanpaAkun(1);
    await tambahPengguna(admin, { jenis: "luar", nama: a!.nama, email: a!.email! });
    const jumlahAkun = (await organisasiRepo().listAkun()).length;
    const pratinjau = await pratinjauAkunMassal(admin);
    expect(pratinjau.calon.find((c) => c.id === a!.id)?.keadaan).toBe("tautkan");
    const r = await buatAkunAnggota(admin, { anggotaId: a!.id, email: "" });
    expect(r.jenis).toBe("ditautkan");
    expect((await organisasiRepo().listAkun()).length).toBe(jumlahAkun);
    expect(await peranAktif(r.userId)).toEqual(["Anggota"]);
  });
});

describe("buat akun massal", () => {
  it("pratinjau hanya memuat yang belum punya akun", async () => {
    const p = await pratinjauAkunMassal(sekretaris);
    expect(p.calon.length).toBeGreaterThan(0);
    expect(p.sudahPunya).toBeGreaterThan(0);
    const semua = await anggotaRepo().listAll({ status: ["aktif", "nonaktif"] });
    for (const c of p.calon) expect(semua.find((a) => a.id === c.id)?.userId).toBeNull();
  });

  it("melewati anggota yang sudah punya akun dan membuat sisanya", async () => {
    const calon = await tanpaAkun(3);
    const sudah = citra.anggotaId!;
    const akunSebelum = (await organisasiRepo().listAkun()).length;
    const r = await buatAkunMassal(sekretaris, { pilih: [sudah, ...calon.map((c) => c.id)].join(",") });
    expect(r.dilewati).toEqual([{ nama: "Citra Anindya", alasan: "Sudah punya akun" }]);
    expect(r.dibuat.map((d) => d.nama).sort()).toEqual(calon.map((c) => c.nama).sort());
    expect((await organisasiRepo().listAkun()).length).toBe(akunSebelum + 3);
    for (const c of calon) expect((await anggotaRepo().get(c.id))?.userId).toBeTruthy();
    // Dijalankan lagi: semuanya sudah punya akun.
    const ulang = await buatAkunMassal(sekretaris, { pilih: calon.map((c) => c.id).join(",") });
    expect(ulang.dibuat).toEqual([]);
    expect(ulang.dilewati.every((d) => d.alasan === "Sudah punya akun")).toBe(true);
  });

  it("memakai email yang diketik untuk anggota tanpa email dan melewati email yang tidak valid", async () => {
    const [a, b] = await tanpaAkun(2);
    await anggotaRepo().update(a!.id, { email: null });
    await anggotaRepo().update(b!.id, { email: null });
    const r = await buatAkunMassal(admin, { pilih: `${a!.id},${b!.id}`, [`email_${a!.id}`]: "satu@apps.ipb.ac.id", [`email_${b!.id}`]: "bukan-email" });
    expect(r.dibuat.map((d) => d.email)).toEqual(["satu@apps.ipb.ac.id"]);
    expect(r.dilewati).toEqual([{ nama: b!.nama, alasan: `Email ${b!.nama} tidak valid.` }]);
  });
});

describe("Tambah pengguna (Admin)", () => {
  it("Anggota baru: tercatat di buku induk dan berPeran Anggota", async () => {
    const r = await tambahPengguna(admin, { jenis: "baru", nama: "Gilang Mahardika", email: "gilang@apps.ipb.ac.id", jenisKelamin: "L", jenjang: "tamu" });
    expect(r).toMatchObject({ anggota: true, jenis: "dibuat", demo: true });
    const akun = await organisasiRepo().findAkunByEmail("gilang@apps.ipb.ac.id");
    const profil = await anggotaRepo().findByUserId(akun!.id);
    expect(profil).toMatchObject({ nama: "Gilang Mahardika", racana: "stk", status: "aktif", jenjang: "tamu" });
    expect(await peranAktif(akun!.id)).toEqual(["Anggota"]);
  });

  it("Bukan anggota: akun tanpa Peran, nama yang diketik tetap dipakai", async () => {
    await tambahPengguna(admin, { jenis: "luar", nama: "Ibu Pembina Baru", email: "pembina.baru@apps.ipb.ac.id" });
    const akun = await organisasiRepo().findAkunByEmail("pembina.baru@apps.ipb.ac.id");
    expect(akun?.nama).toBe("Ibu Pembina Baru");
    expect(await peranAktif(akun!.id)).toEqual([]);
    await expect(tambahPengguna(admin, { jenis: "luar", nama: "Ganda", email: "pembina.baru@apps.ipb.ac.id" })).rejects.toThrow(/sudah dipakai/);
  });

  it("Anggota baru dengan NIM: NIM huruf besar tersimpan di buku induk", async () => {
    await tambahPengguna(admin, { jenis: "baru", nama: "Laras Puspita", nim: " g6401239999 ", email: "laras@apps.ipb.ac.id", jenisKelamin: "P", jenjang: "tamu" });
    const akun = await organisasiRepo().findAkunByEmail("laras@apps.ipb.ac.id");
    const profil = await anggotaRepo().findByUserId(akun!.id);
    expect(profil).toMatchObject({ nama: "Laras Puspita", nim: "G6401239999", racana: "ipk" });
  });

  it("Anggota baru dengan NIM yang sudah terdaftar ditolak sebelum apa pun disimpan", async () => {
    const citraNim = (await anggotaRepo().get(citra.anggotaId!))!.nim!;
    const jumlahAnggota = (await anggotaRepo().listAll({})).length;
    const jumlahAkun = (await organisasiRepo().listAkun()).length;
    const masukan = { jenis: "baru", nama: "NIM Ganda", nim: citraNim.toLowerCase(), email: "nim.ganda@apps.ipb.ac.id", jenisKelamin: "L", jenjang: "pandega" };
    const galat = await tambahPengguna(admin, masukan).catch((e: unknown) => e);
    expect(galat).toBeInstanceOf(AksiDitolakError);
    expect(galat).toMatchObject({ field: "nim", message: "NIM sudah terdaftar — gunakan NIM lain atau buka data anggota tersebut." });
    expect((await anggotaRepo().listAll({})).length).toBe(jumlahAnggota);
    expect((await organisasiRepo().listAkun()).length).toBe(jumlahAkun);
    expect(await organisasiRepo().findAkunByEmail("nim.ganda@apps.ipb.ac.id")).toBeNull();
  });

  it("skema Anggota baru: NIM kosong atau tidak dikirim jadi null, NIM salah format ditolak", () => {
    const dasar = { jenis: "baru", nama: "Gilang Mahardika", email: "gilang@apps.ipb.ac.id", jenisKelamin: "L", jenjang: "tamu" };
    expect(tambahPenggunaSchema.parse({ ...dasar, nim: "" })).toMatchObject({ nim: null });
    expect(tambahPenggunaSchema.parse({ ...dasar, nim: "   " })).toMatchObject({ nim: null });
    expect(tambahPenggunaSchema.parse(dasar)).toMatchObject({ nim: null });
    expect(tambahPenggunaSchema.parse({ ...dasar, nim: "g64190012" })).toMatchObject({ nim: "G64190012" });
    const salah = tambahPenggunaSchema.safeParse({ ...dasar, nim: "64190012" });
    expect(salah.success).toBe(false);
    expect(salah.error?.issues).toEqual([expect.objectContaining({ path: ["nim"], message: PESAN.nim })]);
    // Bukan anggota tidak punya kolom NIM.
    expect(tambahPenggunaSchema.parse({ jenis: "luar", nama: "Ibu Pembina", email: "pembina@apps.ipb.ac.id", nim: "X" })).not.toHaveProperty("nim");
  });

  it("Sekretaris tidak boleh memakai Tambah pengguna", async () => {
    await expect(tambahPengguna(sekretaris, { jenis: "luar", nama: "X Y", email: "xy@apps.ipb.ac.id" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("Kepala Bidang dalam satu tindakan", () => {
  it("memberi Peran Kepala Bidang ikut mengganti kepala di struktur, mencabutnya ikut mengosongkan", async () => {
    const { bidangAktif } = await daftarPengguna(admin);
    const ppm = bidangAktif.find((b) => b.label === "Pengabdian pada Masyarakat")!;
    const andika = findDemoUserByEmail("kabid.ppm@demo.racana-ipb.id")!;
    const citraAkun = findDemoUserByEmail("anggota@demo.racana-ipb.id")!;
    // Andika memegang PPM di Peran, tetapi struktur belum mencatatnya: setel dulu lewat halaman Bidang.
    await ubahBidang(admin, { id: ppm.value, nama: ppm.label, kepalaAnggotaId: andika.id });
    const r = await beriPeran(admin, { userId: citraAkun.id, role: "Kepala_Bidang", bidangId: ppm.value });
    expect(r.menggantikan).toBe("Andika Saputra");
    expect((await organisasiRepo().getBidang(ppm.value))?.kepalaAnggotaId).toBe(citraAkun.id);
    expect(await peranAktif(andika.id)).not.toContain("Kepala_Bidang");
    const s = await strukturPublik();
    expect(s.bidang.find((b) => b.nama === "Pengabdian pada Masyarakat")?.kepala.map((k) => k.nama)).toEqual(["Citra Anindya"]);

    await cabutPeran(admin, { peranId: r.peran.id });
    expect((await organisasiRepo().getBidang(ppm.value))?.kepalaAnggotaId).toBeNull();
  });
});

describe("Admin Sistem tidak pernah habis", () => {
  it("menolak menonaktifkan atau mencabut Admin Sistem terakhir", async () => {
    await expect(ubahStatusAkun(admin, { userId: admin.id, status: "nonaktif" })).rejects.toBeInstanceOf(AksiDitolakError);
    const peranAdmin = (await organisasiRepo().listPeran(admin.id)).find((p) => p.role === "Admin_Sistem")!;
    await expect(cabutPeran(admin, { peranId: peranAdmin.id })).rejects.toBeInstanceOf(AksiDitolakError);
  });
});

describe("kirim ulang undangan dan tautan atur ulang sandi", () => {
  it("mode demo: undangan tidak dikirim, tautan atur ulang ditampilkan untuk akun demo", async () => {
    const citraAkun = findDemoUserByEmail("anggota@demo.racana-ipb.id")!;
    expect(await kirimUlangUndanganAkun(admin, { userId: citraAkun.id })).toMatchObject({ jalur: "demo", terkirim: false });
    const r = await kirimAturUlangSandi(admin, { userId: citraAkun.id });
    expect(r.tautanDemo).toMatch(/^\/reset-sandi\?token=/);
    await expect(kirimAturUlangSandi(sekretaris, { userId: citraAkun.id })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("pendaftaran oleh Admin Sistem", () => {
  it("Admin boleh membuka halaman Pendaftar dan mengatur pendaftaran", async () => {
    const d = await daftarPendaftar(admin);
    expect(d.bolehAtur).toBe(true);
    expect(d.bolehLantik).toBe(false);
    await aturPendaftaran(admin, { buka: "false" });
    expect((await organisasiRepo().pengaturan()).pendaftaranDibuka).toBe(false);
  });

  it("jadwal buka/tutup berlaku saat dibaca dan dihapus oleh tombol manual", async () => {
    const besok = hariIni(new Date(Date.now() + 86_400_000));
    await aturPendaftaran(admin, { buka: "true" });
    await aturJadwalPendaftaran(admin, { buka: besok, tutup: "" });
    expect((await organisasiRepo().pengaturan()).pendaftaranDibuka).toBe(false);
    await aturJadwalPendaftaran(admin, { buka: hariIni(), tutup: besok });
    expect((await organisasiRepo().pengaturan()).pendaftaranDibuka).toBe(true);
    const r = await aturPendaftaran(sekretaris, { buka: "false" });
    expect(r.jadwalDihapus).toBe(true);
    expect((await organisasiRepo().pengaturan()).pendaftaranDibuka).toBe(false);
    await expect(aturJadwalPendaftaran(admin, { buka: besok, tutup: hariIni() })).rejects.toThrow();
    await expect(aturJadwalPendaftaran(citra, { buka: besok, tutup: "" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
