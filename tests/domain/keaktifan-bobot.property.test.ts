// Feature: web-pramuka-ipb, Property 10: Validasi dan normalisasi bobot — untuk semua set bobot komponen, penyimpanan diterima jika dan hanya jika totalnya 100%; dan jika sebagian komponen tidak berlaku, bobotnya dibagikan ulang secara proporsional ke komponen lain sehingga totalnya tetap 100%.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BobotTidakValidError } from "@/lib/domain/errors";
import { hitungSkor, KOMPONEN, normalisasiBobot, validasiBobot, type Bobot } from "@/lib/domain/keaktifan";
import { bobotValidArb, NUM_RUNS } from "./arbitraries";
import { komponenArb } from "./keaktifan-arb";

const bobotBebasArb: fc.Arbitrary<Bobot> = fc.record({
  kehadiran: fc.integer({ min: 0, max: 100 }),
  tugas: fc.integer({ min: 0, max: 100 }),
  rekaKerja: fc.integer({ min: 0, max: 100 }),
  iuran: fc.integer({ min: 0, max: 100 }),
});
const total = (b: Bobot) => KOMPONEN.reduce((s, k) => s + b[k], 0);

describe("Property 10: validasi dan normalisasi bobot (Req 12.2, 12.7)", () => {
  it("diterima ⇔ total 100", () => {
    fc.assert(
      fc.property(fc.oneof(bobotValidArb, bobotBebasArb), (bobot) => {
        if (total(bobot) === 100) expect(() => validasiBobot(bobot)).not.toThrow();
        else expect(() => validasiBobot(bobot)).toThrow(BobotTidakValidError);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("bobot pecahan atau negatif ditolak walau totalnya 100", () => {
    fc.assert(
      fc.property(bobotValidArb, fc.constantFrom(...KOMPONEN), fc.constantFrom(...KOMPONEN), fc.double({ min: 0.01, max: 0.99, noNaN: true }), (bobot, a, b, d) => {
        fc.pre(a !== b);
        const ubah = { ...bobot, [a]: bobot[a] + d, [b]: bobot[b] - d };
        expect(() => validasiBobot(ubah)).toThrow(BobotTidakValidError);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("komponen tidak berlaku dibagi ulang proporsional dan total tetap 100", () => {
    fc.assert(
      fc.property(bobotValidArb, fc.subarray([...KOMPONEN]), (bobot, tidak) => {
        const sisa = KOMPONEN.filter((k) => !tidak.includes(k)).reduce((s, k) => s + bobot[k], 0);
        const n = normalisasiBobot(bobot, tidak);
        if (sisa === 0) {
          expect(total(n)).toBe(0);
          return;
        }
        expect(total(n)).toBeCloseTo(100, 9);
        for (const k of KOMPONEN) {
          if (tidak.includes(k)) expect(n[k]).toBe(0);
          else expect(n[k]).toBeCloseTo((bobot[k] * 100) / sisa, 9);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("tanpa Rapat wajib, skor = skor dengan bobot kehadiran dinormalisasi ke komponen lain", () => {
    fc.assert(
      fc.property(komponenArb, bobotValidArb, (data, bobot) => {
        const tanpaRapat = { ...data, rapatWajib: 0, hadir: 0, terlambat: 0 };
        const skor = hitungSkor(tanpaRapat, bobot);
        const tidak = KOMPONEN.filter(
          (k) => k === "kehadiran" || (k === "tugas" && data.tugasTotal === 0) || (k === "iuran" && data.iuranTotal === 0),
        );
        const n = normalisasiBobot(bobot, tidak);
        const nilai = {
          kehadiran: 0,
          tugas: data.tugasTotal ? Math.min(1, data.tugasTepatWaktu / data.tugasTotal) * 100 : 0,
          rekaKerja: Math.min(1, data.rekaKerja / 2) * 100,
          iuran: data.iuranTotal ? Math.min(1, data.iuranLunas / data.iuranTotal) * 100 : 0,
        };
        const manual = KOMPONEN.reduce((s, k) => s + (n[k] * nilai[k]) / 100, 0);
        expect(Math.abs(skor - manual)).toBeLessThanOrEqual(0.5 + 1e-9);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
