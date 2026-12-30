/**
 * "Lengkapi data diri" (mode demo): Anggota memperbarui data dirinya sendiri, daftar putih kolom, NIM hanya saat kosong
 * dan unik, validasi tanggal lahir dan telepon, fungsi kelengkapan, privasi data kesehatan per Peran, dan Log Audit.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recentDemoAudit } from "@/lib/audit";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { can } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { agamaEnum, golonganDarahEnum } from "@/lib/db/schema/enums";
import { daftarAnggota, dataPribadi, detailAnggota, kelengkapanSaya, perbaruiDataDiri, profilSaya, ubahAnggota } from "@/lib/services/anggota";
import { BUTIR_KELENGKAPAN, kelengkapanDataDiri } from "@/lib/services/anggota/kelengkapan";
import { bolehLihatKesehatan, DISAMARKAN, FIELD_DATA_DIRI, samarkanPasanganAudit } from "@/lib/services/anggota/privasi";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import type { AnggotaRecord } from "@/lib/services/anggota/types";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError, InputTidakValidError, TidakDitemukanError } from "@/lib/services/errors";
import { hariIni } from "@/lib/services/organisasi/types";
import { AGAMA, GOLONGAN_DARAH, PESAN_DATA_DIRI, usiaPada } from "@/lib/validation/anggota-data-diri";
import { perbaruiDataDiriSchema, ubahAnggotaSchema } from "@/lib/validation/anggota-form";

vi.setConfig({ testTimeout: 30_000 });

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const citra = () => sesi("anggota@demo.racana-ipb.id");

const tahun = () => Number(hariIni().slice(0, 4));
const tanggalLahirWajar = () => `${tahun() - 20}-05-17`;
const besok = () => new Date(Date.now() + 2 * 86_400_000 + 7 * 3_600_000).toISOString().slice(0, 10);

/** Isian lengkap formulir "Lengkapi data diri" (teks FormData). */
function isianLengkap(over: Record<string, string> = {}): Record<string, string> {
  return {
    fakultas: "Matematika dan IPA",
    angkatan: "2024",
    kontak: "0812 3456 7890",
    tempatLahir: "Bogor",
    tanggalLahir: tanggalLahirWajar(),
    agama: "Islam",
    alamatDomisili: "Wisma Melati kamar 12, Jl. Babakan Raya, Dramaga",
    kontakDaruratNama: "Siti Rahmah",
    kontakDaruratHubungan: "Ibu",
    kontakDaruratTelepon: "+62 813-1111-2222",
    golonganDarah: "O",
    catatanKesehatan: "Alergi udang.",
    ...over,
  };
}

/** Salinan rekaman (listAll demo mengembalikan objek asli yang ikut berubah saat update). */
async function anggotaBernama(nama: string): Promise<AnggotaRecord> {
  const a = (await anggotaRepo().listAll({})).find((x) => x.nama === nama);
  expect(a, nama).toBeTruthy();
  return { ...a! };
}

function auditTerakhir(aksi: string, entitasId: string) {
  return recentDemoAudit().find((r) => r.aksi === aksi && r.entitasId === entitasId);
}

beforeEach(() => resetDemoStore());

describe("kelengkapan data diri (fungsi murni)", () => {
  it("rekaman kosong: 0 dari total, semua butir terdaftar sebagai kurang", () => {
    const k = kelengkapanDataDiri({});
    expect(k.total).toBe(BUTIR_KELENGKAPAN.length);
    expect(k.terisi).toBe(0);
    expect(k.persen).toBe(0);
    expect(k.kurang).toEqual(BUTIR_KELENGKAPAN.map((b) => b.label));
  });

  it("lengkap = 100%; kesehatan tidak dihitung; spasi dianggap kosong; kontak darurat perlu nama dan nomor", () => {
    const penuh = {
      nim: "G6401231045",
      fakultas: "Pertanian",
      angkatan: 2024,
      kontak: "081234567890",
      tempatLahir: "Bogor",
      tanggalLahir: "2005-01-01",
      agama: "Islam" as const,
      alamatDomisili: "Dramaga",
      kontakDaruratNama: "Ibu",
      kontakDaruratTelepon: "081300000000",
    };
    expect(kelengkapanDataDiri(penuh)).toEqual({ terisi: 9, total: 9, kurang: [], persen: 100 });
    expect(kelengkapanDataDiri({ ...penuh, kontakDaruratTelepon: null }).kurang).toEqual(["Kontak darurat (nama dan nomor)"]);
    expect(kelengkapanDataDiri({ ...penuh, tempatLahir: "   " }).kurang).toEqual(["Tempat lahir"]);
    const k = kelengkapanDataDiri({ ...penuh, nim: null });
    expect(k).toMatchObject({ terisi: 8, kurang: ["NIM"], persen: 88 });
  });

  it("data demo: Citra belum lengkap (spanduk Beranda tampil), sebagian besar anggota aktif sudah lengkap", async () => {
    const k = await kelengkapanSaya(citra());
    expect(k).not.toBeNull();
    expect(k!.terisi).toBeLessThan(k!.total);
    expect(k!.kurang).toEqual(expect.arrayContaining(["Tanggal lahir", "Alamat domisili", "Kontak darurat (nama dan nomor)"]));
    const aktif = await anggotaRepo().listAll({ status: ["aktif"] });
    const lengkap = aktif.filter((a) => kelengkapanDataDiri(a).persen === 100);
    expect(lengkap.length / aktif.length).toBeGreaterThan(0.6);
    expect(lengkap.length).toBeLessThan(aktif.length);
  });
});

describe("validasi data diri", () => {
  it("nilai enum Postgres sama dengan pilihan formulir", () => {
    expect(agamaEnum.enumValues).toEqual([...AGAMA]);
    expect(golonganDarahEnum.enumValues).toEqual([...GOLONGAN_DARAH]);
  });

  it("tanggal lahir: tanggal nyata, tidak di masa depan, usia 15–80 tahun", () => {
    const galat = (tanggalLahir: string) => {
      const r = perbaruiDataDiriSchema.safeParse(isianLengkap({ tanggalLahir }));
      return r.success ? null : r.error.issues.find((i) => i.path[0] === "tanggalLahir")?.message;
    };
    expect(galat(tanggalLahirWajar())).toBeNull();
    expect(galat("")).toBeNull();
    expect(galat(besok())).toBe(PESAN_DATA_DIRI.tanggalLahirDepan);
    expect(galat(`${tahun() - 10}-01-01`)).toBe(PESAN_DATA_DIRI.usia);
    expect(galat(`${tahun() - 90}-01-01`)).toBe(PESAN_DATA_DIRI.usia);
    expect(galat("2004-02-30")).toBe(PESAN_DATA_DIRI.tanggalLahir);
    expect(galat("17-05-2004")).toBe(PESAN_DATA_DIRI.tanggalLahir);
    expect(usiaPada("2000-06-15", "2026-06-14")).toBe(25);
    expect(usiaPada("2000-06-15", "2026-06-15")).toBe(26);
  });

  it("telepon: nomor Indonesia (HP atau rumah) untuk kontak darurat, nomor HP untuk WhatsApp", () => {
    const galat = (over: Record<string, string>, kolom: string) => {
      const r = perbaruiDataDiriSchema.safeParse(isianLengkap(over));
      return r.success ? null : (r.error.issues.find((i) => i.path[0] === kolom)?.message ?? null);
    };
    for (const ok of ["0812 3456 7890", "+62 812-3456-7890", "6281234567890", "(0251) 862-1234"]) expect(galat({ kontakDaruratTelepon: ok }, "kontakDaruratTelepon"), ok).toBeNull();
    for (const salah of ["12345", "0812", "abc0812345678", "+1 415 555 0100", "0812345678901234"]) {
      expect(galat({ kontakDaruratTelepon: salah }, "kontakDaruratTelepon"), salah).toBe(PESAN_DATA_DIRI.telepon);
    }
    expect(galat({ kontak: "0251 8621234" }, "kontak")).toBe(PESAN_DATA_DIRI.whatsapp);
    expect(galat({ kontak: "" }, "kontak")).not.toBeNull();
  });

  it("kontak darurat: nama dan nomor saling melengkapi; agama dan golongan darah hanya dari daftar", () => {
    const r1 = perbaruiDataDiriSchema.safeParse(isianLengkap({ kontakDaruratTelepon: "" }));
    expect(r1.success).toBe(false);
    expect(r1.error?.issues).toEqual([expect.objectContaining({ path: ["kontakDaruratTelepon"], message: PESAN_DATA_DIRI.daruratTelepon })]);
    const r2 = perbaruiDataDiriSchema.safeParse(isianLengkap({ kontakDaruratNama: "" }));
    expect(r2.error?.issues).toEqual([expect.objectContaining({ path: ["kontakDaruratNama"], message: PESAN_DATA_DIRI.daruratNama })]);
    expect(perbaruiDataDiriSchema.safeParse(isianLengkap({ agama: "Kristen" })).success).toBe(false);
    expect(perbaruiDataDiriSchema.safeParse(isianLengkap({ golonganDarah: "C" })).success).toBe(false);
    expect(perbaruiDataDiriSchema.safeParse(isianLengkap({ alamatDomisili: "x".repeat(301) })).success).toBe(false);
    expect(perbaruiDataDiriSchema.safeParse(isianLengkap({ catatanKesehatan: "x".repeat(501) })).success).toBe(false);
  });

  it("kolom tidak dikirim = tidak diubah (undefined); dikirim kosong = dikosongkan (null); kunci asing dibuang", () => {
    const tanpaKesehatan: Record<string, string> = isianLengkap();
    delete tanpaKesehatan.golonganDarah;
    delete tanpaKesehatan.catatanKesehatan;
    const v = perbaruiDataDiriSchema.parse({ ...tanpaKesehatan, tempatLahir: "", nama: "Bukan Citra", status: "alumni", jenjang: "pandega" });
    expect(v.golonganDarah).toBeUndefined();
    expect(v.catatanKesehatan).toBeUndefined();
    expect(v.tempatLahir).toBeNull();
    expect(v).not.toHaveProperty("nama");
    expect(v).not.toHaveProperty("status");
    expect(v).not.toHaveProperty("jenjang");
  });
});

describe("perbaruiDataDiri: Anggota memperbarui data dirinya sendiri", () => {
  it("menyimpan data diri, mencapai 100%, menandai waktu pembaruan, dan menulis Log Audit hanya untuk kolom yang berubah", async () => {
    const user = citra();
    const sebelum = (await anggotaRepo().get(user.anggotaId!))!;
    expect(kelengkapanDataDiri(sebelum).persen).toBeLessThan(100);

    const r = await perbaruiDataDiri(user, isianLengkap({ fakultas: sebelum.fakultas!, angkatan: String(sebelum.angkatan) }));
    expect(r.kelengkapan).toMatchObject({ terisi: 9, total: 9, persen: 100, kurang: [] });
    expect(r.berubah).not.toContain("fakultas");
    expect(r.berubah).toEqual(expect.arrayContaining(["tempatLahir", "tanggalLahir", "agama", "alamatDomisili", "kontakDaruratNama", "kontakDaruratTelepon", "catatanKesehatan"]));

    const sesudah = (await anggotaRepo().get(user.anggotaId!))!;
    expect(sesudah).toMatchObject({ tempatLahir: "Bogor", agama: "Islam", golonganDarah: "O", kontakDaruratTelepon: "+62 813-1111-2222", catatanKesehatan: "Alergi udang." });
    expect(sesudah.dataDiriDiperbaruiPada).toBeInstanceOf(Date);
    expect(await kelengkapanSaya(user)).toMatchObject({ persen: 100 });

    const audit = auditTerakhir("data_diri_diperbarui", user.anggotaId!);
    expect(audit, "audit data_diri_diperbarui").toBeTruthy();
    expect(audit!.pelakuId).toBe(user.id);
    const s = audit!.sebelum as Record<string, unknown>;
    const t = audit!.sesudah as Record<string, unknown>;
    expect(Object.keys(t).sort()).toEqual([...r.berubah].sort());
    expect(Object.keys(s).sort()).toEqual([...r.berubah].sort());
    expect(t).not.toHaveProperty("nama");
    expect(t).not.toHaveProperty("fakultas");
    expect(t.tempatLahir).toBe("Bogor");
    expect(s.tempatLahir).toBeNull();
    // Isi data kesehatan tidak tersimpan di Log Audit.
    expect(t.catatanKesehatan).toBe("(isi baru disembunyikan)");
    expect(t.golonganDarah).toBe("(isi baru disembunyikan)");
    expect(JSON.stringify(audit)).not.toContain("Alergi udang");
  });

  it("tanpa perubahan: tidak menulis Log Audit", async () => {
    const user = citra();
    await perbaruiDataDiri(user, isianLengkap());
    const jumlah = recentDemoAudit().filter((x) => x.aksi === "data_diri_diperbarui").length;
    const r = await perbaruiDataDiri(user, isianLengkap());
    expect(r.berubah).toEqual([]);
    expect(recentDemoAudit().filter((x) => x.aksi === "data_diri_diperbarui").length).toBe(jumlah);
  });

  it("hanya rekaman milik sendiri; id dan kolom di luar daftar putih diabaikan", async () => {
    const user = citra();
    const lain = await anggotaBernama("Andika Saputra");
    const milik = (await anggotaRepo().get(user.anggotaId!))!;
    await perbaruiDataDiri(user, {
      ...isianLengkap({ tempatLahir: "Cianjur" }),
      id: lain.id,
      anggotaId: lain.id,
      nama: "Nama Palsu",
      email: "palsu@contoh.id",
      jenisKelamin: "L",
      racana: "stk",
      jenjang: "pandega",
      status: "alumni",
      bidangId: "",
      userId: lain.userId ?? "",
    });
    const sesudah = (await anggotaRepo().get(user.anggotaId!))!;
    expect(sesudah).toMatchObject({
      tempatLahir: "Cianjur",
      nama: milik.nama,
      email: milik.email,
      jenisKelamin: milik.jenisKelamin,
      racana: milik.racana,
      jenjang: milik.jenjang,
      status: milik.status,
      bidangId: milik.bidangId,
      userId: milik.userId,
    });
    expect(await anggotaRepo().get(lain.id)).toEqual(lain);
  });

  it("akun tanpa profil Anggota (Pembina, Admin Sistem) ditolak; alumni tidak dapat mengubah", async () => {
    await expect(perbaruiDataDiri(sesi("pembina@demo.racana-ipb.id"), isianLengkap())).rejects.toBeInstanceOf(TidakDitemukanError);
    await expect(perbaruiDataDiri(sesi("admin@demo.racana-ipb.id"), isianLengkap())).rejects.toBeInstanceOf(TidakDitemukanError);
    const user = citra();
    await anggotaRepo().update(user.anggotaId!, { status: "alumni" });
    await expect(perbaruiDataDiri(user, isianLengkap())).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("validasi galat dikembalikan per kolom", async () => {
    const e = await perbaruiDataDiri(citra(), isianLengkap({ tanggalLahir: besok(), kontakDaruratTelepon: "123" })).catch((x) => x);
    expect(e).toBeInstanceOf(InputTidakValidError);
    expect((e as InputTidakValidError).fieldErrors).toMatchObject({ tanggalLahir: PESAN_DATA_DIRI.tanggalLahirDepan, kontakDaruratTelepon: PESAN_DATA_DIRI.telepon });
  });
});

describe("NIM: hanya bisa diisi sendiri selama masih kosong, dan harus unik", () => {
  it("NIM yang sudah tercatat terkunci; mengirim NIM yang sama tetap boleh", async () => {
    const user = citra();
    const nim = (await anggotaRepo().get(user.anggotaId!))!.nim!;
    expect(nim).toBeTruthy();
    const e = await perbaruiDataDiri(user, isianLengkap({ nim: "G6401239999" })).catch((x) => x);
    expect(e).toBeInstanceOf(AksiDitolakError);
    expect((e as AksiDitolakError).field).toBe("nim");
    expect((await anggotaRepo().get(user.anggotaId!))!.nim).toBe(nim);
    await expect(perbaruiDataDiri(user, isianLengkap({ nim: nim.toLowerCase() }))).resolves.toBeTruthy();
    // Mengosongkan NIM dari formulir juga tidak menghapusnya.
    await perbaruiDataDiri(user, isianLengkap({ nim: "" }));
    expect((await anggotaRepo().get(user.anggotaId!))!.nim).toBe(nim);
  });

  it("NIM kosong boleh diisi (huruf besar, format IPB), tidak boleh milik orang lain, lalu terkunci", async () => {
    const user = citra();
    await anggotaRepo().update(user.anggotaId!, { nim: null });
    const nimOrangLain = (await anggotaBernama("Andika Saputra")).nim!;

    const dipakai = await perbaruiDataDiri(user, isianLengkap({ nim: nimOrangLain.toLowerCase() })).catch((x) => x);
    expect(dipakai).toBeInstanceOf(AksiDitolakError);
    expect((dipakai as AksiDitolakError).message).toBe(PESAN_DATA_DIRI.nimDipakai);

    const formatSalah = await perbaruiDataDiri(user, isianLengkap({ nim: "12345" })).catch((x) => x);
    expect(formatSalah).toBeInstanceOf(InputTidakValidError);
    expect((formatSalah as InputTidakValidError).fieldErrors.nim).toBeTruthy();

    const r = await perbaruiDataDiri(user, isianLengkap({ nim: "g6401249876" }));
    expect(r.berubah).toContain("nim");
    expect((await anggotaRepo().get(user.anggotaId!))!.nim).toBe("G6401249876");

    await expect(perbaruiDataDiri(user, isianLengkap({ nim: "G6401240000" }))).rejects.toBeInstanceOf(AksiDitolakError);
    expect((await anggotaRepo().get(user.anggotaId!))!.nim).toBe("G6401249876");
  });
});

describe("privasi data diri", () => {
  it("izin data kesehatan: Sekretaris, Ketua DR, Pemangku Adat, Pembina, dan pemiliknya saja", async () => {
    const target = await anggotaBernama("Ayu Wulandari");
    const boleh = (email: string) => bolehLihatKesehatan(sesi(email), target.id);
    expect(boleh("sekretaris@demo.racana-ipb.id")).toBe(true);
    expect(boleh("ketua@demo.racana-ipb.id")).toBe(true);
    expect(boleh("adat@demo.racana-ipb.id")).toBe(true);
    expect(boleh("pembina@demo.racana-ipb.id")).toBe(true);
    expect(boleh("bendahara@demo.racana-ipb.id")).toBe(false);
    expect(boleh("kabid.huminfo@demo.racana-ipb.id")).toBe(false);
    expect(boleh("huminfo@demo.racana-ipb.id")).toBe(false);
    expect(boleh("admin@demo.racana-ipb.id")).toBe(false);
    expect(boleh("anggota@demo.racana-ipb.id")).toBe(false);
    const c = citra();
    expect(bolehLihatKesehatan(c, c.anggotaId!)).toBe(true);
    // Tanpa profil Anggota yang cocok, scope kosong selalu ditolak (gagal tertutup).
    expect(can(sesi("bendahara@demo.racana-ipb.id"), "anggota.kesehatan", { anggotaId: null })).toBe(false);
  });

  it("detail buku induk: data pribadi tampil bagi pembaca detail, data kesehatan hanya bagi yang berizin", async () => {
    const target = (await anggotaRepo().listAll({ status: ["aktif"] })).find((a) => a.catatanKesehatan && a.golonganDarah && a.tempatLahir)!;
    expect(target, "seed memuat anggota dengan catatan kesehatan").toBeTruthy();

    const sek = await detailAnggota(sesi("sekretaris@demo.racana-ipb.id"), target.id);
    expect(sek.boleh.kesehatan).toBe(true);
    expect(sek.anggota).toMatchObject({ tempatLahir: target.tempatLahir, catatanKesehatan: target.catatanKesehatan, golonganDarah: target.golonganDarah });
    expect(sek.kelengkapan.total).toBe(BUTIR_KELENGKAPAN.length);

    const ben = await detailAnggota(sesi("bendahara@demo.racana-ipb.id"), target.id);
    expect(ben.boleh.kesehatan).toBe(false);
    expect(ben.anggota.tempatLahir).toBe(target.tempatLahir);
    expect(ben.anggota.kontakDaruratNama).toBe(target.kontakDaruratNama);
    expect(ben.anggota).not.toHaveProperty("catatanKesehatan");
    expect(ben.anggota).not.toHaveProperty("golonganDarah");
  });

  it("Kepala Bidang membaca anggota bidangnya tanpa data kesehatan", async () => {
    const kabid = sesi("kabid.huminfo@demo.racana-ipb.id");
    const bidangId = kabid.assignments.find((x) => x.role === "Kepala_Bidang")?.bidangId;
    expect(bidangId).toBeTruthy();
    const { rows } = await daftarAnggota(kabid, {});
    const target = rows.find((r) => r.bidangId === bidangId && r.id !== kabid.anggotaId);
    expect(target, "anggota Huminfo").toBeTruthy();
    const d = await detailAnggota(kabid, target!.id);
    expect(d.boleh.kesehatan).toBe(false);
    expect(d.anggota).not.toHaveProperty("catatanKesehatan");
    expect(d.anggota).not.toHaveProperty("golonganDarah");
  });

  it("daftar buku induk tidak memuat data diri tambahan, hanya ringkasan kelengkapan", async () => {
    const { rows } = await daftarAnggota(sesi("sekretaris@demo.racana-ipb.id"), {});
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      for (const k of FIELD_DATA_DIRI) expect(r, `${r.nama}.${k}`).not.toHaveProperty(k);
      expect(r.kelengkapan.total).toBe(BUTIR_KELENGKAPAN.length);
    }
  });

  it("profil sendiri dan unduhan data pribadi memuat semua data diri, termasuk kesehatan", async () => {
    const user = citra();
    await perbaruiDataDiri(user, isianLengkap());
    const p = await profilSaya(user);
    expect(p!.anggota).toMatchObject({ catatanKesehatan: "Alergi udang.", golonganDarah: "O" });
    expect(p!.kelengkapan.persen).toBe(100);
    const unduh = await dataPribadi(user);
    expect(unduh.profil).toMatchObject({
      tempatLahir: "Bogor",
      tanggalLahir: tanggalLahirWajar(),
      agama: "Islam",
      alamatDomisili: "Wisma Melati kamar 12, Jl. Babakan Raya, Dramaga",
      kontakDarurat: { nama: "Siti Rahmah", hubungan: "Ibu", telepon: "+62 813-1111-2222" },
      golonganDarah: "O",
      catatanKesehatan: "Alergi udang.",
    });
    expect(typeof unduh.profil.dataDiriDiperbaruiPada).toBe("string");
  });

  it("penyamaran Log Audit: perubahan terlihat, isinya tidak", () => {
    const [s, t] = samarkanPasanganAudit({ catatanKesehatan: "Asma", golonganDarah: "A", tempatLahir: "Bogor" }, { catatanKesehatan: "Asma berat", golonganDarah: "A", tempatLahir: "Bogor" });
    expect(s).toEqual({ catatanKesehatan: "(isi lama disembunyikan)", golonganDarah: DISAMARKAN, tempatLahir: "Bogor" });
    expect(t).toEqual({ catatanKesehatan: "(isi baru disembunyikan)", golonganDarah: DISAMARKAN, tempatLahir: "Bogor" });
    const [s2, t2] = samarkanPasanganAudit({ catatanKesehatan: null }, { catatanKesehatan: "Alergi" });
    expect(s2.catatanKesehatan).toBeNull();
    expect(t2.catatanKesehatan).toBe("(isi baru disembunyikan)");
  });
});

describe("formulir buku induk Sekretaris memakai kolom yang sama", () => {
  it("Sekretaris menyimpan data diri tambahan; Log Audit menyamarkan data kesehatan", async () => {
    const a = await anggotaBernama("Rahmat Wijaya");
    const input = {
      id: a.id,
      nama: a.nama,
      nim: a.nim ?? "",
      jenisKelamin: a.jenisKelamin,
      racana: a.racana,
      fakultas: a.fakultas ?? "Pertanian",
      angkatan: String(a.angkatan ?? 2025),
      kontak: a.kontak ?? "081234567890",
      email: a.email ?? "",
      bidangId: a.bidangId ?? "",
      status: a.status,
      tempatLahir: "Sukabumi",
      catatanKesehatan: "Alergi kacang tanah.",
    };
    expect(ubahAnggotaSchema.safeParse({ ...input, tanggalLahir: besok() }).success).toBe(false);
    await ubahAnggota(sesi("sekretaris@demo.racana-ipb.id"), input);
    const sesudah = (await anggotaRepo().get(a.id))!;
    expect(sesudah).toMatchObject({ tempatLahir: "Sukabumi", catatanKesehatan: "Alergi kacang tanah." });
    // Kolom yang tidak dikirim formulir tidak terhapus.
    expect(sesudah.alamatDomisili).toBe(a.alamatDomisili);
    expect(sesudah.dataDiriDiperbaruiPada).toBeInstanceOf(Date);
    const audit = auditTerakhir("anggota_diubah", a.id);
    expect(JSON.stringify(audit)).not.toContain("Alergi kacang tanah");
    expect((audit!.sesudah as Record<string, unknown>).tempatLahir).toBe("Sukabumi");
  });
});
