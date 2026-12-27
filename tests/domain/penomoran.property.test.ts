// Feature: web-pramuka-ipb, Property 16: Penomoran unik dan monoton — untuk semua urutan pembuatan Surat Keluar dan Request_Desain, nomor yang dihasilkan unik dan menaik dalam ruang lingkupnya (nomor surat global per format; nomor tiket HMI-TAHUN-URUT unik per tahun).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FormatNomorTidakValidError } from "@/lib/domain/errors";
import { nomorSuratBerikut, nomorTiketBerikut, uraiNomorTiket } from "@/lib/domain/penomoran";
import { NUM_RUNS } from "./arbitraries";

const tanggalArb = fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2035, 11, 31) }).map((t) => new Date(t));

const literalArb = fc.stringMatching(/^[A-Za-z./ -]{0,8}$/);
const pemisahArb = fc.constantFrom("/", "-", ".", " ", "/RSTK-IPK/");
const tokenLainArb = fc.constantFrom("{TAHUN}", "{BULAN}", "{BULAN_ROMAWI}", "");
const urutArb = fc.constantFrom("{URUT}", "{URUT:3}", "{URUT:4}");
/** Format realistis: [token lain][pemisah]{URUT}[pemisah][token lain]... */
const formatArb = fc
  .tuple(tokenLainArb, literalArb, pemisahArb, urutArb, pemisahArb, tokenLainArb, literalArb, tokenLainArb)
  .map(([a, l1, p1, u, p2, b, l2, c]) => `${a}${l1}${a || l1 ? p1 : ""}${u}${b || l2 || c ? p2 : ""}${b}${l2}${c}`);

describe("Property 16: penomoran unik dan monoton (Req 22.3, 26.4)", () => {
  it("tiket HMI-TAHUN-URUT unik global dan menaik per tahun", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 2024, max: 2030 }), { maxLength: 80 }), (tahunList) => {
        const terakhir = new Map<number, number>();
        const semua = new Set<string>();
        for (const tahun of tahunList) {
          const sebelum = terakhir.get(tahun) ?? 0;
          const { nomor, urut } = nomorTiketBerikut(tahun, sebelum);
          expect(nomor).toMatch(/^HMI-\d{4}-\d{4,}$/);
          expect(urut).toBe(sebelum + 1);
          expect(uraiNomorTiket(nomor)).toEqual({ tahun, urut });
          expect(semua.has(nomor)).toBe(false);
          semua.add(nomor);
          terakhir.set(tahun, urut);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("nomor surat unik dan urut menaik untuk satu format, berapa pun tanggalnya", () => {
    fc.assert(
      fc.property(formatArb, fc.array(tanggalArb, { minLength: 1, maxLength: 60 }), fc.nat({ max: 5000 }), (format, tanggalList, awal) => {
        const semua = new Set<string>();
        let terakhir = awal;
        for (const tgl of tanggalList) {
          const { nomor, urut } = nomorSuratBerikut(format, terakhir, tgl);
          expect(urut).toBe(terakhir + 1);
          expect(semua.has(nomor)).toBe(false);
          semua.add(nomor);
          terakhir = urut;
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("format yang tidak menjamin keunikan ditolak", () => {
    for (const f of ["SURAT/{TAHUN}", "{URUT}/{URUT}", "{URUT}{BULAN}", "{TAHUN}{URUT}", "A1{URUT}", "{URUT}2/X"]) {
      expect(() => nomorSuratBerikut(f, 0, new Date())).toThrow(FormatNomorTidakValidError);
    }
    expect(nomorSuratBerikut("{URUT:3}/RSTK-IPK/{BULAN_ROMAWI}/{TAHUN}", 0, new Date("2026-11-15T05:00:00Z")).nomor).toBe("001/RSTK-IPK/XI/2026");
  });
});
