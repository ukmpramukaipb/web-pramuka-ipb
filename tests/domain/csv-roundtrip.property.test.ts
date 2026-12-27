// Feature: web-pramuka-ipb, Property 1: Round-trip ekspor–impor Data Anggota — untuk semua daftar Data_Anggota valid, importAnggotaCSV(exportAnggotaCSV(xs)) menghasilkan daftar yang setara dengan xs, termasuk nilai yang mengandung koma, tanda kutip, dan baris baru.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { exportAnggotaCSV, importAnggotaCSV } from "@/lib/domain/csv";
import { HEADER_ANGGOTA } from "@/lib/validation/anggota";
import { dataAnggotaArb, NUM_RUNS } from "./arbitraries";

describe("Property 1: round-trip CSV Data_Anggota (Req 4.4, 4.5)", () => {
  it("impor(ekspor(xs)) = xs, dengan atau tanpa BOM", () => {
    fc.assert(
      fc.property(fc.array(dataAnggotaArb, { maxLength: 25 }), fc.boolean(), (xs, bom) => {
        const csv = exportAnggotaCSV(xs, { bom });
        expect(csv.startsWith("\uFEFF")).toBe(bom);
        expect(csv.replace(/^\uFEFF/, "").split("\r\n")[0]).toBe(HEADER_ANGGOTA.join(","));
        const hasil = importAnggotaCSV(csv);
        expect(hasil.errors).toEqual([]);
        expect(hasil.ok).toEqual(xs);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("nilai berisi koma, kutip, dan baris baru selalu tetap utuh", () => {
    const sulit = fc.constantFrom('a,b', 'kata "kutip"', "baris\nbaru", "crlf\r\ndi tengah", '"', ",", 'x""y', "Ø, é\n\"z\"");
    fc.assert(
      fc.property(dataAnggotaArb, sulit, sulit, (d, nama, kontak) => {
        const xs = [{ ...d, nama, kontak }];
        expect(importAnggotaCSV(exportAnggotaCSV(xs)).ok).toEqual(xs);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
