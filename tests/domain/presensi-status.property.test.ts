// Feature: web-pramuka-ipb, Property 4: Ambang keterlambatan presensi — untuk semua pasangan waktu presensi dan waktu mulai Rapat, status yang ditentukan adalah Terlambat jika dan hanya jika selisihnya lebih dari 15 menit, selain itu Hadir.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { tentukanStatus } from "@/lib/domain/presensi";
import { NUM_RUNS } from "./arbitraries";

const LIMA_BELAS_MENIT = 15 * 60 * 1000;

describe("Property 4: ambang keterlambatan (Req 6.2, 6.3)", () => {
  it("Terlambat ⇔ selisih > 15 menit", () => {
    const selisihArb = fc.oneof(
      fc.integer({ min: -6 * 3_600_000, max: 6 * 3_600_000 }),
      fc.constantFrom(LIMA_BELAS_MENIT - 1, LIMA_BELAS_MENIT, LIMA_BELAS_MENIT + 1, 0, -1),
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4_102_444_800_000 }), selisihArb, (mulai, selisih) => {
        const status = tentukanStatus(new Date(mulai + selisih), new Date(mulai));
        expect(status).toBe(selisih > LIMA_BELAS_MENIT ? "Terlambat" : "Hadir");
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
