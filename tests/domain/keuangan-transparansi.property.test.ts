// Feature: web-pramuka-ipb, Property 13: Konsistensi transparansi cashflow — untuk semua periode yang dipilih, total Pemasukan dikurangi total Pengeluaran pada periode itu sama dengan selisih Saldo akhir dan Saldo awal periode tersebut.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { anonimkanIuran, cashflowBulanan, ringkasPeriode } from "@/lib/domain/keuangan";
import { awalBulanWIB } from "@/lib/domain/waktu";
import { HARI, NUM_RUNS, T0, transaksiArb } from "./arbitraries";

describe("Property 13: konsistensi transparansi (Req 20.4, 20.5)", () => {
  it("Pemasukan − Pengeluaran periode = Saldo akhir − Saldo awal, untuk periode sembarang", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        transaksiArb(),
        fc.integer({ min: T0 - 30 * HARI, max: T0 + 760 * HARI }),
        fc.integer({ min: 0, max: 400 * HARI }),
        fc.constantFrom("kas-induk", "kas-dr"),
        (saldoAwal, xs, mulai, durasi, buku) => {
          const r = ringkasPeriode(saldoAwal, xs, { mulai: new Date(mulai), selesai: new Date(mulai + durasi) }, buku);
          expect(r.pemasukan - r.pengeluaran).toBe(r.saldoAkhir - r.saldoAwal);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it("angka per bulan di Portal_Anggota (cashflow & daftar teranonimkan) sama dengan Modul_Keuangan", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000_000 }), transaksiArb({ maxLength: 60 }), fc.integer({ min: 0, max: 23 }), (saldoAwal, xs, offsetBulan) => {
        const acuan = awalBulanWIB(2025, 1 + offsetBulan);
        const cf = cashflowBulanan(xs, acuan, 12, "kas-induk");
        expect(cf).toHaveLength(12);
        const publik = anonimkanIuran(xs).filter((t) => t.bukuKasId === "kas-induk");
        for (const [i, b] of cf.entries()) {
          const mulai = awalBulanWIB(2025, 1 + offsetBulan - 11 + i);
          const selesai = awalBulanWIB(2025, 1 + offsetBulan - 10 + i);
          const r = ringkasPeriode(saldoAwal, xs, { mulai, selesai }, "kas-induk");
          expect(b.selisih).toBe(r.saldoAkhir - r.saldoAwal);
          expect(b.pemasukan).toBe(r.pemasukan);
          expect(b.pengeluaran).toBe(r.pengeluaran);
          const diBulan = publik.filter((t) => t.tanggal >= mulai && t.tanggal < selesai);
          const net = diBulan.reduce((s, t) => s + (t.jenis === "Pemasukan" ? t.nominal : -t.nominal), 0);
          expect(net).toBe(r.saldoAkhir - r.saldoAwal);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("baris Iuran perorangan tidak tampil; hanya agregat per bulan", () => {
    fc.assert(
      fc.property(transaksiArb({ maxLength: 60 }), (xs) => {
        const publik = anonimkanIuran(xs);
        const idIuran = new Set(xs.filter((t) => t.iuranId).map((t) => t.id));
        for (const t of publik) {
          expect(idIuran.has(t.id)).toBe(false);
          expect(Object.keys(t)).not.toContain("iuranId");
        }
        const agregat = publik.filter((t) => t.agregatIuran);
        const kunci = agregat.map((t) => t.id);
        expect(new Set(kunci).size).toBe(kunci.length);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
