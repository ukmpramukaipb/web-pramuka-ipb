import { beforeEach, describe, expect, it } from "vitest";
import { demoAnggota } from "@/lib/services/demo/seed/anggota";
import { DEMO_PERIODE_AKTIF_ID, demoOrganisasi } from "@/lib/services/demo/seed/organisasi";
import { defineDemoCollection, demoTransaction, resetDemoStore } from "@/lib/services/demo/store";

describe("penyimpanan data demo", () => {
  beforeEach(() => resetDemoStore());

  it("seed buku induk realistis: dua racana, lima bidang, satu Periode aktif", () => {
    const { anggota } = demoAnggota();
    expect(anggota.length).toBeGreaterThanOrEqual(40);
    expect(new Set(anggota.map((a) => a.racana))).toEqual(new Set(["stk", "ipk"]));
    const org = demoOrganisasi();
    expect(org.periode.filter((p) => p.aktif).map((p) => p.id)).toEqual([DEMO_PERIODE_AKTIF_ID]);
    expect(org.bidang.filter((b) => b.periodeId === DEMO_PERIODE_AKTIF_ID).map((b) => b.kode)).toEqual(["bph", "huminfo", "ppm", "diklat", "rumah_tangga"]);
    expect(new Set(anggota.map((a) => a.nim)).size).toBe(anggota.length);
  });

  it("accessor mengembalikan instance yang sama (bertahan sepanjang proses)", () => {
    const a = demoAnggota();
    a.anggota.pop();
    expect(demoAnggota().anggota.length).toBe(a.anggota.length);
  });

  it("demoTransaction memulihkan data saat galat", async () => {
    const koleksi = defineDemoCollection("uji", () => ({ isi: [1, 2] }));
    await expect(
      demoTransaction(async () => {
        koleksi().isi.push(3);
        throw new Error("gagal");
      }),
    ).rejects.toThrow("gagal");
    expect(koleksi().isi).toEqual([1, 2]);
  });
});
