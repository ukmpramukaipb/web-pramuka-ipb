/** Render `DokumenLaporan` ke PDF dengan pembuat PDF yang sama dipakai rekap presensi (`simple-pdf`). */
import type { DokumenLaporan } from "@/lib/domain/laporan-keuangan";
import { buatPdf } from "./simple-pdf";

export function laporanKePdf(doc: DokumenLaporan): Uint8Array {
  return buatPdf({
    judul: doc.judul,
    subjudul: doc.subjudul,
    kolom: doc.kolom.map((k) => ({ judul: k.judul, lebar: k.lebar, rata: k.rata })),
    baris: doc.baris.map((b) => b.sel.map((s) => s.teks)),
  });
}
