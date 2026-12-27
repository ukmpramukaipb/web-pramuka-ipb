// Feature: web-pramuka-ipb, Property 12: Round-trip simpan–batalkan Transaksi — untuk semua urutan Transaksi pada satu Buku_Kas, menyimpan sebuah Transaksi lalu membatalkannya mengembalikan Saldo ke nilai sebelum Transaksi disimpan.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EntitasTidakValidError, ValidasiDomainError } from "@/lib/domain/errors";
import { batalkanTransaksi, hitungSaldo, type Transaksi } from "@/lib/domain/keuangan";
import { HARI, NUM_RUNS, T0, transaksiArb } from "./arbitraries";

describe("Property 12: round-trip simpan–batalkan (Req 17.6)", () => {
  it("simpan lalu batalkan mengembalikan Saldo semula", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        transaksiArb({ bukuKas: ["kas-induk"] }),
        fc.constantFrom("Pemasukan" as const, "Pengeluaran" as const),
        fc.integer({ min: 1, max: 50_000_000 }),
        fc.nat(),
        (saldoAwal, xs, jenis, nominal, posisi) => {
          const sebelum = hitungSaldo(saldoAwal, xs, "kas-induk");
          const baru: Transaksi = {
            id: "baru",
            bukuKasId: "kas-induk",
            tanggal: new Date(T0 + 10 * HARI),
            jenis,
            nominal,
            kategori: "Konsumsi",
            keterangan: "uji",
            dibatalkan: false,
          };
          const i = posisi % (xs.length + 1);
          const disimpan = [...xs.slice(0, i), baru, ...xs.slice(i)];
          expect(hitungSaldo(saldoAwal, disimpan, "kas-induk")).toBe(sebelum + (jenis === "Pemasukan" ? nominal : -nominal));
          const batal = batalkanTransaksi(disimpan, "baru", "Salah input");
          expect(hitungSaldo(saldoAwal, batal, "kas-induk")).toBe(sebelum);
          expect(batal.find((t) => t.id === "baru")).toMatchObject({ dibatalkan: true, alasanUbah: "Salah input" });
          expect(disimpan.find((t) => t.id === "baru")?.dibatalkan).toBe(false); // tidak dimutasi
          expect(() => batalkanTransaksi(batal, "baru", "lagi")).toThrow(EntitasTidakValidError);
          expect(() => batalkanTransaksi(disimpan, "baru", "  ")).toThrow(ValidasiDomainError);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
