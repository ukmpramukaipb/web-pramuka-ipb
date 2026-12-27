// Feature: web-pramuka-ipb, Property 9: Determinisme perhitungan skor — untuk semua data Anggota yang sama, menghitung Skor_Keaktifan dua kali menghasilkan nilai yang identik.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hitungSkor } from "@/lib/domain/keaktifan";
import { bobotValidArb, NUM_RUNS } from "./arbitraries";
import { komponenArb } from "./keaktifan-arb";

describe("Property 9: determinisme skor (Req 12.5)", () => {
  it("dua perhitungan atas data yang sama (termasuk salinan) identik dan masukan tidak dimutasi", () => {
    fc.assert(
      fc.property(komponenArb, bobotValidArb, (data, bobot) => {
        const salinanData = structuredClone(data);
        const salinanBobot = structuredClone(bobot);
        const a = hitungSkor(data, bobot);
        const b = hitungSkor(data, bobot);
        const c = hitungSkor(salinanData, salinanBobot);
        expect(b).toBe(a);
        expect(c).toBe(a);
        expect(data).toEqual(salinanData);
        expect(bobot).toEqual(salinanBobot);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
