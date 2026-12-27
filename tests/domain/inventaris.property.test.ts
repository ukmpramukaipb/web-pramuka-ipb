// Feature: web-pramuka-ipb, Property 15: Invarian konservasi inventaris — untuk semua urutan peminjaman dan pengembalian yang valid atas sebuah barang, jumlah tersedia ditambah jumlah sedang dipinjam selalu sama dengan jumlah total barang, dan pengajuan yang melebihi jumlah tersedia selalu ditolak.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EntitasTidakValidError, StokTidakCukupError } from "@/lib/domain/errors";
import { ajukanPinjam, jumlahDipinjam, jumlahTersedia, kembalikan, type Barang, type Peminjaman } from "@/lib/domain/inventaris";
import { HARI, NUM_RUNS, T0 } from "./arbitraries";

const hari = (n: number) => new Date(T0 + n * HARI);

type Op =
  | { op: "pinjam"; jumlah: number; mulai: number; durasi: number }
  | { op: "kembali"; indeks: number };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ op: fc.constant("pinjam" as const), jumlah: fc.integer({ min: 1, max: 8 }), mulai: fc.integer({ min: 0, max: 30 }), durasi: fc.integer({ min: 0, max: 10 }) }) },
  { weight: 1, arbitrary: fc.record({ op: fc.constant("kembali" as const), indeks: fc.nat() }) },
);

/** Pemakaian per hari dihitung brute-force (independen dari implementasi). */
function terpakai(ps: Peminjaman[], d: number): number {
  return ps
    .filter((p) => (p.status === "Diajukan" || p.status === "Dipinjam") && p.tglPinjam <= hari(d) && hari(d) <= p.tglKembali)
    .reduce((s, p) => s + p.jumlah, 0);
}

describe("Property 15: konservasi inventaris (Req 27.3, 27.5)", () => {
  it("tersedia + dipinjam = total dan tidak pernah negatif; pengajuan berlebih ditolak dengan jumlah tersedia", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 15 }), fc.array(opArb, { maxLength: 30 }), (total, ops) => {
        const barang: Barang = { id: "tenda", jumlahTotal: total };
        let ps: Peminjaman[] = [];
        ops.forEach((o, i) => {
          if (o.op === "pinjam") {
            let minimum = total;
            for (let d = o.mulai; d <= o.mulai + o.durasi; d++) minimum = Math.min(minimum, total - terpakai(ps, d));
            const pengajuan = { id: `p${i}`, peminjamId: "a1", jumlah: o.jumlah, tglPinjam: hari(o.mulai), tglKembali: hari(o.mulai + o.durasi) };
            if (o.jumlah > minimum) {
              try {
                ajukanPinjam(barang, ps, pengajuan);
                expect.unreachable("pengajuan berlebih harus ditolak");
              } catch (e) {
                expect(e).toBeInstanceOf(StokTidakCukupError);
                expect((e as StokTidakCukupError).tersedia).toBe(minimum);
              }
            } else {
              ps = [...ps, ajukanPinjam(barang, ps, pengajuan)];
            }
          } else if (ps.length > 0) {
            const p = ps[o.indeks % ps.length]!;
            if (p.status === "Dikembalikan") expect(() => kembalikan(ps, p.id, hari(40))).toThrow(EntitasTidakValidError);
            else ps = kembalikan(ps, p.id, hari(40));
          }
          for (let d = 0; d <= 45; d++) {
            const tersedia = jumlahTersedia(barang, ps, hari(d));
            expect(tersedia + jumlahDipinjam(barang, ps, hari(d))).toBe(total);
            expect(tersedia).toBeGreaterThanOrEqual(0);
            expect(tersedia).toBe(total - terpakai(ps, d));
          }
        });
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
