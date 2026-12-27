// Feature: web-pramuka-ipb, Property 5: Idempotensi presensi berulang — untuk semua catatan presensi yang sudah bernilai Hadir atau Terlambat, menerapkan presensi valid berikutnya untuk Rapat yang sama tidak mengubah catatan maupun menambah catatan baru.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { STATUS_PRESENSI, terapkanPresensi, type CatatanPresensi } from "@/lib/domain/presensi";
import { NUM_RUNS } from "./arbitraries";

const waktuArb = fc.integer({ min: 0, max: 4_102_444_800_000 }).map((t) => new Date(t));
const idArb = fc.constantFrom("a1", "a2", "a3", "a4", "a5");
const rapatArb = fc.constantFrom("r1", "r2", "r3");

/** Catatan unik per (rapat, anggota). */
const catatanArb = fc
  .uniqueArray(
    fc.record({
      rapatId: rapatArb,
      anggotaId: idArb,
      status: fc.constantFrom(...STATUS_PRESENSI),
      waktuPresensi: fc.option(waktuArb, { nil: null }),
    }),
    { selector: (c) => `${c.rapatId}|${c.anggotaId}`, maxLength: 15 },
  );

describe("Property 5: idempotensi presensi (Req 6.5)", () => {
  it("catatan Hadir/Terlambat tidak berubah dan tidak bertambah", () => {
    fc.assert(
      fc.property(
        catatanArb,
        rapatArb,
        idArb,
        fc.constantFrom("Hadir" as const, "Terlambat" as const),
        waktuArb,
        fc.array(fc.tuple(waktuArb, waktuArb), { minLength: 1, maxLength: 5 }),
        (lain, rapatId, anggotaId, status, waktuPertama, percobaan) => {
          const pertama: CatatanPresensi = { rapatId, anggotaId, status, waktuPresensi: waktuPertama };
          const awal = [...lain.filter((c) => !(c.rapatId === rapatId && c.anggotaId === anggotaId)), pertama];
          const snapshot = structuredClone(awal);
          let catatan = awal;
          for (const [waktuPresensi, waktuMulai] of percobaan) {
            const h = terapkanPresensi(catatan, { rapatId, anggotaId, waktuPresensi, waktuMulai });
            expect(h.hasil).toBe("sudah_tercatat");
            expect(h.terkini).toEqual(pertama);
            catatan = h.catatan;
          }
          expect(catatan).toEqual(snapshot);
          expect(awal).toEqual(snapshot); // masukan tidak dimutasi
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it("presensi berulang dari kosong hanya menghasilkan satu catatan", () => {
    fc.assert(
      fc.property(rapatArb, idArb, fc.array(fc.tuple(waktuArb, waktuArb), { minLength: 1, maxLength: 6 }), (rapatId, anggotaId, percobaan) => {
        let catatan: CatatanPresensi[] = [];
        let pertama: CatatanPresensi | undefined;
        for (const [waktuPresensi, waktuMulai] of percobaan) {
          const h = terapkanPresensi(catatan, { rapatId, anggotaId, waktuPresensi, waktuMulai });
          pertama ??= h.terkini;
          catatan = h.catatan;
        }
        expect(catatan).toHaveLength(1);
        expect(catatan[0]).toEqual(pertama);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
