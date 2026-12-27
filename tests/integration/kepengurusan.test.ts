/**
 * Integrasi wizard Ganti Kepengurusan pada mode demo: draf bisa disimpan dan dilanjutkan, tinjauan
 * menghitung perubahan, aktivasi langsung mengubah struktur publik, aktivasi terjadwal dijalankan
 * langkah cron dan bisa dibatalkan, serta sistem tidak pernah tanpa Admin Sistem.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { resetBatasLaju } from "@/lib/rate-limit";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError } from "@/lib/services/errors";
import {
  aktifkanKepengurusan,
  ambilRencana,
  batalkanJadwalKepengurusan,
  jadwalkanKepengurusan,
  jalankanAktivasiKepengurusan,
  muatGantiKepengurusan,
  simpanDrafKepengurusan,
  tinjauKepengurusan,
} from "@/lib/services/organisasi/kepengurusan";
import { INTI_KOSONG, type IsiRencana } from "@/lib/services/organisasi/rencana";
import { organisasiRepo } from "@/lib/services/organisasi/repo";
import { hariIni, peranBerlaku } from "@/lib/services/organisasi/types";
import { strukturPublik } from "@/lib/services/publik";

const user = (email: string) => findDemoUserByEmail(email)!;
const sesi = (email: string): SessionUser => demoSessionUser(user(email));
const admin = sesi("admin@demo.racana-ipb.id");
const citra = user("anggota@demo.racana-ipb.id");
const laras = user("adat@demo.racana-ipb.id");
const nadia = user("sekretaris@demo.racana-ipb.id");
const fajar = user("bendahara@demo.racana-ipb.id");
const bima = user("huminfo@demo.racana-ipb.id");
const sekar = user("kabid.huminfo@demo.racana-ipb.id");
const andika = user("kabid.ppm@demo.racana-ipb.id");
const raka = user("ketua@demo.racana-ipb.id");

const tambahHari = (n: number) => new Date(Date.now() + n * 86_400_000);
const tgl = (n: number) => hariIni(tambahHari(n));

/** Di data demo, ID Anggota akun demo = ID akunnya. */
function rencana(over: Partial<IsiRencana> = {}, mulaiDalamHari = 0): IsiRencana {
  return {
    periode: { nama: "2027/2028", mulai: tgl(mulaiDalamHari), selesai: tgl(mulaiDalamHari + 364) },
    inti: { ...INTI_KOSONG, Ketua_DR: citra.id, Pemangku_Adat: laras.id, Sekretaris: fajar.id, Bendahara: nadia.id },
    bidang: [
      { kode: "huminfo", nama: "Hubungan Masyarakat dan Informasi", kepala: bima.id, staf: [sekar.id] },
      { kode: "ppm", nama: "Pengabdian pada Masyarakat", kepala: andika.id, staf: [] },
      { kode: "", nama: "Kewirausahaan", kepala: null, staf: [] },
    ],
    admin: { tambah: [], lepas: [] },
    ...over,
  };
}
const form = (isi: IsiRencana) => ({ rencana: JSON.stringify(isi) });

async function peranBerlakuPada(userId: string, tanggal = hariIni()) {
  return (await organisasiRepo().listPeran(userId)).filter((p) => peranBerlaku(p, tanggal)).map((p) => p.role).sort();
}

// Data demo diisi ulang setiap uji; beri waktu lebih saat mesin sibuk.
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  resetDemoStore();
  resetBatasLaju();
});

describe("draf dan tinjauan", () => {
  it("draf tersimpan dan dimuat kembali (bisa dilanjutkan)", async () => {
    const isi = rencana({ inti: { ...INTI_KOSONG, Ketua_DR: citra.id } }, 10);
    await simpanDrafKepengurusan(admin, form(isi));
    const data = await muatGantiKepengurusan(admin);
    expect(data.rencana).toMatchObject({ status: "draf", periode: { nama: "2027/2028" }, inti: { Ketua_DR: citra.id } });
    expect(data.salinan.length).toBeGreaterThan(0);
    expect(data.akun.find((a) => a.admin)?.id).toBe(admin.id);
  });

  it("tinjauan menyebut siapa yang selesai, berganti, dan mendapat jabatan", async () => {
    const p = await tinjauKepengurusan(admin, form(rencana()));
    const per = new Map(p.baris.map((b) => [b.nama, b]));
    expect(per.get(raka.nama)?.keadaan).toBe("selesai");
    expect(per.get(citra.nama)).toMatchObject({ keadaan: "berganti", sesudah: ["Ketua Dewan Racana"] });
    expect(per.get(bima.nama)?.sesudah).toEqual(["Kepala Bidang Hubungan Masyarakat dan Informasi"]);
    expect(p.tetap.pembina).toBe(1);
    expect(p.masalah.filter((m) => m.tingkat === "blokir")).toEqual([]);
  });

  it("hanya Admin Sistem yang boleh memakai wizard", async () => {
    await expect(tinjauKepengurusan(sesi("ketua@demo.racana-ipb.id"), form(rencana()))).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("aktifkan sekarang", () => {
  it("Periode baru aktif, Peran lama berakhir, Peran baru berlaku, struktur publik memuat pengurus baru", async () => {
    const lama = await organisasiRepo().periodeAktif();
    const hasil = await aktifkanKepengurusan(admin, form(rencana()));
    expect(hasil.periode.nama).toBe("2027/2028");
    const aktif = await organisasiRepo().periodeAktif();
    expect(aktif?.id).toBe(hasil.periode.id);
    expect(aktif?.id).not.toBe(lama?.id);

    expect(await peranBerlakuPada(raka.id)).toEqual(["Anggota"]);
    expect(await peranBerlakuPada(citra.id)).toEqual(["Anggota", "Ketua_DR"]);
    expect(await peranBerlakuPada(bima.id)).toEqual(["Anggota", "Kepala_Bidang"]);
    expect(await peranBerlakuPada(sekar.id)).toEqual(["Anggota", "Staf_Huminfo"]);
    expect(await peranBerlakuPada(admin.id)).toEqual(["Admin_Sistem"]);
    expect(await peranBerlakuPada(user("pembina@demo.racana-ipb.id").id)).toEqual(["Pembina"]);

    const bidang = await organisasiRepo().listBidang(hasil.periode.id);
    expect(bidang.map((b) => b.kode).sort()).toEqual(["huminfo", "kewirausahaan", "ppm"]);
    const huminfo = bidang.find((b) => b.kode === "huminfo")!;
    expect(huminfo.kepalaAnggotaId).toBe(bima.id);
    expect((await anggotaRepo().get(sekar.id))?.bidangId).toBe(huminfo.id);

    const s = await strukturPublik();
    expect(s.periode).toBe("2027/2028");
    expect(s.inti).toContainEqual({ nama: citra.nama, jabatan: "Ketua Dewan Racana" });
    expect(s.inti.find((o) => o.nama === raka.nama)).toBeUndefined();
    expect(s.bidang.find((b) => b.nama === "Hubungan Masyarakat dan Informasi")?.kepala).toEqual([{ nama: bima.nama, jabatan: "Kepala Bidang Hubungan Masyarakat dan Informasi" }]);

    expect(await ambilRencana()).toBeNull();
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === citra.id && /Ketua Dewan Racana/.test(n.judul))).toBe(true);
  });

  it("menolak pergantian yang membuat Admin Sistem habis, tanpa mengubah apa pun", async () => {
    const sebelum = (await organisasiRepo().listPeriode()).length;
    await expect(aktifkanKepengurusan(admin, form(rencana({ admin: { tambah: [], lepas: [admin.id] } })))).rejects.toThrow(/minimal satu Admin Sistem/);
    expect((await organisasiRepo().listPeriode()).length).toBe(sebelum);
    expect(await peranBerlakuPada(raka.id)).toContain("Ketua_DR");
  });

  it("serah terima Admin Sistem: penerus mendapat Peran, Admin lama dilepas", async () => {
    await aktifkanKepengurusan(admin, form(rencana({ admin: { tambah: [nadia.id], lepas: [admin.id] } })));
    expect(await peranBerlakuPada(nadia.id)).toEqual(["Admin_Sistem", "Anggota", "Bendahara"]);
    expect(await peranBerlakuPada(admin.id)).toEqual([]);
  });

  it("staf yang disalin dari periode lalu ikut pindah ke bidang baru walau belum punya akun", async () => {
    const data = await muatGantiKepengurusan(admin);
    const isi = rencana({ bidang: data.salinan.map((b) => ({ ...b, kepala: b.kode === "huminfo" ? bima.id : null, staf: b.staf.filter((s) => s !== bima.id) })) });
    const stafTanpaAkun = (await anggotaRepo().listAll({ status: ["aktif"] })).find((a) => !a.userId && isi.bidang.some((b) => b.staf.includes(a.id)))!;
    expect(stafTanpaAkun).toBeDefined();
    const hasil = await aktifkanKepengurusan(admin, form(isi));
    const bidangBaru = new Set((await organisasiRepo().listBidang(hasil.periode.id)).map((b) => b.id));
    expect(bidangBaru.has((await anggotaRepo().get(stafTanpaAkun.id))!.bidangId!)).toBe(true);
  });

  it("menolak orang yang belum punya akun", async () => {
    const tanpaAkun = (await anggotaRepo().listAll({ status: ["aktif"] })).find((a) => !a.userId)!;
    await expect(aktifkanKepengurusan(admin, form(rencana({ inti: { ...INTI_KOSONG, Ketua_DR: citra.id, Bendahara: tanpaAkun.id } })))).rejects.toThrow(/belum punya akun/);
  });
});

describe("aktivasi terjadwal (cron harian)", () => {
  it("menunggu sampai tanggal mulai, lalu diaktifkan oleh langkah cron", async () => {
    await jadwalkanKepengurusan(admin, form(rencana({}, 5)));
    expect((await ambilRencana())?.status).toBe("terjadwal");
    expect(await jalankanAktivasiKepengurusan(new Date())).toMatchObject({ status: "menunggu", tanggal: tgl(5) });
    expect(await peranBerlakuPada(raka.id)).toContain("Ketua_DR");

    const hari5 = tambahHari(5);
    expect(await jalankanAktivasiKepengurusan(hari5)).toMatchObject({ status: "diaktifkan", periode: "2027/2028" });
    expect((await organisasiRepo().periodeAktif())?.nama).toBe("2027/2028");
    expect(await peranBerlakuPada(citra.id, hariIni(hari5))).toEqual(["Anggota", "Ketua_DR"]);
    expect(await peranBerlakuPada(raka.id, hariIni(hari5))).toEqual(["Anggota"]);
    expect(await ambilRencana()).toBeNull();
    expect(await jalankanAktivasiKepengurusan(hari5)).toEqual({ status: "tanpa-jadwal" });
  });

  it("jadwal yang dibatalkan tidak dijalankan dan tetap tersimpan sebagai draf", async () => {
    await jadwalkanKepengurusan(admin, form(rencana({}, 5)));
    await batalkanJadwalKepengurusan(admin);
    expect((await ambilRencana())?.status).toBe("draf");
    expect(await jalankanAktivasiKepengurusan(tambahHari(6))).toEqual({ status: "tanpa-jadwal" });
    expect((await organisasiRepo().periodeAktif())?.nama).toBe("2025/2026");
  });

  it("tanggal mulai yang sudah tiba tidak bisa dijadwalkan", async () => {
    await expect(jadwalkanKepengurusan(admin, form(rencana({}, 0)))).rejects.toBeInstanceOf(AksiDitolakError);
  });

  it("aktivasi yang gagal mengembalikan rencana menjadi draf dan memberi tahu Admin", async () => {
    await jadwalkanKepengurusan(admin, form(rencana({}, 3)));
    await anggotaRepo().update(citra.id, { status: "alumni" });
    const r = await jalankanAktivasiKepengurusan(tambahHari(3));
    expect(r.status).toBe("gagal");
    const rencanaGagal = await ambilRencana();
    expect(rencanaGagal).toMatchObject({ status: "draf", galatAktivasi: { pesan: expect.stringMatching(/Anggota aktif/) } });
    expect((await organisasiRepo().periodeAktif())?.nama).toBe("2025/2026");
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === admin.id && /gagal dijalankan/.test(n.judul))).toBe(true);
  });
});
