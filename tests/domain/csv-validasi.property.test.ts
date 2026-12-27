// Feature: web-pramuka-ipb, Property 2: Validasi baris CSV menolak baris tak valid — untuk semua berkas CSV campuran baris valid dan tak valid, importAnggotaCSV hanya menyimpan baris valid dan menghasilkan satu laporan kesalahan (nomor baris, kolom, alasan) untuk setiap baris dengan kolom wajib kosong, format NIM salah, atau jenjang di luar enum.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { escapeCSV, importAnggotaCSV } from "@/lib/domain/csv";
import {
  HEADER_ANGGOTA,
  JENJANG,
  KOLOM_WAJIB,
  keBarisAnggota,
  NIM_REGEX,
  type BarisAnggota,
  type DataAnggota,
  type KolomAnggota,
} from "@/lib/validation/anggota";
import { dataAnggotaArb, NUM_RUNS } from "./arbitraries";

type Cacat = { jenis: "kosong"; kolom: KolomAnggota; isi: string } | { jenis: "nim"; isi: string } | { jenis: "jenjang"; isi: string };

const cacatArb: fc.Arbitrary<Cacat> = fc.oneof(
  fc.record({ jenis: fc.constant("kosong" as const), kolom: fc.constantFrom(...KOLOM_WAJIB), isi: fc.constantFrom("", "  ", "\t") }),
  fc.record({
    jenis: fc.constant("nim" as const),
    isi: fc.oneof(fc.string({ minLength: 1, maxLength: 14 }), fc.stringMatching(/^[0-9]{9}$/), fc.stringMatching(/^[A-Z]{2}[0-9]{8}$/)).filter(
      (v) => v.trim() !== "" && !NIM_REGEX.test(v.trim().toUpperCase()),
    ),
  }),
  fc.record({
    jenis: fc.constant("jenjang" as const),
    isi: fc.oneof(fc.constantFrom("Pandega", "penegak", "calon pandega", "anggota"), fc.string({ minLength: 1, maxLength: 12 })).filter(
      (v) => v.trim() !== "" && !(JENJANG as readonly string[]).includes(v.trim()),
    ),
  }),
);

function kolomCacat(c: Cacat): KolomAnggota {
  return c.jenis === "kosong" ? c.kolom : c.jenis;
}

function serialisasi(baris: BarisAnggota[]): string {
  const lines = [HEADER_ANGGOTA.join(","), ...baris.map((b) => HEADER_ANGGOTA.map((k) => escapeCSV(b[k])).join(","))];
  return lines.join("\r\n") + "\r\n";
}

describe("Property 2: validasi baris CSV (Req 4.1, 4.2)", () => {
  it("hanya baris valid disimpan; tiap baris tak valid dilaporkan dengan nomor baris, kolom, dan alasan", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(dataAnggotaArb, fc.option(cacatArb, { nil: null })), { maxLength: 25 }), (rows) => {
        const valid: DataAnggota[] = [];
        const invalid = new Map<number, KolomAnggota>();
        const baris = rows.map(([d, cacat], i) => {
          const b = keBarisAnggota(d);
          if (!cacat) {
            valid.push(d);
            return b;
          }
          invalid.set(i + 2, kolomCacat(cacat));
          return { ...b, [kolomCacat(cacat)]: cacat.isi };
        });

        const hasil = importAnggotaCSV(serialisasi(baris));
        expect(hasil.ok).toEqual(valid);
        expect(new Set(hasil.errors.map((e) => e.baris))).toEqual(new Set(invalid.keys()));
        for (const [nomor, kolom] of invalid) {
          const e = hasil.errors.filter((x) => x.baris === nomor);
          expect(e).toHaveLength(1);
          expect(e[0]!.kolom).toBe(kolom);
          expect(e[0]!.alasan.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("header tanpa kolom wajib ditolak di baris 1 tanpa menyimpan apa pun", () => {
    fc.assert(
      fc.property(fc.constantFrom(...KOLOM_WAJIB), fc.array(dataAnggotaArb, { minLength: 1, maxLength: 5 }), (hilang, xs) => {
        const header = HEADER_ANGGOTA.filter((k) => k !== hilang);
        const csv = [header.join(","), ...xs.map((d) => header.map((k) => escapeCSV(keBarisAnggota(d)[k])).join(","))].join("\n");
        const hasil = importAnggotaCSV(csv);
        expect(hasil.ok).toEqual([]);
        expect(hasil.errors).toContainEqual(expect.objectContaining({ baris: 1, kolom: hilang }));
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
