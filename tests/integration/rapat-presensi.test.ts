/**
 * Integrasi Modul Rapat & Presensi pada mode demo (repositori memori): penjadwalan, Peserta_Wajib, alur
 * validate (berlaku, kedaluwarsa, rapat lain, ganda, bukan peserta), Izin, tutup sesi, pengingat, Risalah,
 * dan peringatan rapat bulanan. Tidak ada basis data atau jaringan.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_USERS, findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { buatKodePresensi } from "@/lib/domain/presensi";
import { presensiSecret } from "@/lib/env";
import { prosesOutbox } from "@/lib/notif";
import { InputTidakValidError } from "@/lib/services/errors";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { batalkanRapat, bukaSesi, buatRapat, statusSesi, tutupSesi } from "@/lib/services/rapat";
import { peringatanRapatBulanan } from "@/lib/services/rapat/cron";
import { ajukanIzin, catatPresensiKode, daftarIzinMasuk, koreksiPresensi, putuskanIzin } from "@/lib/services/rapat/presensi";
import { rapatRepo } from "@/lib/services/rapat/repo";
import { simpanRisalah } from "@/lib/services/rapat/risalah";
import { resetGagal } from "@/lib/services/rapat/throttle";
import { keInputWaktuWIB } from "@/lib/validation/rapat";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const sekretaris = sesi("sekretaris@demo.racana-ipb.id");
const kabidHuminfo = sesi("kabid.huminfo@demo.racana-ipb.id");
const anggota = sesi("anggota@demo.racana-ipb.id"); // Citra, bidang Diklat (bukan BPH)
const ketua = sesi("ketua@demo.racana-ipb.id");

const MENIT = 60_000;
const SECRET = presensiSecret();

/** Rapat dengan mulai relatif terhadap `now` (WIB), selesai 90 menit kemudian. */
function inputRapat(now: Date, over: Record<string, string> = {}, mulaiOffsetMenit = 0) {
  const mulai = new Date(now.getTime() + mulaiOffsetMenit * MENIT);
  return {
    jenisRapat: "Latihan",
    judul: "Latihan uji presensi",
    mulai: keInputWaktuWIB(mulai),
    selesai: keInputWaktuWIB(new Date(mulai.getTime() + 90 * MENIT)),
    lokasi: "Lapangan",
    tautan: "",
    agenda: "Agenda uji",
    bidangId: "",
    ...over,
  };
}

const kodeToken = (rapatId: string, now: Date) => buatKodePresensi(rapatId, now, SECRET);

beforeEach(() => {
  resetDemoStore();
  resetGagal();
});

describe("penjadwalan Rapat (Req 5)", () => {
  it("mengisi Peserta_Wajib otomatis menurut Jenis_Rapat", async () => {
    const now = new Date();
    const repo = rapatRepo();
    const ids = async (over: Record<string, string>) => (await repo.pesertaIds((await buatRapat(sekretaris, inputRapat(now, over, 120), now)).rapat.id)).length;

    const semuaAktif = await ids({ jenisRapat: "Musyawarah_Racana", judul: "Musyawarah uji" });
    const bph = await ids({ jenisRapat: "Rapat_BPH", judul: "BPH uji" });
    const pimpinan = await ids({ jenisRapat: "Rapat_Pimpinan", judul: "Pimpinan uji" });
    expect(bph).toBeGreaterThan(0);
    expect(pimpinan).toBeGreaterThan(bph); // BPH + Kepala Bidang Huminfo
    expect(semuaAktif).toBeGreaterThan(pimpinan);
  });

  it("Rapat Bidang memakai anggota bidang terkait dan Kepala Bidang hanya boleh menjadwalkan bidangnya", async () => {
    const now = new Date();
    const huminfoId = kabidHuminfo.assignments.find((a) => a.role === "Kepala_Bidang")!.bidangId!;
    const r = await buatRapat(kabidHuminfo, inputRapat(now, { jenisRapat: "Rapat_Bidang", bidangId: huminfoId, judul: "Bidang uji" }, 300), now);
    expect(r.jumlahPeserta).toBeGreaterThan(1);
    // Rapat BPH di luar bidangnya ditolak (Req 2.6) dan dicatat sebagai penolakan.
    await expect(buatRapat(kabidHuminfo, inputRapat(now, { jenisRapat: "Rapat_BPH" }, 300), now)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(buatRapat(anggota, inputRapat(now), now)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("mewajibkan jenis, judul, waktu, lokasi/tautan, dan agenda (Req 5.1)", async () => {
    const now = new Date();
    await expect(buatRapat(sekretaris, inputRapat(now, { judul: "", lokasi: "", agenda: "" }), now)).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(buatRapat(sekretaris, inputRapat(now, { lokasi: "", tautan: "" }), now)).rejects.toMatchObject({ fieldErrors: { lokasi: expect.any(String) } });
  });

  it("mengirim undangan dan menjadwalkan pengingat H-24/H-1; pengingat dibuang bila rapat dibatalkan (Req 5.3, 5.4, 5.6)", async () => {
    const now = new Date();
    const jauh = 3 * 24 * 60; // 3 hari lagi
    const r = (await buatRapat(sekretaris, inputRapat(now, { jenisRapat: "Rapat_BPH", judul: "BPH pengingat" }, jauh), now)).rapat;
    const store = demoNotifikasi();
    const undangan = store.notifikasi.filter((n) => n.judul === "Undangan: BPH pengingat");
    expect(undangan.length).toBeGreaterThan(0); // peserta BPH yang punya akun
    const pengingat = store.outbox.filter((o) => o.dedupeKey?.startsWith(`rapat:${r.id}:`));
    expect(pengingat.some((o) => o.dedupeKey?.includes(":h24:"))).toBe(true);
    expect(pengingat.some((o) => o.dedupeKey?.includes(":h1:"))).toBe(true);

    await batalkanRapat(sekretaris, { id: r.id, alasan: "Bentrok kegiatan fakultas" }, now);
    expect(store.notifikasi.some((n) => n.judul === "Rapat dibatalkan: BPH pengingat")).toBe(true);
    const sebelum = store.notifikasi.filter((n) => n.judul.startsWith("Pengingat:")).length;
    await prosesOutbox({ now: new Date(now.getTime() + (jauh + 1) * MENIT) });
    expect(store.notifikasi.filter((n) => n.judul.startsWith("Pengingat:")).length).toBe(sebelum);
  });

  it("pengingat terkirim untuk yang belum Izin dan tidak untuk yang sudah mengajukan Izin", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, { judul: "Latihan pengingat" }, 3 * 60), now)).rapat; // mulai 3 jam lagi → hanya H-1 terjadwal
    await ajukanIzin(anggota, { rapatId: r.id, jenis: "Izin", alasan: "Praktikum bentrok" });
    const store = demoNotifikasi();
    await prosesOutbox({ now: new Date(now.getTime() + 2 * 3_600_000 + MENIT) });
    const judul = "Pengingat: Latihan pengingat dimulai 1 jam lagi";
    const penerima = store.notifikasi.filter((n) => n.judul === judul).map((n) => n.userId);
    expect(penerima).toContain(ketua.id);
    expect(penerima).not.toContain(anggota.id);
  });
});

describe("alur validate presensi (Req 6)", () => {
  async function siapkan(offsetMulaiMenit = -5) {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, offsetMulaiMenit), now)).rapat;
    await bukaSesi(sekretaris, { rapatId: r.id });
    return { now, r };
  }

  it("kode QR berlaku → Hadir; kode berulang mempertahankan catatan pertama", async () => {
    const { now, r } = await siapkan();
    const hasil = await catatPresensiKode(anggota, { kode: kodeToken(r.id, now).tokenQr }, now);
    expect(hasil).toMatchObject({ ok: true, hasil: "dicatat", status: "Hadir" });
    const kedua = await catatPresensiKode(anggota, { kode: kodeToken(r.id, new Date(now.getTime() + 61_000)).tokenQr }, new Date(now.getTime() + 61_000));
    expect(kedua).toMatchObject({ ok: true, hasil: "sudah_tercatat", status: "Hadir" });
    const catatan = (await rapatRepo().presensiRapat(r.id)).filter((p) => p.anggotaId === anggota.anggotaId);
    expect(catatan).toHaveLength(1);
    expect(catatan[0]!.waktuPresensi?.getTime()).toBe(now.getTime());
  });

  it("kode 6 karakter tanpa rapatId dicocokkan ke sesi terbuka milik anggota", async () => {
    const { now, r } = await siapkan();
    const kode = kodeToken(r.id, now).kode;
    expect(await catatPresensiKode(anggota, { kode: kode.toLowerCase() }, now)).toMatchObject({ ok: true, status: "Hadir" });
  });

  it("lebih dari 15 menit setelah mulai → Terlambat (Req 6.3)", async () => {
    const { now, r } = await siapkan(-10);
    const telat = new Date(now.getTime() + 6 * MENIT); // 16 menit setelah mulai
    expect(await catatPresensiKode(anggota, { kode: kodeToken(r.id, telat).tokenQr }, telat)).toMatchObject({ ok: true, status: "Terlambat" });
  });

  it("kode kedaluwarsa atau milik rapat lain ditolak dengan pesan 'Kode presensi tidak berlaku' (Req 6.4)", async () => {
    const { now, r } = await siapkan();
    const lain = (await buatRapat(sekretaris, inputRapat(now, { judul: "Rapat lain" }, -5), now)).rapat;
    await bukaSesi(sekretaris, { rapatId: lain.id });
    const lama = kodeToken(r.id, new Date(now.getTime() - 120_000));
    expect(await catatPresensiKode(anggota, { kode: lama.tokenQr }, now)).toEqual({ ok: false, alasan: "tidak_berlaku", pesan: "Kode presensi tidak berlaku" });
    // Token sah rapat lain tetapi dikunci ke rapat ini → ditolak.
    expect(await catatPresensiKode(anggota, { kode: kodeToken(lain.id, now).tokenQr, rapatId: r.id }, now)).toMatchObject({ ok: false, alasan: "tidak_berlaku" });
    expect(await catatPresensiKode(anggota, { kode: "ZZZZZZ" }, now)).toMatchObject({ ok: false, alasan: "tidak_berlaku" });
  });

  it("sesi belum dibuka atau sudah ditutup → tidak berlaku", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, -5), now)).rapat;
    expect(await catatPresensiKode(anggota, { kode: kodeToken(r.id, now).tokenQr }, now)).toMatchObject({ ok: false, alasan: "tidak_berlaku" });
    await bukaSesi(sekretaris, { rapatId: r.id });
    await tutupSesi(sekretaris, { rapatId: r.id });
    expect(await catatPresensiKode(anggota, { kode: kodeToken(r.id, now).tokenQr }, now)).toMatchObject({ ok: false, alasan: "tidak_berlaku" });
  });

  it("hanya Peserta_Wajib yang dapat presensi", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, { jenisRapat: "Rapat_BPH", judul: "BPH tertutup" }, -5), now)).rapat;
    await bukaSesi(sekretaris, { rapatId: r.id });
    expect(await catatPresensiKode(anggota, { kode: kodeToken(r.id, now).tokenQr }, now)).toMatchObject({ ok: false, alasan: "bukan_peserta" });
    expect(await catatPresensiKode(ketua, { kode: kodeToken(r.id, now).tokenQr }, now)).toMatchObject({ ok: true, status: "Hadir" });
  });

  it("membatasi percobaan kode salah beruntun", async () => {
    const { now } = await siapkan();
    for (let i = 0; i < 8; i++) await catatPresensiKode(anggota, { kode: "ZZZZZZ" }, now);
    expect(await catatPresensiKode(anggota, { kode: "ZZZZZZ" }, now)).toMatchObject({ ok: false, alasan: "terlalu_banyak" });
  });

  it("tutup sesi mengisi Alpa sehingga jumlah status = jumlah Peserta_Wajib (Req 6.7, 8.3)", async () => {
    const { now, r } = await siapkan();
    await catatPresensiKode(anggota, { kode: kodeToken(r.id, now).tokenQr }, now);
    const hasil = await tutupSesi(sekretaris, { rapatId: r.id });
    const peserta = await rapatRepo().pesertaIds(r.id);
    const status = await rapatRepo().presensiRapat(r.id);
    expect(status).toHaveLength(peserta.length);
    expect(status.filter((s) => s.status === "Alpa")).toHaveLength(hasil.alpa);
    expect(hasil.alpa).toBe(peserta.length - 1);
    const s = await statusSesi(sekretaris, r.id);
    expect(s.sesi).toBe("ditutup");
    expect(s.kode).toBeNull();
    expect(s.rekap.belumPresensi).toBe(0);
  });

  it("statusSesi hanya memberi Kode_Presensi kepada penyelenggara berwenang dan memuat kode yang berlaku", async () => {
    const { now, r } = await siapkan();
    const s = await statusSesi(sekretaris, r.id, now);
    expect(s.kode?.kode).toBe(kodeToken(r.id, now).kode);
    await expect(statusSesi(anggota, r.id, now)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("koreksi manual wajib beralasan dan tercatat", async () => {
    const { now, r } = await siapkan();
    await tutupSesi(sekretaris, { rapatId: r.id });
    await expect(koreksiPresensi(sekretaris, { rapatId: r.id, anggotaId: anggota.anggotaId, status: "Hadir", alasan: "" }, now)).rejects.toBeInstanceOf(InputTidakValidError);
    await koreksiPresensi(sekretaris, { rapatId: r.id, anggotaId: anggota.anggotaId, status: "Hadir", alasan: "Gagal memindai, hadir di lokasi" }, now);
    const p = await rapatRepo().getPresensi(r.id, anggota.anggotaId!);
    expect(p).toMatchObject({ status: "Hadir", alasanKoreksi: "Gagal memindai, hadir di lokasi", dikoreksiOleh: sekretaris.id });
  });
});

describe("route /api/presensi/validate", () => {
  it("memetakan hasil ke status HTTP dan pesan", async () => {
    const sessionModul = await import("@/lib/authz/session");
    const spy = vi.spyOn(sessionModul, "getSessionUser");
    const { POST } = await import("@/app/api/presensi/validate/route");
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, -5), now)).rapat;
    await bukaSesi(sekretaris, { rapatId: r.id });
    const kirim = (body: unknown) => POST(new Request("http://localhost/api/presensi/validate", { method: "POST", body: JSON.stringify(body) }));

    spy.mockResolvedValue(null);
    expect((await kirim({ kode: "ABCDEF" })).status).toBe(401);

    spy.mockResolvedValue(anggota);
    const tolak = await kirim({ kode: "ZZZZZZ" });
    expect(tolak.status).toBe(400);
    expect(await tolak.json()).toMatchObject({ ok: false, pesan: "Kode presensi tidak berlaku" });
    expect((await kirim({ kode: "" })).status).toBe(400);

    const ok = await kirim({ kode: kodeToken(r.id, new Date()).tokenQr });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, status: "Hadir", hasil: "dicatat" });
    spy.mockRestore();
  });
});

describe("Izin ketidakhadiran (Req 7)", () => {
  it("diajukan → Menunggu, penyelenggara diberi tahu; disetujui → Status_Presensi sesuai jenis", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, 24 * 60), now)).rapat;
    const izin = await ajukanIzin(anggota, { rapatId: r.id, jenis: "Sakit", alasan: "Demam tinggi dan istirahat" });
    expect(izin.status).toBe("Menunggu");
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === sekretaris.id && n.judul.includes("mengajukan izin sakit"))).toBe(true);
    await expect(ajukanIzin(anggota, { rapatId: r.id, jenis: "Izin", alasan: "Pengajuan kedua" })).rejects.toThrow(/sudah mengajukan/);

    await putuskanIzin(sekretaris, { izinId: izin.id, keputusan: "setujui" });
    expect(await rapatRepo().getPresensi(r.id, anggota.anggotaId!)).toMatchObject({ status: "Sakit" });
    expect((await rapatRepo().getIzin(izin.id))!.status).toBe("Disetujui");
  });

  it("penolakan mewajibkan alasan dan mengirim notifikasi ke anggota (Req 7.4)", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, 24 * 60), now)).rapat;
    const izin = await ajukanIzin(anggota, { rapatId: r.id, jenis: "Izin", alasan: "Acara keluarga" });
    await expect(putuskanIzin(sekretaris, { izinId: izin.id, keputusan: "tolak" })).rejects.toBeInstanceOf(InputTidakValidError);
    await putuskanIzin(sekretaris, { izinId: izin.id, keputusan: "tolak", alasanTolak: "Rapat ini membutuhkan seluruh anggota" });
    expect((await rapatRepo().getIzin(izin.id))).toMatchObject({ status: "Ditolak", alasanTolak: "Rapat ini membutuhkan seluruh anggota" });
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === anggota.id && n.judul.startsWith("Izin ditolak") && n.isi === "Rapat ini membutuhkan seluruh anggota")).toBe(true);
    await expect(putuskanIzin(sekretaris, { izinId: izin.id, keputusan: "setujui" })).rejects.toThrow(/sudah diputuskan/);
  });

  it("izin setelah sesi ditutup ditandai 'Terlambat diajukan' dan tampil untuk diputuskan manual (Req 7.5)", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, -5), now)).rapat;
    await bukaSesi(sekretaris, { rapatId: r.id });
    await tutupSesi(sekretaris, { rapatId: r.id });
    const izin = await ajukanIzin(anggota, { rapatId: r.id, jenis: "Izin", alasan: "Lupa mengajukan sebelum rapat" });
    expect(izin.status).toBe("Terlambat_diajukan");
    expect((await daftarIzinMasuk(sekretaris)).menunggu.map((i) => i.id)).toContain(izin.id);
    await putuskanIzin(sekretaris, { izinId: izin.id, keputusan: "setujui" });
    expect(await rapatRepo().getPresensi(r.id, anggota.anggotaId!)).toMatchObject({ status: "Izin" });
    // Invarian tetap terjaga: satu status per Peserta_Wajib.
    expect(await rapatRepo().presensiRapat(r.id)).toHaveLength((await rapatRepo().pesertaIds(r.id)).length);
  });

  it("anggota bukan peserta atau tanpa izin tidak dapat mengajukan/memutuskan", async () => {
    const now = new Date();
    const bph = (await buatRapat(sekretaris, inputRapat(now, { jenisRapat: "Rapat_BPH", judul: "BPH" }, 24 * 60), now)).rapat;
    await expect(ajukanIzin(anggota, { rapatId: bph.id, jenis: "Izin", alasan: "Bukan peserta wajib" })).rejects.toThrow(/tidak termasuk peserta/);
    const latihan = (await buatRapat(sekretaris, inputRapat(now, {}, 24 * 60), now)).rapat;
    const izin = await ajukanIzin(anggota, { rapatId: latihan.id, jenis: "Izin", alasan: "Berhalangan hadir" });
    await expect(putuskanIzin(anggota, { izinId: izin.id, keputusan: "setujui" })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("Risalah_Rapat (Req 9)", () => {
  it("tindak lanjut → Tugas, terbit → notifikasi peserta, perubahan pasca-terbit → versi baru", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, { jenisRapat: "Rapat_BPH", judul: "BPH risalah" }, -120), now)).rapat;
    const penanggung = ketua.anggotaId!;
    const tenggat = keInputWaktuWIB(new Date(now.getTime() + 7 * 24 * 3_600_000)).slice(0, 10);

    const draf = await simpanRisalah(sekretaris, { rapatId: r.id, isi: "Draf risalah rapat BPH dengan satu keputusan.", tindakLanjut: JSON.stringify([{ uraian: "Susun laporan bulanan", penanggungJawabId: penanggung, tenggat }]) }, null, now);
    expect(draf).toMatchObject({ versi: 1, diterbitkan: false, tugasDibuat: 1 });
    const tugas = await rapatRepo().tugasRapat(r.id);
    expect(tugas).toHaveLength(1);
    expect(tugas[0]).toMatchObject({ judul: "Susun laporan bulanan", penerimaId: penanggung, rapatId: r.id, pemberiId: sekretaris.id, status: "Baru" });
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === ketua.id && n.judul === "Tugas baru: Susun laporan bulanan")).toBe(true);
    // Belum terbit: tidak ada notifikasi risalah dan tidak ada riwayat versi.
    expect(demoNotifikasi().notifikasi.some((n) => n.judul === "Risalah terbit: BPH risalah")).toBe(false);
    expect(await rapatRepo().versiRisalah((await rapatRepo().getRisalah(r.id))!.id)).toHaveLength(0);

    const terbit = await simpanRisalah(sekretaris, { rapatId: r.id, isi: "Risalah final rapat BPH: keputusan satu dan dua.", terbitkan: "on" }, null, now);
    expect(terbit).toMatchObject({ diterbitkan: true, barusajaTerbit: true });
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === ketua.id && n.judul === "Risalah terbit: BPH risalah")).toBe(true);

    const ubah = await simpanRisalah(sekretaris, { rapatId: r.id, isi: "Risalah final rapat BPH: keputusan satu, dua, dan koreksi tiga." }, null, now);
    expect(ubah).toMatchObject({ versi: 2, diterbitkan: true, barusajaTerbit: false });
    const versi = await rapatRepo().versiRisalah((await rapatRepo().getRisalah(r.id))!.id);
    expect(versi.map((v) => v.versi)).toEqual([2, 1]);
    expect(versi[1]!.isi).toContain("keputusan satu dan dua");
    // Tanpa perubahan isi → tidak membuat versi baru.
    await simpanRisalah(sekretaris, { rapatId: r.id, isi: "Risalah final rapat BPH: keputusan satu, dua, dan koreksi tiga." }, null, now);
    expect(await rapatRepo().versiRisalah((await rapatRepo().getRisalah(r.id))!.id)).toHaveLength(2);
  });

  it("menolak butir tindak lanjut tak valid dan pengguna tanpa wewenang", async () => {
    const now = new Date();
    const r = (await buatRapat(sekretaris, inputRapat(now, {}, -60), now)).rapat;
    const lalu = "2020-01-01";
    await expect(simpanRisalah(sekretaris, { rapatId: r.id, isi: "Risalah uji panjang cukup.", tindakLanjut: JSON.stringify([{ uraian: "Tugas lama", penanggungJawabId: ketua.anggotaId, tenggat: lalu }]) }, null, now)).rejects.toThrow(/masa lalu/);
    await expect(simpanRisalah(anggota, { rapatId: r.id, isi: "Risalah uji panjang cukup." }, null, now)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await rapatRepo().tugasRapat(r.id)).toHaveLength(0);
  });
});

describe("peringatan rapat bulanan (Req 5.5)", () => {
  it("mulai tanggal 20 bulan tanpa rapat wajib → peringatan ke penanggung jawab, idempoten per bulan", async () => {
    const jauh = new Date("2031-03-25T03:00:00Z");
    const hasil = await peringatanRapatBulanan(jauh);
    expect(hasil.kurang).toBeGreaterThanOrEqual(2 + 4); // BPH + Pimpinan + 4 bidang non-BPH
    expect(hasil.penerima).toBeGreaterThan(0);
    const ulang = await peringatanRapatBulanan(jauh);
    expect(ulang.penerima).toBe(0);
    await prosesOutbox({ now: jauh });
    const judul = demoNotifikasi().notifikasi.filter((n) => n.judul.startsWith("Belum ada Rapat BPH"));
    expect(judul.map((n) => n.userId)).toContain(sekretaris.id);
    expect(judul.map((n) => n.userId)).toContain(ketua.id);
    // Sebelum tanggal 20 tidak ada peringatan.
    expect((await peringatanRapatBulanan(new Date("2031-04-10T03:00:00Z"))).kurang).toBe(0);
  });

  it("tidak memperingatkan bila rapat wajib bulan itu sudah dijadwalkan", async () => {
    const t = new Date("2031-05-21T03:00:00Z");
    const mulaiRapat = (judul: string, over: Record<string, string>) => buatRapat(sekretaris, inputRapat(t, { judul, ...over }, 24 * 60), t);
    await mulaiRapat("BPH Mei", { jenisRapat: "Rapat_BPH" });
    await mulaiRapat("Pimpinan Mei", { jenisRapat: "Rapat_Pimpinan" });
    const hasil = await peringatanRapatBulanan(t);
    expect(hasil.kurang).toBe(4); // tinggal Rapat Bidang untuk 4 bidang
  });
});

describe("akun demo", () => {
  it("setiap akun Anggota demo tertaut ke profil (ID sama)", () => {
    for (const u of DEMO_USERS.filter((x) => x.roles.some((r) => r.role === "Anggota"))) expect(demoSessionUser(u).anggotaId).toBe(u.id);
  });
});
