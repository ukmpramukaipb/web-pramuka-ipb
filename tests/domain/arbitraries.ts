import fc from "fast-check";
import type { Bobot } from "@/lib/domain/keaktifan";
import type { Transaksi } from "@/lib/domain/keuangan";
import { JENIS_KELAMIN, JENJANG, RACANA, STATUS_ANGGOTA, type DataAnggota } from "@/lib/validation/anggota";

export const NUM_RUNS = 200;

/** Teks yang memuat koma, kutip, baris baru, dan non-ASCII; sudah ter-trim dan tidak kosong. */
export function teksCsv(maxLength = 40): fc.Arbitrary<string> {
  const unit = fc.oneof(
    fc.constantFrom(",", '"', "\n", "\r\n", "\r", " ", ";", "é", "ñ", "—", "Ø"),
    fc.string({ minLength: 1, maxLength: 1 }),
  );
  return fc
    .array(unit, { minLength: 1, maxLength: maxLength })
    .map((xs) => xs.join(""))
    .filter((s) => s.trim() === s && s.length > 0 && s.length <= 120);
}

export const tanggalIsoArb = fc
  .date({ min: new Date("1950-01-01T00:00:00Z"), max: new Date("2100-12-31T00:00:00Z"), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

export const nimArb = fc.stringMatching(/^[A-Z][0-9]{8,10}$/);

export const dataAnggotaArb: fc.Arbitrary<DataAnggota> = fc.record({
  nama: teksCsv(),
  nim: fc.option(nimArb, { nil: null }),
  jenisKelamin: fc.constantFrom(...JENIS_KELAMIN),
  racana: fc.constantFrom(...RACANA),
  fakultas: teksCsv(),
  angkatan: fc.integer({ min: 1950, max: 2100 }),
  kontak: teksCsv(),
  jenjang: fc.constantFrom(...JENJANG),
  tanggalPelantikan: fc.option(tanggalIsoArb, { nil: null }),
  bidang: fc.option(teksCsv(), { nil: null }),
  status: fc.constantFrom(...STATUS_ANGGOTA),
});

/** Bobot bulat yang berjumlah tepat 100: empat potongan dari tiga titik potong. */
export const bobotValidArb: fc.Arbitrary<Bobot> = fc
  .tuple(fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }), fc.integer({ min: 0, max: 100 }))
  .map(([a, b, c]) => {
    const [x, y, z] = [a, b, c].sort((p, q) => p - q) as [number, number, number];
    return { kehadiran: x, tugas: y - x, rekaKerja: z - y, iuran: 100 - z };
  });

export const T0 = Date.UTC(2025, 0, 1);
export const HARI = 86_400_000;

/** Daftar Transaksi dengan id unik pada beberapa Buku_Kas, tanggal dalam ~2 tahun sejak T0. */
export function transaksiArb(opsi: { bukuKas?: string[]; maxLength?: number } = {}): fc.Arbitrary<Transaksi[]> {
  const buku = opsi.bukuKas ?? ["kas-induk", "kas-dr"];
  return fc
    .array(
      fc.record({
        bukuKasId: fc.constantFrom(...buku),
        tanggal: fc.integer({ min: T0, max: T0 + 730 * HARI }).map((t) => new Date(t)),
        jenis: fc.constantFrom("Pemasukan" as const, "Pengeluaran" as const),
        nominal: fc.integer({ min: 1, max: 50_000_000 }),
        kategori: fc.constantFrom("Iuran", "Konsumsi", "Transport", "Sponsor", "ATK"),
        keterangan: fc.string({ maxLength: 20 }),
        iuranId: fc.option(fc.uuid(), { nil: null }),
        dibatalkan: fc.boolean(),
      }),
      { maxLength: opsi.maxLength ?? 40 },
    )
    .map((xs) => xs.map((x, i) => ({ ...x, id: `t${i}` })));
}
