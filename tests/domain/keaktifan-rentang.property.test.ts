// Feature: web-pramuka-ipb, Property 7: Rentang Skor Keaktifan — untuk semua kombinasi komponen data Anggota dan set bobot yang berjumlah 100%, Skor_Keaktifan yang dihasilkan adalah bilangan bulat dalam rentang 0 sampai 100.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hitungSkor } from "@/lib/domain/keaktifan";
import { bobotValidArb, NUM_RUNS } from "./arbitraries";
import { komponenArb } from "./keaktifan-arb";

describe("Property 7: rentang Skor_Keaktifan (Req 12.1, 12.3)", () => {
  it("skor selalu bilangan bulat 0–100", () => {
    fc.assert(
      fc.property(komponenArb, bobotValidArb, fc.integer({ min: 1, max: 20 }), (data, bobot, targetRekaKerja) => {
        const skor = hitungSkor(data, bobot, { targetRekaKerja });
        expect(Number.isInteger(skor)).toBe(true);
        expect(skor).toBeGreaterThanOrEqual(0);
        expect(skor).toBeLessThanOrEqual(100);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
