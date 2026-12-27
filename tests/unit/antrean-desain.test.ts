import { describe, expect, it } from "vitest";
import { type AntreanItem, bebanKerja, kelompokPerStatus, type LaporanItem, perluPengingatH1, susunLaporanBulanan, urutkanAntrean } from "@/lib/domain/antrean-desain";
import { STATUS_REQUEST, type StatusRequest } from "@/lib/domain/request-desain";
import { HARI_MS } from "@/lib/domain/waktu";

const NOW = new Date("2026-11-10T03:00:00Z"); // 10 Nov 2026 10.00 WIB
const item = (id: string, status: StatusRequest, over: Partial<AntreanItem> = {}): AntreanItem => ({
  id,
  status,
  mendesak: false,
  tenggat: new Date(NOW.getTime() + 5 * HARI_MS),
  createdAt: NOW,
  pengerjaId: null,
  jumlahRevisi: 0,
  ...over,
});

describe("urutan papan", () => {
  it("Mendesak lebih dulu, lalu tenggat terdekat, lalu yang lebih lama diajukan", () => {
    const urut = urutkanAntrean([
      item("c", "Dikerjakan", { tenggat: new Date(NOW.getTime() + 2 * HARI_MS) }),
      item("b", "Dikerjakan", { mendesak: true, tenggat: new Date(NOW.getTime() + 9 * HARI_MS) }),
      item("a", "Dikerjakan", { mendesak: true, tenggat: new Date(NOW.getTime() + 1 * HARI_MS) }),
      item("d", "Dikerjakan", { tenggat: new Date(NOW.getTime() + 2 * HARI_MS), createdAt: new Date(NOW.getTime() + 1) }),
    ]);
    expect(urut.map((i) => i.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("selalu menyediakan satu kolom per Status_Request", () => {
    const kolom = kelompokPerStatus([item("1", "Diajukan"), item("2", "Selesai")]);
    expect(Object.keys(kolom)).toEqual([...STATUS_REQUEST]);
    expect(kolom.Diajukan.map((i) => i.id)).toEqual(["1"]);
    expect(kolom.Revisi).toEqual([]);
  });
});

describe("beban kerja", () => {
  it("hanya menghitung request aktif milik staf, termasuk staf tanpa pekerjaan", () => {
    const beban = bebanKerja(
      [item("1", "Dikerjakan", { pengerjaId: "s1" }), item("2", "Revisi", { pengerjaId: "s1", mendesak: true }), item("3", "Disetujui", { pengerjaId: "s1" }), item("4", "Menunggu_Review", { pengerjaId: "s2" }), item("5", "Diajukan")],
      ["s1", "s2", "s3"],
    );
    expect(beban.map((b) => [b.stafId, b.aktif, b.mendesak])).toEqual([
      ["s1", 2, 1],
      ["s2", 1, 0],
      ["s3", 0, 0],
    ]);
  });
});

describe("pengingat H-1", () => {
  it("memilih request belum Disetujui dengan tenggat besok (WIB)", () => {
    const besok = new Date("2026-11-11T16:59:00Z"); // 11 Nov 23.59 WIB
    const lusa = new Date("2026-11-12T16:59:00Z");
    const hasil = perluPengingatH1(
      [
        { status: "Dikerjakan" as const, tenggat: besok },
        { status: "Disetujui" as const, tenggat: besok },
        { status: "Ditolak" as const, tenggat: besok },
        { status: "Dikerjakan" as const, tenggat: lusa },
      ],
      NOW,
    );
    expect(hasil).toHaveLength(1);
  });
});

describe("laporan bulanan", () => {
  const l = (id: string, over: Partial<LaporanItem>): LaporanItem => ({ ...item(id, "Selesai"), bidang: "PPM", disetujuiPada: null, createdAt: new Date("2026-11-02T03:00:00Z"), ...over });

  it("menghitung per Bidang, persen tepat waktu, dan rata-rata revisi", () => {
    const tenggat = new Date("2026-11-08T16:59:00Z");
    const laporan = susunLaporanBulanan(
      [
        l("1", { status: "Selesai", tenggat, disetujuiPada: new Date("2026-11-07T03:00:00Z"), jumlahRevisi: 1 }),
        l("2", { status: "Disetujui", tenggat, disetujuiPada: new Date("2026-11-09T03:00:00Z"), jumlahRevisi: 2 }),
        l("3", { status: "Dikerjakan", tenggat: new Date("2026-11-05T16:59:00Z"), bidang: "Huminfo" }),
        l("4", { status: "Dikerjakan", tenggat: new Date("2026-11-20T16:59:00Z"), bidang: "Huminfo" }),
        l("5", { status: "Ditolak", bidang: "Diklat" }),
        l("6", { status: "Selesai", createdAt: new Date("2026-10-02T03:00:00Z") }),
      ],
      "2026-11",
      NOW,
    );
    expect(laporan.total).toBe(5);
    expect(laporan.ditolak).toBe(1);
    expect(laporan.selesai).toBe(2);
    expect(laporan.perBidang).toEqual([
      { bidang: "Huminfo", jumlah: 2, selesai: 0 },
      { bidang: "PPM", jumlah: 2, selesai: 2 },
      { bidang: "Diklat", jumlah: 1, selesai: 0 },
    ]);
    // Jatuh tempo: #1, #2 (selesai) dan #3 (tenggat lewat, belum selesai). Tepat waktu: hanya #1.
    expect(laporan.jatuhTempo).toBe(3);
    expect(laporan.tepatWaktu).toBe(1);
    expect(laporan.persenTepatWaktu).toBe(33.3);
    expect(laporan.rataRevisi).toBe(1.5);
  });

  it("bulan tanpa data menghasilkan nol dan nilai kosong, bukan NaN", () => {
    const laporan = susunLaporanBulanan([], "2026-11", NOW);
    expect(laporan).toMatchObject({ total: 0, selesai: 0, perBidang: [], persenTepatWaktu: null, rataRevisi: null });
  });
});
