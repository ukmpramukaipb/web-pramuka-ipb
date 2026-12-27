/**
 * Integrasi Modul_Pesan, Tindak_Lanjut_Pembinaan, pertemuan pembinaan, Persetujuan Pembina, dan dasbor pada mode demo
 * (tugas 17.4, 17.5; Req 15.6, 16.1–16.6). Tidak ada basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { recentDemoAudit } from "@/lib/audit";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { prosesOutbox } from "@/lib/notif";
import type { EmailMessage } from "@/lib/notif/email";
import { dasborKetua, dasborPembina } from "@/lib/services/dasbor";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { InputTidakValidError } from "@/lib/services/errors";
import { hitungUntuk, recomputeKeaktifan } from "@/lib/services/keaktifan";
import { anggotaRepo } from "@/lib/services/anggota/repo";
import { hariIni } from "@/lib/services/organisasi/types";
import { catatTindakLanjut, daftarPersetujuan, daftarTidakAktif, jadwalkanPertemuan, putuskanPersetujuan } from "@/lib/services/pembinaan";
import { bukaPercakapan, balasPesan, kirimPesan, percakapanSaya } from "@/lib/services/pesan";
import { rapatRepo } from "@/lib/services/rapat/repo";
import { adalahPertemuanPembinaan } from "@/lib/services/rapat/types";
import { keInputWaktuWIB } from "@/lib/validation/rapat";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const idUser = (email: string) => findDemoUserByEmail(email)!.id;
const pembina = sesi("pembina@demo.racana-ipb.id");
const ketua = sesi("ketua@demo.racana-ipb.id");
const hendra = sesi("hendra@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");
const dimas = sesi("reka@demo.racana-ipb.id");
const bendahara = sesi("bendahara@demo.racana-ipb.id");

const anggota = (nama: string) => demoAnggota().anggota.find((a) => a.nama === nama)!;
const MENIT = 60_000;
const HARI = 24 * 60 * MENIT;

beforeEach(() => resetDemoStore());

describe("pesan tunggal dan massal (Req 16.1, 16.2)", () => {
  it("pesan massal menghasilkan satu percakapan TERPISAH per penerima dengan isi sama, notifikasi, dan email", async () => {
    const penerima = [hendra, citra, dimas];
    const sebelum = (await percakapanSaya(pembina)).items.length;
    const hasil = await kirimPesan(pembina, { anggotaIds: JSON.stringify(penerima.map((p) => p.anggotaId)), judul: "Kami menunggumu kembali", isi: "Halo, kabari kami kalau ada kendala ya." });

    expect(hasil.jumlah).toBe(3);
    expect(new Set(hasil.percakapanIds).size).toBe(3);
    expect((await percakapanSaya(pembina)).items).toHaveLength(sebelum + 3);

    for (const [i, p] of penerima.entries()) {
      const ringkas = (await percakapanSaya(p)).items.find((c) => c.id === hasil.percakapanIds[i]);
      expect(ringkas).toMatchObject({ judul: "Kami menunggumu kembali", belumDibaca: 1, lawan: [pembina.nama] });
      const detail = await bukaPercakapan(p, hasil.percakapanIds[i]!);
      // Setiap percakapan hanya berisi pengirim dan SATU penerima.
      expect(detail.lawan).toEqual([pembina.nama]);
      expect(detail.pesan).toHaveLength(1);
      expect(detail.pesan[0]!.isi).toBe("Halo, kabari kami kalau ada kendala ya.");
    }

    // Notifikasi in-app untuk setiap penerima (kategori pesan) dan email diantrekan tanpa memeriksa preferensi.
    const notif = demoNotifikasi().notifikasi.filter((n) => n.kategori === "pesan" && n.judul === `Pesan baru dari ${pembina.nama}`);
    expect(notif.map((n) => n.userId).sort()).toEqual(penerima.map((p) => p.id).sort());
    expect(notif.every((n) => n.tautan?.startsWith("/anggota/pesan?c="))).toBe(true);
    const terkirim: EmailMessage[] = [];
    await prosesOutbox({ sender: async (m) => (terkirim.push(m), { ok: true }) });
    expect(terkirim.filter((m) => m.subject.includes("Pesan baru dari")).map((m) => m.to).sort()).toEqual(penerima.map((p) => p.email).sort());
  });

  it("pesan tunggal ke satu Anggota tidak aktif membuat satu percakapan", async () => {
    const hasil = await kirimPesan(pembina, { anggotaIds: anggota("Hendra Gunawan").id, judul: "Apa kabar?", isi: "Kami peduli padamu." });
    expect(hasil).toMatchObject({ jumlah: 1 });
    expect(hasil.percakapanIds).toHaveLength(1);
  });

  it("menolak Anggota tanpa akun, daftar kosong, dan pengirim tanpa izin", async () => {
    await expect(kirimPesan(pembina, { anggotaIds: anggota("Rizky Firmansyah").id, judul: "Halo", isi: "Pesan uji." })).rejects.toThrow(/belum memiliki akun/);
    await expect(kirimPesan(pembina, { anggotaIds: "[]", judul: "Halo", isi: "Pesan uji." })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(kirimPesan(citra, { anggotaIds: hendra.anggotaId, judul: "Halo", isi: "Pesan uji." })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(kirimPesan(bendahara, { anggotaIds: hendra.anggotaId, judul: "Halo", isi: "Pesan uji." })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("pembatasan akses percakapan (Req 16.6)", () => {
  it("hanya peserta yang dapat membuka dan membalas; non-peserta ditolak dan dicatat di Log Audit", async () => {
    const { percakapanIds } = await kirimPesan(pembina, { anggotaIds: hendra.anggotaId, judul: "Rahasia", isi: "Isi percakapan pribadi." });
    const id = percakapanIds[0]!;

    // Peserta: pengirim dan penerima.
    await expect(bukaPercakapan(pembina, id)).resolves.toMatchObject({ judul: "Rahasia" });
    await expect(bukaPercakapan(hendra, id)).resolves.toMatchObject({ judul: "Rahasia" });

    // Non-peserta, termasuk Ketua_DR dan Anggota lain, ditolak di baca dan balas.
    const sebelumAudit = recentDemoAudit().filter((a) => a.aksi === "akses_ditolak").length;
    for (const orang of [ketua, citra, dimas, bendahara]) {
      await expect(bukaPercakapan(orang, id)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(balasPesan(orang, { percakapanId: id, isi: "Menyusup." })).rejects.toBeInstanceOf(ForbiddenError);
      expect((await percakapanSaya(orang)).items.some((c) => c.id === id)).toBe(false);
    }
    expect(recentDemoAudit().filter((a) => a.aksi === "akses_ditolak").length).toBe(sebelumAudit + 8);

    // Percakapan yang tidak ada tidak dibedakan dari yang bukan milik pengguna.
    await expect(bukaPercakapan(hendra, "00000000-0000-4000-8000-00000000dead")).rejects.toBeInstanceOf(ForbiddenError);
    // Isi tidak berubah oleh upaya menyusup.
    expect((await bukaPercakapan(pembina, id)).pesan).toHaveLength(1);
  });
});

describe("balasan (Req 16.3)", () => {
  it("balasan tampil pada percakapan yang sama dan mengirim notifikasi ke pengirim awal", async () => {
    const { percakapanIds } = await kirimPesan(pembina, { anggotaIds: hendra.anggotaId, judul: "Apa kabar?", isi: "Kami peduli padamu." });
    const id = percakapanIds[0]!;
    await balasPesan(hendra, { percakapanId: id, isi: "Terima kasih, Pak. Saya sedang padat skripsi." });

    const detail = await bukaPercakapan(pembina, id);
    expect(detail.pesan.map((m) => [m.pengirimNama, m.milikSaya])).toEqual([
      [pembina.nama, true],
      [hendra.nama, false],
    ]);
    const notif = demoNotifikasi().notifikasi.filter((n) => n.userId === pembina.id && n.judul === `Balasan dari ${hendra.nama}`);
    expect(notif).toHaveLength(1);
    expect(notif[0]).toMatchObject({ kategori: "pesan", tautan: `/pembina/pesan?c=${id}` });
    // Balasan kosong ditolak validasi.
    await expect(balasPesan(hendra, { percakapanId: id, isi: "   " })).rejects.toBeInstanceOf(InputTidakValidError);
  });

  it("membuka percakapan menandainya terbaca", async () => {
    const { percakapanIds } = await kirimPesan(pembina, { anggotaIds: hendra.anggotaId, judul: "Apa kabar?", isi: "Kami peduli padamu." });
    const id = percakapanIds[0]!;
    expect((await percakapanSaya(hendra)).belumDibaca).toBeGreaterThanOrEqual(1);
    await bukaPercakapan(hendra, id);
    expect((await percakapanSaya(hendra)).items.find((c) => c.id === id)?.belumDibaca).toBe(0);
  });
});

describe("Tindak_Lanjut_Pembinaan dan pertemuan (Req 16.4, 16.5)", () => {
  it("menyimpan tanggal, bentuk, ringkasan, dan hasil; menolak tanggal masa depan dan peran tanpa izin", async () => {
    const hendraId = anggota("Hendra Gunawan").id;
    const r = await catatTindakLanjut(pembina, { anggotaId: hendraId, tanggal: hariIni(), bentuk: "telepon", ringkasan: "Ditelepon, bersedia hadir latihan Sabtu.", hasil: "berkomitmen" });
    expect(r.nama).toBe("Hendra Gunawan");
    const terakhir = (await anggotaRepo().listTindakLanjut(hendraId))[0]!;
    expect(terakhir).toMatchObject({ bentuk: "telepon", hasil: "berkomitmen", tanggal: hariIni(), olehId: pembina.id });

    const besok = new Date(Date.now() + 2 * HARI).toISOString().slice(0, 10);
    await expect(catatTindakLanjut(ketua, { anggotaId: hendraId, tanggal: besok, bentuk: "pesan", ringkasan: "Ringkasan cukup panjang.", hasil: "lainnya" })).rejects.toThrow(/masa depan/);
    await expect(catatTindakLanjut(citra, { anggotaId: hendraId, tanggal: hariIni(), bentuk: "pesan", ringkasan: "Ringkasan cukup panjang.", hasil: "lainnya" })).rejects.toBeInstanceOf(ForbiddenError);
    // Ketua_DR boleh mencatat (Req 16.4).
    await expect(catatTindakLanjut(ketua, { anggotaId: hendraId, tanggal: hariIni(), bentuk: "pertemuan", ringkasan: "Bertemu di sekretariat.", hasil: "lainnya" })).resolves.toBeDefined();
  });

  it("menjadwalkan pertemuan sebagai Rapat dengan Anggota sebagai peserta dan mengirim undangan", async () => {
    const hendraId = anggota("Hendra Gunawan").id;
    const mulai = new Date(Date.now() + 3 * HARI);
    const r = await jadwalkanPertemuan(pembina, { anggotaId: hendraId, mulai: keInputWaktuWIB(mulai), durasi: "45", lokasi: "Sekretariat Racana", tautan: "", agenda: "Ngobrol santai." });
    expect(r).toMatchObject({ nama: "Hendra Gunawan", diundang: true });
    const rapat = (await rapatRepo().get(r.rapatId))!;
    expect(rapat).toMatchObject({ status: "terjadwal", dibuatOleh: pembina.id, lokasi: "Sekretariat Racana" });
    expect(adalahPertemuanPembinaan(rapat)).toBe(true);
    expect(rapat.selesai!.getTime() - rapat.mulai.getTime()).toBe(45 * MENIT);
    expect(await rapatRepo().pesertaIds(r.rapatId)).toEqual([hendraId]);
    const undangan = demoNotifikasi().notifikasi.filter((n) => n.userId === hendra.id && n.judul.startsWith("Undangan: pertemuan dengan"));
    expect(undangan).toHaveLength(1);
    expect(undangan[0]!.tautan).toBe(`/anggota/kalender/${r.rapatId}`);

    await expect(jadwalkanPertemuan(pembina, { anggotaId: hendraId, mulai: keInputWaktuWIB(new Date(Date.now() - HARI)), durasi: "45", lokasi: "Sekretariat", tautan: "", agenda: "Ngobrol." })).rejects.toThrow(/masa depan/);
    await expect(jadwalkanPertemuan(pembina, { anggotaId: hendraId, mulai: keInputWaktuWIB(mulai), durasi: "45", lokasi: "", tautan: "", agenda: "Ngobrol." })).rejects.toBeInstanceOf(InputTidakValidError);
  });

  it("pertemuan pembinaan tidak mengubah Skor_Keaktifan Anggota", async () => {
    const a = anggota("Hendra Gunawan");
    const { hasil: sebelum } = await hitungUntuk([a], new Date());
    const mulai = new Date(Date.now() + HARI);
    const { rapatId } = await jadwalkanPertemuan(pembina, { anggotaId: a.id, mulai: keInputWaktuWIB(mulai), durasi: "30", lokasi: "Sekretariat", tautan: "", agenda: "Ngobrol." });
    await rapatRepo().update(rapatId, { status: "selesai" });
    const { hasil: sesudah } = await hitungUntuk([a], new Date(Date.now() + 2 * HARI));
    expect(sesudah[0]!.mentah.rapatWajib).toBe(sebelum[0]!.mentah.rapatWajib);
  });
});

describe("Persetujuan Pembina (Req 15.6, 13.6)", () => {
  it("mencatat keputusan beserta catatan dan memberi tahu pengaju; keputusan sekali saja", async () => {
    const { menunggu } = await daftarPersetujuan(pembina);
    expect(menunggu.length).toBeGreaterThan(0);
    expect(new Set(menunggu.map((p) => p.jenis))).toEqual(new Set(["pemberhentian", "rehabilitasi", "pelantikan_pandega", "penghargaan"]));
    const target = menunggu.find((p) => p.jenis === "penghargaan")!;
    await putuskanPersetujuan(pembina, { id: target.id, keputusan: "setujui", catatan: "Layak menerima penghargaan." });

    const sesudah = await daftarPersetujuan(pembina);
    expect(sesudah.menunggu.some((p) => p.id === target.id)).toBe(false);
    expect(sesudah.diputuskan.find((p) => p.id === target.id)).toMatchObject({ status: "Disetujui", catatanKeputusan: "Layak menerima penghargaan.", diputuskanOleh: pembina.nama });
    const notif = demoNotifikasi().notifikasi.filter((n) => n.userId === idUser("ketua@demo.racana-ipb.id") && n.kategori === "persetujuan" && n.isi === "Layak menerima penghargaan.");
    expect(notif).toHaveLength(1);
    expect(recentDemoAudit().some((a) => a.aksi === "persetujuan_pembina_diputuskan" && a.entitasId === target.id)).toBe(true);

    await expect(putuskanPersetujuan(pembina, { id: target.id, keputusan: "tolak", catatan: "Berubah pikiran." })).rejects.toThrow(/sudah diputuskan/);
    await expect(putuskanPersetujuan(pembina, { id: menunggu[0]!.id, keputusan: "tolak", catatan: "" })).rejects.toBeInstanceOf(InputTidakValidError);
    await expect(putuskanPersetujuan(ketua, { id: menunggu[1]!.id, keputusan: "setujui", catatan: "Saya setuju." })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(daftarPersetujuan(ketua)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("dasbor (Req 14, 15.1–15.4, 18.6)", () => {
  it("dasbor Ketua memuat per Bidang kehadiran, proker, tugas terlambat, skor; LPJ terlambat; dan hanya untuk Ketua_DR", async () => {
    const d = await dasborKetua(ketua);
    expect(d.kartu.length).toBe(5);
    for (const b of d.kartu) {
      expect(b.proker.disahkan + b.proker.belum).toBe(b.proker.total);
      if (b.kehadiranPersen !== null) expect(b.kehadiranPersen).toBeGreaterThanOrEqual(0);
      if (b.kehadiranPersen !== null) expect(b.kehadiranPersen).toBeLessThanOrEqual(100);
    }
    expect(d.kartu.reduce((s, b) => s + b.tugasTerlambat, 0)).toBeGreaterThan(0);
    expect(d.lpjTerlambat.every((l) => /^Unggah LPJ/.test(l.judul) && l.hariTerlambat >= 1)).toBe(true);
    expect(d.keuangan.bukuKas).toHaveLength(4);
    expect(d.tidakAktif.map((b) => b.nama)).toContain("Hendra Gunawan");
    await expect(dasborKetua(pembina)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(dasborKetua(bendahara)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("daftar tidak aktif menampilkan tindak lanjut terakhir dan penanda akun", async () => {
    await recomputeKeaktifan(new Date());
    const d = await daftarTidakAktif(pembina);
    const h = d.baris.find((b) => b.nama === "Hendra Gunawan")!;
    expect(h).toMatchObject({ punyaAkun: true });
    expect(h.terakhir).toMatchObject({ bentuk: "telepon", hasil: "berkomitmen" });
    expect(d.baris.find((b) => b.nama === "Rizky Firmansyah")?.punyaAkun).toBe(false);
  });

  it("dasbor Pembina memuat jenjang, tren 6 bulan, kegiatan berlangsung, progres bidang, dan keuangan baca saja", async () => {
    const d = await dasborPembina(pembina);
    expect(d.jenjang.tamu + d.jenjang.calon_pandega + d.jenjang.pandega).toBe(d.totalAnggota);
    expect(d.tren).toHaveLength(6);
    expect(d.tren.filter((t) => t.persen !== null).length).toBeGreaterThanOrEqual(3);
    expect(d.kegiatan.length).toBeGreaterThan(0);
    expect(d.kegiatan[0]!.hadir).not.toBeNull();
    expect(d.progres).toHaveLength(5);
    expect(d.keuangan.cashflow).toHaveLength(6);
    expect(d.tidakAktif).toBeGreaterThan(0);
    await expect(dasborPembina(ketua)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
