/**
 * Kegiatan dan Tugas (tugas 13.5): tenggat Tugas otomatis pasca-kegiatan dan Delegasi_Racana (Req 10.5, 10.7),
 * transisi status Kegiatan, penandaan Terlambat beserta notifikasinya (Req 11.4), dan ringkasan kinerja (Req 11.5).
 * Mode demo (repositori memori), tanpa basis data atau jaringan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { ForbiddenError } from "@/lib/authz/can";
import { demoSessionUser } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { harusDitandaiTerlambat, ringkasKinerja, tenggatSetelah, transisiKegiatanBoleh, tugasDelegasi, tugasPascaKegiatan } from "@/lib/domain/kegiatan";
import { HARI_MS } from "@/lib/domain/waktu";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { DEMO_KEGIATAN } from "@/lib/services/demo/seed/kegiatan";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";
import { AksiDitolakError } from "@/lib/services/errors";
import { tambahDelegasi, ubahStatusKegiatan } from "@/lib/services/kegiatan";
import { kegiatanRepo } from "@/lib/services/kegiatan/repo";
import { buatTugas, tandaiSelesai, tandaiTugasTerlambat, verifikasiTugas } from "@/lib/services/tugas";
import { tugasRepo } from "@/lib/services/tugas/repo";
import { keInputWaktuWIB } from "@/lib/validation/rapat";

const sesi = (email: string): SessionUser => demoSessionUser(findDemoUserByEmail(email)!);
const ketua = sesi("ketua@demo.racana-ipb.id");
const reka = sesi("reka@demo.racana-ipb.id");
const citra = sesi("anggota@demo.racana-ipb.id");

const A = (nama: string) => demoAnggota().anggota.find((a) => a.nama === nama)!;

beforeEach(() => resetDemoStore());

describe("tenggat Tugas otomatis (domain)", () => {
  it("menetapkan tenggat 23.59 WIB pada hari ke-N setelah tanggal selesai", () => {
    expect(tenggatSetelah("2026-03-10", 7).toISOString()).toBe("2026-03-17T16:59:00.000Z");
    // Melewati akhir bulan dan tahun.
    expect(tenggatSetelah("2026-12-20", 30).toISOString()).toBe("2027-01-19T16:59:00.000Z");
    expect(() => tenggatSetelah("10/03/2026", 7)).toThrow(RangeError);
  });

  it("Kegiatan Selesai → Rapat Evaluasi H+7 dan Unggah LPJ H+30 (Req 10.5)", () => {
    const [evaluasi, lpj] = tugasPascaKegiatan("2026-05-02");
    expect(evaluasi).toMatchObject({ judul: "Rapat Evaluasi Reka Kerja", tenggat: tenggatSetelah("2026-05-02", 7) });
    expect(lpj).toMatchObject({ judul: "Unggah LPJ Kegiatan", tenggat: tenggatSetelah("2026-05-02", 30) });
    expect((lpj!.tenggat.getTime() - evaluasi!.tenggat.getTime()) / HARI_MS).toBe(23);
  });

  it("Delegasi_Racana → Unggah LPJ Delegasi H+21 (Req 10.7)", () => {
    const t = tugasDelegasi("2026-08-17");
    expect(t.judul).toBe("Unggah LPJ Delegasi");
    expect(t.tenggat.toISOString()).toBe("2026-09-07T16:59:00.000Z");
  });

  it("hanya transisi berurutan yang sah; Selesai dan Dibatalkan final (Req 10.4)", () => {
    expect(transisiKegiatanBoleh("Direncanakan", "Persiapan")).toBe(true);
    expect(transisiKegiatanBoleh("Berlangsung", "Selesai")).toBe(true);
    expect(transisiKegiatanBoleh("Direncanakan", "Selesai")).toBe(false);
    expect(transisiKegiatanBoleh("Selesai", "Berlangsung")).toBe(false);
    expect(transisiKegiatanBoleh("Dibatalkan", "Persiapan")).toBe(false);
  });
});

describe("penandaan Terlambat dan ringkasan (domain)", () => {
  const tenggat = new Date("2026-06-10T16:59:00Z");
  it("hanya Tugas Baru yang melewati tenggat yang ditandai Terlambat (Req 11.4)", () => {
    const sesudah = new Date(tenggat.getTime() + 1);
    expect(harusDitandaiTerlambat({ status: "Baru", tenggat }, sesudah)).toBe(true);
    expect(harusDitandaiTerlambat({ status: "Baru", tenggat }, tenggat)).toBe(false);
    expect(harusDitandaiTerlambat({ status: "Terlambat", tenggat }, sesudah)).toBe(false);
    expect(harusDitandaiTerlambat({ status: "Selesai_menunggu_verifikasi", tenggat }, sesudah)).toBe(false);
    expect(harusDitandaiTerlambat({ status: "Diverifikasi", tenggat }, sesudah)).toBe(false);
  });

  it("meringkas diterima, tepat waktu, terlambat, dan belum selesai dalam jendela (Req 11.5)", () => {
    const awal = new Date("2026-06-01T00:00:00Z");
    const t = (hari: number, selesaiJam: number | null) => {
      const tg = new Date(awal.getTime() + hari * HARI_MS);
      return { status: "Baru" as const, tenggat: tg, waktuSelesai: selesaiJam === null ? null : new Date(tg.getTime() + selesaiJam * 3_600_000) };
    };
    const hasil = ringkasKinerja([t(1, -2), t(2, 5), t(3, null), t(4, 0), t(-5, null)], awal);
    expect(hasil).toEqual({ diterima: 4, selesaiTepatWaktu: 2, selesaiTerlambat: 1, belumSelesai: 1 });
  });
});

describe("Kegiatan Selesai dan Delegasi membuat Tugas (demo)", () => {
  it("mengubah Kegiatan ke Selesai membuat dua Tugas bagi Ketua Reka Kerja dan memberi tahu", async () => {
    const now = new Date();
    const k = (await kegiatanRepo().getKegiatan(DEMO_KEGIATAN.baktiDesa))!;
    expect(k.status).toBe("Berlangsung");
    const hasil = await ubahStatusKegiatan(reka, { id: k.id, status: "Selesai" }, now);
    expect(hasil.tugasDibuat).toBe(2);

    const tugas = (await tugasRepo().list({ kegiatanId: k.id, penerimaId: k.ketuaRekaId! })).filter((t) => t.judul.endsWith(k.nama));
    const evaluasi = tugas.find((t) => t.judul.startsWith("Rapat Evaluasi Reka Kerja"))!;
    const lpj = tugas.find((t) => t.judul.startsWith("Unggah LPJ Kegiatan"))!;
    expect(evaluasi.tenggat).toEqual(tenggatSetelah(k.selesai, 7));
    expect(lpj.tenggat).toEqual(tenggatSetelah(k.selesai, 30));
    expect(evaluasi.status).toBe("Baru");
    expect(demoNotifikasi().notifikasi.filter((n) => n.userId === reka.id && n.judul.startsWith("Tugas baru: Unggah LPJ Kegiatan"))).toHaveLength(1);

    // Selesai bersifat final: tidak dapat diubah lagi dan tidak menggandakan Tugas.
    await expect(ubahStatusKegiatan(reka, { id: k.id, status: "Berlangsung" }, now)).rejects.toBeInstanceOf(AksiDitolakError);
    expect((await tugasRepo().list({ kegiatanId: k.id })).filter((t) => t.judul.startsWith("Unggah LPJ Kegiatan"))).toHaveLength(1);
  });

  it("hanya pengelola yang boleh mengubah status; penolakan dicatat", async () => {
    await expect(ubahStatusKegiatan(citra, { id: DEMO_KEGIATAN.baktiDesa, status: "Selesai" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("menunjuk Delegasi membuat Tugas LPJ Delegasi bertenggat 21 hari setelah kegiatan selesai", async () => {
    const delegasi = A("Yoga Pratama Putra");
    const { tugas } = await tambahDelegasi(ketua, { namaKegiatanLuar: "Kemah Pandega Nasional", anggotaId: delegasi.id, tanggalSelesai: "2027-02-10" });
    expect(tugas).not.toBeNull();
    expect(tugas!.judul).toBe("Unggah LPJ Delegasi: Kemah Pandega Nasional");
    expect(tugas!.tenggat).toEqual(tenggatSetelah("2027-02-10", 21));
    expect(tugas!.penerimaId).toBe(delegasi.id);
  });
});

describe("alur Tugas dan cron Terlambat (demo)", () => {
  const input = (now: Date, over: Record<string, string> = {}) => ({
    judul: "Siapkan tenda regu",
    deskripsi: "",
    penerimaId: citra.anggotaId!,
    tenggat: keInputWaktuWIB(new Date(now.getTime() + 2 * HARI_MS)),
    kegiatanId: DEMO_KEGIATAN.baktiDesa,
    bidangId: "",
    ...over,
  });

  it("mewajibkan Kegiatan atau Bidang terkait dan memberi tahu penerima (Req 11.1, 11.2)", async () => {
    const now = new Date();
    await expect(buatTugas(reka, input(now, { kegiatanId: "" }), now)).rejects.toMatchObject({ fieldErrors: { bidangId: expect.any(String) } });
    const t = await buatTugas(reka, input(now), now);
    expect(t.status).toBe("Baru");
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === citra.id && n.judul === "Tugas baru: Siapkan tenda regu")).toBe(true);
    // Ketua Reka Kerja tidak berwenang atas kegiatan lain.
    await expect(buatTugas(reka, input(now, { kegiatanId: DEMO_KEGIATAN.pelatihanDasar }), now)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("menandai Terlambat setelah tenggat dan memberi tahu penerima serta pemberi; hasil idempoten (Req 11.4)", async () => {
    const now = new Date();
    const t = await buatTugas(reka, input(now), now);
    const sesudahTenggat = new Date(t.tenggat.getTime() + 60_000);

    await tandaiTugasTerlambat(new Date(t.tenggat.getTime() - 60_000));
    expect((await tugasRepo().get(t.id))!.status).toBe("Baru"); // belum lewat tenggat

    const hasil = await tandaiTugasTerlambat(sesudahTenggat);
    expect(hasil.ditandai).toBeGreaterThanOrEqual(1);
    expect((await tugasRepo().get(t.id))!.status).toBe("Terlambat");
    const judul = "Tugas terlambat: Siapkan tenda regu";
    const penerima = demoNotifikasi().notifikasi.filter((n) => n.judul === judul).map((n) => n.userId);
    expect(penerima).toContain(citra.id);
    expect(penerima).toContain(reka.id);

    const ulang = await tandaiTugasTerlambat(sesudahTenggat);
    expect(ulang.ditandai).toBe(0);
    expect(demoNotifikasi().notifikasi.filter((n) => n.judul === judul)).toHaveLength(penerima.length);
  });

  it("penerima menandai selesai → pemberi memverifikasi dengan nilai 1–5 (Req 11.3, 11.6)", async () => {
    const now = new Date();
    const t = await buatTugas(reka, input(now), now);
    await expect(tandaiSelesai(reka, { id: t.id }, now)).rejects.toBeInstanceOf(ForbiddenError); // bukan penerima
    await tandaiSelesai(citra, { id: t.id }, now);
    const selesai = (await tugasRepo().get(t.id))!;
    expect(selesai.status).toBe("Selesai_menunggu_verifikasi");
    expect(selesai.waktuSelesai).toEqual(now);
    expect(demoNotifikasi().notifikasi.some((n) => n.userId === reka.id && n.judul === "Verifikasi tugas: Siapkan tenda regu")).toBe(true);

    await expect(verifikasiTugas(reka, { id: t.id, nilai: "6", catatan: "" }, now)).rejects.toMatchObject({ fieldErrors: { nilai: expect.any(String) } });
    await verifikasiTugas(reka, { id: t.id, nilai: "4", catatan: "Rapi" }, now);
    expect(await tugasRepo().get(t.id)).toMatchObject({ status: "Diverifikasi", nilaiKualitas: 4, catatan: "Rapi" });
  });
});
