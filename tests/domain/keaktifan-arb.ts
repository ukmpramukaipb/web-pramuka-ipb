import fc from "fast-check";
import type { KomponenKeaktifan } from "@/lib/domain/keaktifan";

/** Data konsisten (hadir + terlambat ≤ rapatWajib, dst.) dicampur data acak bebas agar fungsi tahan masukan ganjil. */
const konsisten: fc.Arbitrary<KomponenKeaktifan> = fc
  .record({
    rapatWajib: fc.nat({ max: 60 }),
    hadirFrac: fc.double({ min: 0, max: 1, noNaN: true }),
    terlambatFrac: fc.double({ min: 0, max: 1, noNaN: true }),
    tugasTotal: fc.nat({ max: 40 }),
    tugasFrac: fc.double({ min: 0, max: 1, noNaN: true }),
    rekaKerja: fc.nat({ max: 10 }),
    iuranTotal: fc.nat({ max: 12 }),
    iuranFrac: fc.double({ min: 0, max: 1, noNaN: true }),
  })
  .map((r) => {
    const hadir = Math.floor(r.rapatWajib * r.hadirFrac);
    return {
      rapatWajib: r.rapatWajib,
      hadir,
      terlambat: Math.floor((r.rapatWajib - hadir) * r.terlambatFrac),
      tugasTotal: r.tugasTotal,
      tugasTepatWaktu: Math.floor(r.tugasTotal * r.tugasFrac),
      rekaKerja: r.rekaKerja,
      iuranTotal: r.iuranTotal,
      iuranLunas: Math.floor(r.iuranTotal * r.iuranFrac),
    };
  });

const bebas: fc.Arbitrary<KomponenKeaktifan> = fc.record({
  rapatWajib: fc.nat({ max: 100 }),
  hadir: fc.nat({ max: 100 }),
  terlambat: fc.nat({ max: 100 }),
  tugasTotal: fc.nat({ max: 100 }),
  tugasTepatWaktu: fc.nat({ max: 100 }),
  rekaKerja: fc.nat({ max: 100 }),
  iuranTotal: fc.nat({ max: 100 }),
  iuranLunas: fc.nat({ max: 100 }),
});

export const komponenArb = fc.oneof({ arbitrary: konsisten, weight: 3 }, { arbitrary: bebas, weight: 1 });
