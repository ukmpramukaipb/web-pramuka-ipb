// Feature: web-pramuka-ipb, Property 8: Monotonisitas kehadiran terhadap skor — untuk semua data Anggota, menambah satu catatan Hadir tanpa mengubah data lain menghasilkan Skor_Keaktifan yang lebih besar dari atau sama dengan skor sebelumnya.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hitungSkor } from "@/lib/domain/keaktifan";
import { bobotValidArb, NUM_RUNS } from "./arbitraries";
import { komponenArb } from "./keaktifan-arb";

describe("Property 8: monotonisitas kehadiran (Req 12.4)", () => {
  it("menambah satu Hadir (pada satu Rapat wajib baru) tidak menurunkan skor", () => {
    fc.assert(
      fc.property(komponenArb, bobotValidArb, (data, bobot) => {
        const sebelum = hitungSkor(data, bobot);
        // Satu catatan Hadir baru berarti satu Rapat wajib tambahan yang dihadiri.
        const sesudah = hitungSkor({ ...data, rapatWajib: data.rapatWajib + 1, hadir: data.hadir + 1 }, bobot);
        expect(sesudah).toBeGreaterThanOrEqual(sebelum);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
