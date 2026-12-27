/**
 * Render `DokumenLaporan` ke XLSX (exceljs). Sel bernilai angka ditulis sebagai angka (bukan teks) dengan format
 * Rupiah sehingga dapat dijumlah di Excel; nilainya sama persis dengan yang tampil di layar dan PDF (Req 21.2).
 */
import ExcelJS from "exceljs";
import type { DokumenLaporan } from "@/lib/domain/laporan-keuangan";

const FORMAT_RUPIAH = '"Rp"#,##0;-"Rp"#,##0';

export async function laporanKeXlsx(doc: DokumenLaporan): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Web Pramuka IPB";
  wb.created = new Date();
  const ws = wb.addWorksheet("Laporan", { views: [{ state: "frozen", ySplit: 3 }] });

  ws.addRow([doc.judul]).font = { bold: true, size: 14 };
  ws.addRow([doc.subjudul]).font = { size: 10 };
  const header = ws.addRow(doc.kolom.map((k) => k.judul));
  header.font = { bold: true };
  header.border = { bottom: { style: "thin" } };
  doc.kolom.forEach((k, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(10, Math.round(k.lebar * 1.1));
    if (k.rata === "kanan") header.getCell(i + 1).alignment = { horizontal: "right" };
  });

  for (const b of doc.baris) {
    const row = ws.addRow(b.sel.map((s) => (s.angka !== undefined ? s.angka : s.teks)));
    b.sel.forEach((s, i) => {
      const cell = row.getCell(i + 1);
      if (s.angka !== undefined) {
        cell.numFmt = FORMAT_RUPIAH;
        cell.alignment = { horizontal: "right" };
      } else if (doc.kolom[i]?.rata === "kanan") {
        cell.alignment = { horizontal: "right" };
      }
    });
    if (b.gaya !== "biasa") row.font = { bold: true };
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
