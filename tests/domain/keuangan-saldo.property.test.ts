// Feature: web-pramuka-ipb, Property 11: Invarian Saldo Buku Kas — untuk semua urutan Transaksi pada satu Buku_Kas, Saldo yang dihitung sama dengan saldo awal ditambah total Pemasukan dikurangi total Pengeluaran pada Buku_Kas tersebut.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { akanNegatif, hitungSaldo } from "@/lib/domain/keuangan";
import { NUM_RUNS, transaksiArb } from "./arbitraries";

describe("Property 11: invarian Saldo (Req 17.3)", () => {
  it("Saldo = saldo awal + Σ Pemasukan − Σ Pengeluaran (tanpa yang dibatalkan), per Buku_Kas, apa pun urutannya", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10_000_000, max: 100_000_000 }),
        transaksiArb(),
        fc.constantFrom("kas-induk", "kas-dr"),
        fc.boolean(),
        (saldoAwal, xs, buku, balik) => {
          const urutan = balik ? [...xs].reverse() : xs;
          const relevan = xs.filter((t) => t.bukuKasId === buku && !t.dibatalkan);
          const masuk = relevan.filter((t) => t.jenis === "Pemasukan").reduce((s, t) => s + t.nominal, 0);
          const keluar = relevan.filter((t) => t.jenis === "Pengeluaran").reduce((s, t) => s + t.nominal, 0);
          expect(hitungSaldo(saldoAwal, urutan, buku)).toBe(saldoAwal + masuk - keluar);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it("akanNegatif ⇔ Pengeluaran membuat Saldo < 0", () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 1_000_000 }), fc.integer({ min: 1, max: 2_000_000 }), (saldo, nominal) => {
        expect(akanNegatif(saldo, "Pengeluaran", nominal)).toBe(saldo - nominal < 0);
        expect(akanNegatif(saldo, "Pemasukan", nominal)).toBe(false);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
