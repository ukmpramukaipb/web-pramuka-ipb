/**
 * Integrasi Modul Keaktifan pada mode demo (tugas 14.4, Req 12, 13): rekalkulasi Skor_Keaktifan, penandaan dan
 * pencabutan Anggota_Tidak_Aktif, penerima notifikasi, peringatan 300 hari, dan rekalkulasi saat bobot berubah.
 * Tidak ada basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { recentDemoAudit } from "@/lib/audit";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { BOBOT_BAWAAN } from "@/lib/domain/keaktifan";
import { type DataKeaktifan, hitungKeaktifanSemua, type OpsiHitung } from "@/lib/domain/keaktifan-hitung";
import { HARI_MS } from "@/lib/domain/waktu";
import { prosesOutbox } from "@/lib/notif";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { demoRapat } from "@/lib/services/demo/seed/rapat";
import { demoTugas } from "@/lib/services/demo/seed/tugas";
import { resetDemoStore } from "@/lib/services/demo/store";
import { InputTidakValidError } from "@/lib/services/errors";
import { keaktifanSaya, peringkatKeaktifan, recomputeKeaktifan } from "@/lib/services/keaktifan";
import { keaktifanRepo } from "@/lib/services/keaktifan/repo";
import { simpanPengaturanKeaktifan } from "@/lib/services/organisasi";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const idUser = (email: string) => findDemoUserByEmail(email)!.id;
const ketua = sesi("ketua@demo.racana-ipb.id");
const admin = sesi("admin@demo.racana-ipb.id");
const kabid = sesi("kabid.huminfo@demo.racana-ipb.id");

const anggota = (nama: string) => demoAnggota().anggota.find((a) => a.nama === nama)!;
const penerimaJudul = (judul: string) => demoNotifikasi().notifikasi.filter((n) => n.judul === judul).map((n) => n.userId);
const penandaAktif = async (anggotaId: string) => (await keaktifanRepo().listPenanda()).find((p) => p.anggotaId === anggotaId && p.aktif);

beforeEach(() => resetDemoStore());

describe("perhitungan murni dari data mentah (Req 12.1, 12.7, 13.2, 13.5)", () => {
  const now = new Date("2026-09-30T05:00:00Z");
  const opsi: OpsiHitung = { now, jendelaHari: 90, bobot: BOBOT_BAWAAN, ambangTidakAktif: 40 };
  const hari = (n: number) => new Date(now.getTime() - n * HARI_MS);
  const dasar = (over: Partial<DataKeaktifan> = {}): DataKeaktifan => ({ anggota: [{ id: "a", bergabung: hari(400) }], rapat: [], pesertaWajib: [], presensi: [], tugas: [], reka: [], iuran: [], ...over });

  it("komponen tanpa data dasar tidak berlaku dan bobotnya dibagi ulang", () => {
    const [h] = hitungKeaktifanSemua(dasar({ iuran: [{ anggotaId: "a", bulan: "2026-09-01", status: "Lunas" }] }), opsi);
    expect(h!.tidakBerlaku).toEqual(expect.arrayContaining(["kehadiran", "tugas"]));
    expect(h!.bobotEfektif.kehadiran).toBe(0);
    expect(Object.values(h!.bobotEfektif).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  it("3 Alpa berturut-turut pada rapat terbaru menandai tidak aktif walau skor tinggi; satu hadir memutus rangkaian", () => {
    const rapat = [1, 2, 3, 4].map((i) => ({ id: `r${i}`, mulai: hari(40 - i * 8), status: "selesai" as const }));
    const wajib = rapat.map((r) => ({ rapatId: r.id, anggotaId: "a" }));
    const alpa3 = rapat.map((r, i) => ({ rapatId: r.id, anggotaId: "a", status: i === 0 ? ("Hadir" as const) : ("Alpa" as const) }));
    const [a] = hitungKeaktifanSemua(dasar({ rapat, pesertaWajib: wajib, presensi: alpa3 }), opsi);
    expect(a!.deteksi.alasan).toContain("alpa3");

    const putus = alpa3.map((p, i) => (i === 3 ? { ...p, status: "Hadir" as const } : p));
    const [b] = hitungKeaktifanSemua(dasar({ rapat, pesertaWajib: wajib, presensi: putus }), opsi);
    expect(b!.deteksi.alasan).not.toContain("alpa3");
  });

  it("tanpa Hadir, Terlambat, maupun Tugas selesai selama 300 hari memicu peringatan setahun", () => {
    const [lama] = hitungKeaktifanSemua(dasar({ anggota: [{ id: "a", bergabung: hari(301) }] }), opsi);
    expect(lama!.mendekatiSetahun).toBe(true);
    const [baru] = hitungKeaktifanSemua(dasar({ anggota: [{ id: "a", bergabung: hari(299) }] }), opsi);
    expect(baru!.mendekatiSetahun).toBe(false);
    // Tugas selesai terbaru menghapus peringatan.
    const tugas = [{ penerimaId: "a", status: "Diverifikasi" as const, tenggat: hari(10), waktuSelesai: hari(11) }];
    const [aktif] = hitungKeaktifanSemua(dasar({ anggota: [{ id: "a", bergabung: hari(500) }], tugas }), opsi);
    expect(aktif!.mendekatiSetahun).toBe(false);
  });
});

describe("rekalkulasi dan penandaan Anggota_Tidak_Aktif (demo)", () => {
  it("menyimpan satu skor 0–100 per Anggota aktif per hari dan menimpa pada rekalkulasi ulang (Req 12.1, 12.5)", async () => {
    const now = new Date();
    const r1 = await recomputeKeaktifan(now);
    const aktif = demoAnggota().anggota.filter((a) => a.status === "aktif");
    expect(r1.jumlahAnggota).toBe(aktif.length);
    const hariIni = (await keaktifanRepo().skorSemua()).filter((s) => s.periodeHitung === r1.tanggal);
    expect(hariIni).toHaveLength(aktif.length);
    expect(hariIni.every((s) => Number.isInteger(s.skor) && s.skor >= 0 && s.skor <= 100)).toBe(true);

    const salinan = new Map(hariIni.map((s) => [s.anggotaId, s.skor]));
    await recomputeKeaktifan(now);
    const ulang = (await keaktifanRepo().skorSemua()).filter((s) => s.periodeHitung === r1.tanggal);
    expect(ulang).toHaveLength(aktif.length); // tidak menggandakan baris
    expect(ulang.every((s) => salinan.get(s.anggotaId) === s.skor)).toBe(true); // deterministik
  });

  it("menandai Anggota dengan 3 Alpa berturut-turut dan memberi tahu Ketua_DR, Pembina, serta Kepala_Bidang anggota (Req 13.1–13.3)", async () => {
    const hendra = anggota("Hendra Gunawan"); // selalu Alpa pada data demo
    const sekar = anggota("Salsabila Rahmawati"); // anggota bidang Huminfo yang hadir normal
    const hasil = await recomputeKeaktifan(new Date());
    expect(hasil.deteksi.ditandai).toContain(hendra.id);
    expect(hasil.deteksi.ditandai).not.toContain(sekar.id);

    const penanda = await penandaAktif(hendra.id);
    expect(penanda).toMatchObject({ aktif: true, dipulihkanPada: null });
    expect(["skor", "alpa3"]).toContain(penanda!.alasan);

    const penerima = penerimaJudul("Hendra Gunawan ditandai tidak aktif");
    expect(penerima).toContain(idUser("ketua@demo.racana-ipb.id"));
    expect(penerima).toContain(idUser("pembina@demo.racana-ipb.id"));
    expect(penerima).not.toContain(idUser("anggota@demo.racana-ipb.id"));

    // Kepala_Bidang mendapat notifikasi untuk Anggota di bidangnya.
    const huminfo = demoAnggota().anggota.filter((a) => a.bidangId === kabid.assignments.find((x) => x.role === "Kepala_Bidang")!.bidangId);
    expect(huminfo.length).toBeGreaterThan(0);
    const tertandaHuminfo = huminfo.filter((a) => hasil.deteksi.ditandai.includes(a.id));
    for (const a of tertandaHuminfo) expect(penerimaJudul(`${a.nama} ditandai tidak aktif`)).toContain(kabid.id);
  });

  it("tidak mengirim notifikasi ganda untuk Anggota yang sudah ditandai", async () => {
    const now = new Date();
    await recomputeKeaktifan(now);
    const sebelum = demoNotifikasi().notifikasi.filter((n) => n.judul.endsWith("ditandai tidak aktif")).length;
    const ulang = await recomputeKeaktifan(new Date(now.getTime() + 60_000));
    expect(ulang.deteksi.ditandai).toHaveLength(0);
    expect(demoNotifikasi().notifikasi.filter((n) => n.judul.endsWith("ditandai tidak aktif")).length).toBe(sebelum);
  });

  it("mencabut tanda dan mencatat tanggal pemulihan saat skor pulih dan tidak ada 3 Alpa terbaru (Req 13.4)", async () => {
    const now = new Date();
    const hendra = anggota("Hendra Gunawan");
    await recomputeKeaktifan(now);
    expect(await penandaAktif(hendra.id)).toBeDefined();

    // Hendra mulai hadir pada semua rapat dan menyelesaikan seluruh tugasnya tepat waktu.
    for (const p of demoRapat().presensi.filter((x) => x.anggotaId === hendra.id)) Object.assign(p, { status: "Hadir" });
    for (const t of demoTugas().tugas.filter((x) => x.penerimaId === hendra.id)) Object.assign(t, { status: "Diverifikasi", waktuSelesai: new Date(t.tenggat.getTime() - HARI_MS) });

    const hasil = await recomputeKeaktifan(new Date(now.getTime() + 86_400_000));
    expect(hasil.deteksi.dipulihkan).toContain(hendra.id);
    expect(await penandaAktif(hendra.id)).toBeUndefined();
    const riwayat = (await keaktifanRepo().listPenanda()).find((p) => p.anggotaId === hendra.id)!;
    expect(riwayat.aktif).toBe(false);
    expect(riwayat.dipulihkanPada).toEqual(new Date(now.getTime() + 86_400_000));
  });

  it("mengirim peringatan 'Mendekati batas 1 tahun tidak aktif' ke Ketua_DR, Pemangku_Adat, dan Pembina sekali per bulan (Req 13.5)", async () => {
    const now = new Date();
    const rizky = anggota("Rizky Firmansyah"); // tidak pernah hadir sejak bergabung (Okt 2023)
    const hasil = await recomputeKeaktifan(now);
    expect(hasil.deteksi.mendekatiSetahun).toContain(rizky.id);
    await prosesOutbox({ now });
    const judul = "Mendekati batas 1 tahun tidak aktif: Rizky Firmansyah";
    const penerima = penerimaJudul(judul);
    expect(penerima).toEqual(expect.arrayContaining([idUser("ketua@demo.racana-ipb.id"), idUser("adat@demo.racana-ipb.id"), idUser("pembina@demo.racana-ipb.id")]));
    expect(penerima).not.toContain(idUser("anggota@demo.racana-ipb.id"));

    await recomputeKeaktifan(new Date(now.getTime() + 60_000));
    await prosesOutbox({ now: new Date(now.getTime() + 120_000) });
    expect(penerimaJudul(judul)).toHaveLength(penerima.length);
  });
});

describe("halaman keaktifan dan bobot (demo)", () => {
  it("Keaktifan Saya memuat skor, rincian komponen, dan tren; peringkat mengikuti cakupan peran (Req 12.6)", async () => {
    const citra = sesi("anggota@demo.racana-ipb.id");
    const saya = await keaktifanSaya(citra);
    expect(saya.punyaProfil).toBe(true);
    expect(saya.skor).toBeGreaterThanOrEqual(0);
    expect(Object.keys(saya.nilai!).sort()).toEqual(["iuran", "kehadiran", "rekaKerja", "tugas"]);
    expect(saya.tren.length).toBeGreaterThanOrEqual(2);
    expect(saya.tren.at(-1)!.skor).toBe(saya.skor);

    const semua = await peringkatKeaktifan(ketua);
    const huminfo = await peringkatKeaktifan(kabid);
    expect(huminfo.baris.length).toBeGreaterThan(0);
    expect(huminfo.baris.length).toBeLessThan(semua.baris.length);
    expect(semua.baris.map((b) => b.skor)).toEqual([...semua.baris.map((b) => b.skor)].sort((a, b) => b - a));
  });

  it("mengubah bobot menghitung ulang skor seluruh Anggota; total selain 100% ditolak (Req 12.2)", async () => {
    const dasar = { ambangTidakAktif: "40", jendelaPenilaianHari: "90" };
    await expect(simpanPengaturanKeaktifan(admin, { ...dasar, kehadiran: "50", tugas: "30", rekaKerja: "15", iuran: "10" })).rejects.toBeInstanceOf(InputTidakValidError);

    const sebelum = recentDemoAudit().filter((a) => a.aksi === "keaktifan_dihitung_ulang").length;
    await simpanPengaturanKeaktifan(admin, { ...dasar, kehadiran: "100", tugas: "0", rekaKerja: "0", iuran: "0" });
    expect(recentDemoAudit().filter((a) => a.aksi === "keaktifan_dihitung_ulang").length).toBe(sebelum + 1);

    // Dengan bobot 100% kehadiran, skor mengikuti persentase kehadiran saja.
    const citra = await keaktifanSaya(sesi("anggota@demo.racana-ipb.id"));
    expect(citra.bobot.kehadiran).toBe(100);
    expect(citra.skor).toBe(Math.round(citra.nilai!.kehadiran));
  });
});
