/**
 * Integration test notifikasi (tugas 8.4, Req 25.1, 25.2, 25.4) pada mode demo: Notifikasi in-app, email sesuai
 * preferensi, tautan aman, pengingat idempoten, retry outbox 1/5/15 menit, dan kegagalan akhir.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import {
  ambilPreferensi,
  daftarNotifikasi,
  jadwalkanPengingat,
  kirimNotifikasi,
  prosesOutbox,
  simpanPreferensi,
  tandaiDibaca,
  tandaiSemuaDibaca,
  tautanAman,
} from "@/lib/notif";
import type { EmailMessage } from "@/lib/notif/email";
import { demoNotifikasi } from "@/lib/services/demo/seed/notifikasi";
import { resetDemoStore } from "@/lib/services/demo/store";

const id = (email: string) => findDemoUserByEmail(email)!.id;
const CITRA = id("anggota@demo.racana-ipb.id");
const DIMAS = id("reka@demo.racana-ipb.id");
const T0 = new Date("2026-03-01T03:00:00Z");
const MENIT = 60_000;

beforeEach(() => resetDemoStore());
afterEach(() => vi.restoreAllMocks());

const sukses = async () => ({ ok: true }) as const;

describe("kirimNotifikasi (Req 25.1, 25.2)", () => {
  it("menulis Notifikasi in-app per penerima unik dan mengabaikan ID kosong/ganda", async () => {
    const n = await kirimNotifikasi({ userIds: [CITRA, CITRA, "", DIMAS], kategori: "tugas", judul: "Tugas baru" }, { now: T0 });
    expect(n).toBe(2);
    expect((await daftarNotifikasi(CITRA)).items.filter((x) => x.judul === "Tugas baru")).toHaveLength(1);
    expect((await daftarNotifikasi(DIMAS)).items.filter((x) => x.judul === "Tugas baru")).toHaveLength(1);
  });

  it("tanpa penerima tidak menulis apa pun", async () => {
    const sebelum = demoNotifikasi().notifikasi.length;
    expect(await kirimNotifikasi({ userIds: [], kategori: "sistem", judul: "x" })).toBe(0);
    expect(demoNotifikasi().notifikasi.length).toBe(sebelum);
  });

  it("email hanya diantrekan untuk penerima yang mengaktifkan kategori itu", async () => {
    await simpanPreferensi(CITRA, { ...(await ambilPreferensi(CITRA)), rapat: true });
    await simpanPreferensi(DIMAS, { ...(await ambilPreferensi(DIMAS)), rapat: false });
    const sebelum = demoNotifikasi().outbox.length;
    await kirimNotifikasi({ userIds: [CITRA, DIMAS], kategori: "rapat", judul: "Rapat Kerja", isi: "Besok" }, { now: T0 });
    const baru = demoNotifikasi().outbox.slice(sebelum);
    expect(baru).toHaveLength(1);
    expect(baru[0]).toMatchObject({ userId: CITRA, kanal: "email", kategori: "rapat", status: "menunggu" });
  });

  it("emailWajib mengantrekan email ke semua penerima tanpa memeriksa preferensi (Req 16.1)", async () => {
    await simpanPreferensi(DIMAS, { ...(await ambilPreferensi(DIMAS)), pesan: false });
    const sebelum = demoNotifikasi().outbox.length;
    await kirimNotifikasi({ userIds: [CITRA, DIMAS], kategori: "pesan", judul: "Pesan Pembina", emailWajib: true }, { now: T0 });
    expect(demoNotifikasi().outbox.slice(sebelum).map((o) => o.userId).sort()).toEqual([CITRA, DIMAS].sort());
  });

  it("tautan eksternal atau protokol-relatif dibuang (cegah open redirect)", async () => {
    expect(tautanAman("/anggota/presensi")).toBe("/anggota/presensi");
    for (const buruk of ["//evil.example", "https://evil.example", "/\\evil", "", null, undefined]) expect(tautanAman(buruk)).toBeNull();
    await kirimNotifikasi({ userIds: [CITRA], kategori: "sistem", judul: "Tautan buruk", tautan: "//evil.example" }, { now: T0 });
    const n = (await daftarNotifikasi(CITRA)).items.find((x) => x.judul === "Tautan buruk")!;
    expect(n.tautan).toBeNull();
  });
});

describe("baca, tandai dibaca, dan preferensi", () => {
  it("tandaiDibaca hanya berlaku untuk pemilik; tandaiSemuaDibaca menghabiskan hitungan", async () => {
    const sekarang = new Date(Date.now() + 365 * 24 * 60 * MENIT);
    await kirimNotifikasi({ userIds: [CITRA], kategori: "sistem", judul: "A" }, { now: sekarang });
    await kirimNotifikasi({ userIds: [CITRA], kategori: "sistem", judul: "B" }, { now: new Date(sekarang.getTime() + MENIT) });
    const { items, belumDibaca } = await daftarNotifikasi(CITRA);
    expect(belumDibaca).toBeGreaterThanOrEqual(2);
    expect(items[0]!.judul).toBe("B"); // terbaru dahulu
    expect(await tandaiDibaca(DIMAS, items[0]!.id)).toBeNull(); // bukan miliknya
    expect(await tandaiDibaca(CITRA, items[0]!.id)).not.toBeNull();
    expect((await daftarNotifikasi(CITRA)).belumDibaca).toBe(belumDibaca - 1);
    await tandaiSemuaDibaca(CITRA);
    expect((await daftarNotifikasi(CITRA)).belumDibaca).toBe(0);
  });

  it("preferensi disimpan per kategori dan dibaca kembali", async () => {
    const awal = await ambilPreferensi(CITRA);
    await simpanPreferensi(CITRA, { ...awal, keuangan: !awal.keuangan });
    expect((await ambilPreferensi(CITRA)).keuangan).toBe(!awal.keuangan);
  });
});

describe("outbox dan pengingat (Req 25.4)", () => {
  it("pengingat dengan kunci sama tidak diantrekan dua kali dan terbit saat jatuh tempo", async () => {
    const p = { userIds: [CITRA], kategori: "rapat" as const, judul: "Pengingat rapat", kirimPada: new Date(T0.getTime() + 10 * MENIT), dedupeKey: "rapat:r1:h-1" };
    expect(await jadwalkanPengingat(p)).toBe(1);
    expect(await jadwalkanPengingat(p)).toBe(0);
    const sebelum = (await daftarNotifikasi(CITRA)).items.length;
    expect((await prosesOutbox({ now: T0, sender: sukses })).diproses).toBe(0); // belum jatuh tempo
    const r = await prosesOutbox({ now: new Date(T0.getTime() + 11 * MENIT), sender: sukses });
    expect(r).toMatchObject({ diproses: 1, terkirim: 1, gagal: 0 });
    expect((await daftarNotifikasi(CITRA)).items).toHaveLength(sebelum + 1);
    expect((await prosesOutbox({ now: new Date(T0.getTime() + 12 * MENIT), sender: sukses })).diproses).toBe(0); // tidak terbit dua kali
  });

  it("email terkirim dengan alamat akun penerima dan isi notifikasi", async () => {
    await kirimNotifikasi({ userIds: [CITRA], kategori: "pesan", judul: "Halo", isi: "Isi pesan", emailWajib: true }, { now: T0 });
    const terkirim: EmailMessage[] = [];
    const r = await prosesOutbox({ now: T0, sender: async (m) => (terkirim.push(m), { ok: true }) });
    expect(r.terkirim).toBeGreaterThanOrEqual(1);
    const m = terkirim.find((x) => x.to === "anggota@demo.racana-ipb.id");
    expect(m).toBeTruthy();
    expect(JSON.stringify(m)).toContain("Halo");
  });

  it("gagal kirim dicoba ulang 3 kali dengan jeda 1, 5, 15 menit lalu berstatus gagal dan dicatat", async () => {
    const galat = vi.spyOn(console, "error").mockImplementation(() => {});
    await kirimNotifikasi({ userIds: [CITRA], kategori: "pesan", judul: "Gagal", emailWajib: true }, { now: T0 });
    const entry = demoNotifikasi().outbox.at(-1)!;
    const gagal = async () => ({ ok: false as const, error: "SMTP 500" });

    let t = T0;
    const jeda = [1, 5, 15];
    for (const j of jeda) {
      const r = await prosesOutbox({ now: t, sender: gagal });
      expect(r.dijadwalkanUlang).toBeGreaterThanOrEqual(1);
      expect(entry.status).toBe("menunggu");
      expect(entry.nextAttempt.getTime()).toBe(t.getTime() + j * MENIT);
      // belum jatuh tempo → tidak diproses
      const lebihAwal = new Date(entry.nextAttempt.getTime() - 1);
      expect((await prosesOutbox({ now: lebihAwal, sender: gagal })).dijadwalkanUlang).toBe(0);
      t = entry.nextAttempt;
    }
    expect(entry.retryCount).toBe(3);
    const akhir = await prosesOutbox({ now: t, sender: gagal });
    expect(akhir.gagal).toBeGreaterThanOrEqual(1);
    expect(entry.status).toBe("gagal");
    expect(entry.errorTerakhir).toBe("SMTP 500");
    expect(galat).toHaveBeenCalled();
    // setelah gagal akhir tidak diproses lagi
    expect((await prosesOutbox({ now: new Date(t.getTime() + 60 * MENIT), sender: gagal })).diproses).toBe(0);
  });

  it("kegagalan satu email tidak menghalangi email lain dalam satu putaran", async () => {
    await kirimNotifikasi({ userIds: [CITRA, DIMAS], kategori: "pesan", judul: "Dua penerima", emailWajib: true }, { now: T0 });
    const r = await prosesOutbox({ now: T0, sender: async (m) => (m.to.startsWith("anggota@") ? { ok: false, error: "x" } : { ok: true }) });
    expect(r.terkirim).toBeGreaterThanOrEqual(1);
    expect(r.dijadwalkanUlang).toBeGreaterThanOrEqual(1);
  });
});
