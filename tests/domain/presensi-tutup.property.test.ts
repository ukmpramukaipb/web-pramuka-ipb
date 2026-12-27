// Feature: web-pramuka-ipb, Property 6: Konservasi status presensi saat sesi ditutup — untuk semua daftar Peserta_Wajib dan subkumpulan presensi parsial, setelah sesi ditutup jumlah seluruh Status_Presensi pada Rapat tersebut sama dengan jumlah Peserta_Wajib-nya.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hitungKuorum, STATUS_PRESENSI, tutupSesi, type CatatanPresensi } from "@/lib/domain/presensi";
import { NUM_RUNS } from "./arbitraries";

const RAPAT = "rapat-x";
const statusArb = fc.constantFrom(...STATUS_PRESENSI);

describe("Property 6: konservasi status saat sesi ditutup (Req 6.7, 8.3)", () => {
  it("jumlah status Rapat = jumlah Peserta_Wajib; status lama dipertahankan; sisanya Alpa", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.uuid(), { maxLength: 30 }),
        fc.array(fc.tuple(fc.boolean(), statusArb), { maxLength: 30 }),
        fc.array(fc.record({ rapatId: fc.constantFrom("r-lain-1", "r-lain-2"), anggotaId: fc.uuid(), status: statusArb }), { maxLength: 10 }),
        fc.boolean(),
        (peserta, pilihan, rapatLain, gandakanDaftar) => {
          const parsial: CatatanPresensi[] = peserta.flatMap((anggotaId, i) => {
            const [ada, status] = pilihan[i] ?? [false, "Hadir"];
            return ada ? [{ rapatId: RAPAT, anggotaId, status, waktuPresensi: null }] : [];
          });
          const lain = rapatLain.map((c) => ({ ...c, waktuPresensi: null }));
          const daftar = gandakanDaftar ? [...peserta, ...peserta] : peserta;
          const h = tutupSesi(RAPAT, daftar, [...lain, ...parsial]);

          const rapatIni = h.catatan.filter((c) => c.rapatId === RAPAT);
          expect(rapatIni).toHaveLength(peserta.length);
          expect(new Set(rapatIni.map((c) => c.anggotaId))).toEqual(new Set(peserta));
          for (const p of parsial) expect(rapatIni).toContainEqual(p);
          expect(h.alpa).toHaveLength(peserta.length - parsial.length);
          for (const id of h.alpa) expect(rapatIni.find((c) => c.anggotaId === id)?.status).toBe("Alpa");
          expect(h.catatan.filter((c) => c.rapatId !== RAPAT)).toEqual(lain);

          const rekap = hitungKuorum(RAPAT, peserta, h.catatan);
          expect(rekap.belumPresensi).toBe(0);
          expect(rekap.hadir + rekap.terlambat + rekap.izin + rekap.sakit + rekap.alpa).toBe(peserta.length);
          expect(rekap.kuorumTercapai).toBe(2 * (rekap.hadir + rekap.terlambat) > peserta.length);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
