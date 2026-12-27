import { describe, expect, it } from "vitest";
import { buatPdf } from "@/lib/pdf/simple-pdf";
import { eksporRekapCSV, jadwalPengingat, mensyaratkanKuorum, rapatBulananKurang, rekapPerAnggota, rentangBulan, tentukanPesertaWajib } from "@/lib/domain/rapat";
import { keInputWaktuWIB, parseWaktuWIB } from "@/lib/validation/rapat";

const A = (id: string, bidangId: string | null, status = "aktif") => ({ id, bidangId, status });
const anggota = [A("a1", "bph"), A("a2", "bph"), A("a3", "huminfo"), A("a4", "ppm"), A("a5", "ppm", "nonaktif"), A("a6", null)];
const ctx = { anggota, bphBidangId: "bph", kepalaBidangAnggotaIds: ["a3"], bidangId: null as string | null };

describe("Peserta_Wajib per Jenis_Rapat (Req 5.2)", () => {
  it("Rapat BPH = anggota BPH", () => expect(tentukanPesertaWajib("Rapat_BPH", ctx).sort()).toEqual(["a1", "a2"]));
  it("Rapat Pimpinan = BPH + seluruh Kepala Bidang", () => expect(tentukanPesertaWajib("Rapat_Pimpinan", ctx).sort()).toEqual(["a1", "a2", "a3"]));
  it("Rapat Bidang = anggota bidang terkait, tanpa anggota nonaktif", () => {
    expect(tentukanPesertaWajib("Rapat_Bidang", { ...ctx, bidangId: "ppm" })).toEqual(["a4"]);
    expect(tentukanPesertaWajib("Rapat_Bidang", ctx)).toEqual([]);
  });
  it("Musyawarah Racana dan Rapat Kerja = seluruh Anggota aktif", () => {
    for (const j of ["Musyawarah_Racana", "Rapat_Kerja"] as const) expect(tentukanPesertaWajib(j, ctx).sort()).toEqual(["a1", "a2", "a3", "a4", "a6"]);
  });
  it("kuorum disyaratkan untuk musyawarah/BPH/Pimpinan, bukan Latihan", () => {
    expect(mensyaratkanKuorum("Rapat_BPH")).toBe(true);
    expect(mensyaratkanKuorum("Latihan")).toBe(false);
  });
});

describe("pengingat dan peringatan bulanan", () => {
  it("pengingat 24 jam dan 1 jam sebelum mulai (Req 5.4)", () => {
    const mulai = new Date("2026-12-10T12:00:00Z");
    const j = jadwalPengingat(mulai);
    expect(mulai.getTime() - j.h24.getTime()).toBe(24 * 3_600_000);
    expect(mulai.getTime() - j.h1.getTime()).toBe(3_600_000);
  });

  const rapat = (jenis: "Rapat_BPH" | "Rapat_Pimpinan" | "Rapat_Bidang", mulai: string, status: "terjadwal" | "dibatalkan" = "terjadwal", bidangId: string | null = null) => ({ jenis, mulai: new Date(mulai), status, bidangId });

  it("tidak ada peringatan sebelum tanggal 20", () => {
    expect(rapatBulananKurang(new Date("2026-12-19T10:00:00+07:00"), [], ["b1"])).toEqual([]);
  });
  it("mulai tanggal 20: BPH, Pimpinan, dan tiap Bidang tanpa rapat diperingatkan; rapat dibatalkan tidak dihitung", () => {
    const sekarang = new Date("2026-12-20T08:00:00+07:00");
    const kurang = rapatBulananKurang(sekarang, [rapat("Rapat_BPH", "2026-12-05T12:00:00Z", "dibatalkan"), rapat("Rapat_Pimpinan", "2026-12-06T12:00:00Z"), rapat("Rapat_Bidang", "2026-12-07T12:00:00Z", "terjadwal", "b1")], ["b1", "b2"]);
    expect(kurang.map((k) => [k.jenis, k.bidangId])).toEqual([
      ["Rapat_BPH", null],
      ["Rapat_Bidang", "b2"],
    ]);
  });
  it("rapat bulan lain tidak dihitung", () => {
    const kurang = rapatBulananKurang(new Date("2026-12-22T08:00:00+07:00"), [rapat("Rapat_BPH", "2026-11-05T12:00:00Z")], []);
    expect(kurang.map((k) => k.jenis)).toEqual(["Rapat_BPH", "Rapat_Pimpinan"]);
  });
});

describe("rekap kehadiran (Req 8.4)", () => {
  it("menghitung persentase per anggota dari rapat tertutup; tanpa catatan dianggap Alpa", () => {
    const peserta = new Map([
      ["r1", ["a", "b"]],
      ["r2", ["a", "b"]],
    ]);
    const baris = rekapPerAnggota(peserta, [
      { rapatId: "r1", anggotaId: "a", status: "Hadir" },
      { rapatId: "r2", anggotaId: "a", status: "Terlambat" },
      { rapatId: "r1", anggotaId: "b", status: "Izin" },
    ]);
    const a = baris.find((b) => b.anggotaId === "a")!;
    const b = baris.find((x) => x.anggotaId === "b")!;
    expect([a.total, a.hadir, a.terlambat, a.persen]).toEqual([2, 1, 1, 100]);
    expect([b.izin, b.alpa, b.persen]).toEqual([1, 1, 0]);
  });
  it("CSV memakai BOM, CRLF, escape RFC 4180, dan menetralkan awalan rumus", () => {
    const csv = eksporRekapCSV([{ nama: 'Dewi, "Kartika"', nim: "=1+1", bidang: "PPM", baris: { anggotaId: "x", hadir: 1, terlambat: 0, izin: 0, sakit: 0, alpa: 1, total: 2, persen: 50 } }]);
    expect(csv.startsWith("\uFEFFNama,NIM,Bidang")).toBe(true);
    expect(csv).toContain('"Dewi, ""Kartika"""');
    expect(csv).toContain("'=1+1");
    expect(csv.endsWith("\r\n")).toBe(true);
  });
  it("rentang bulan WIB", () => {
    const r = rentangBulan("2026-12")!;
    expect(r.awal.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(r.akhir.toISOString()).toBe("2026-12-31T17:00:00.000Z");
    expect(rentangBulan("2026-13")).toBeNull();
  });
});

describe("waktu formulir WIB", () => {
  it("datetime-local dibaca sebagai WIB dan bolak-balik konsisten", () => {
    const d = parseWaktuWIB("2026-12-10T19:30")!;
    expect(d.toISOString()).toBe("2026-12-10T12:30:00.000Z");
    expect(keInputWaktuWIB(d)).toBe("2026-12-10T19:30");
  });
  it("menolak tanggal melimpah", () => expect(parseWaktuWIB("2026-02-31T10:00")).toBeNull());
});

describe("PDF sederhana", () => {
  it("menghasilkan PDF valid dengan banyak halaman dan header berulang", () => {
    const baris = Array.from({ length: 120 }, (_, i) => [`Anggota ${i} (kurung)`, "G1", "PPM", "5", "4", "1", "0", "0", "0", "100"]);
    const pdf = buatPdf({
      judul: "Rekap",
      subjudul: "Uji",
      kolom: [{ judul: "Nama", lebar: 30 }, { judul: "NIM", lebar: 8 }, { judul: "Bidang", lebar: 10 }, ...["W", "H", "T", "I", "S", "A"].map((j) => ({ judul: j, lebar: 3, rata: "kanan" as const })), { judul: "%", lebar: 4, rata: "kanan" }],
      baris,
    });
    const teks = Buffer.from(pdf).toString("latin1");
    expect(teks.startsWith("%PDF-1.4")).toBe(true);
    expect(teks.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(teks).toMatch(/\/Count (\d+)/);
    expect(Number(/\/Count (\d+)/.exec(teks)![1])).toBeGreaterThan(1);
    expect(teks).toContain("Anggota 0 \\(kurung\\)");
    const xrefOffset = Number(/startxref\n(\d+)/.exec(teks)![1]);
    expect(teks.slice(xrefOffset, xrefOffset + 4)).toBe("xref");
  });
});
