/**
 * Pembuat PDF tabel sederhana (PURE, tanpa dependensi): A4 lanskap, font Courier (monospasi) agar kolom
 * rata, header diulang per halaman, nomor halaman di kaki. Teks dikodekan WinAnsi (Latin-1); karakter di
 * luar rentang diganti "?". Dipakai ekspor rekap presensi (Req 8.4).
 */
export interface KolomPdf {
  judul: string;
  /** Lebar kolom dalam jumlah karakter. */
  lebar: number;
  rata?: "kiri" | "kanan";
}

export interface DokumenPdf {
  judul: string;
  subjudul?: string;
  kolom: readonly KolomPdf[];
  baris: readonly (readonly string[])[];
}

const LEBAR = 842;
const TINGGI = 595;
const MARGIN = 36;
const UKURAN = 8;
const TINGGI_BARIS = 11.5;
const LEBAR_KARAKTER = 0.6 * UKURAN;

function aman(teks: string): string {
  let out = "";
  for (const ch of teks.normalize("NFC")) {
    const kode = ch.codePointAt(0)!;
    out += kode >= 32 && kode <= 255 ? ch : "?";
  }
  return out;
}

function escapePdf(teks: string): string {
  return aman(teks).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function isiSel(teks: string, kolom: KolomPdf): string {
  const t = aman(teks).replace(/\s+/g, " ");
  const dipotong = t.length > kolom.lebar ? `${t.slice(0, Math.max(0, kolom.lebar - 1))}~` : t;
  return kolom.rata === "kanan" ? dipotong.padStart(kolom.lebar) : dipotong.padEnd(kolom.lebar);
}

function baris(sel: readonly string[], kolom: readonly KolomPdf[]): string {
  return kolom.map((k, i) => isiSel(sel[i] ?? "", k)).join("  ");
}

export function buatPdf(doc: DokumenPdf): Uint8Array {
  const lebarBaris = doc.kolom.reduce((n, k) => n + k.lebar, 0) + 2 * (doc.kolom.length - 1);
  if (lebarBaris * LEBAR_KARAKTER > LEBAR - 2 * MARGIN) throw new Error("Lebar kolom melebihi lebar halaman.");
  const kepala = 3;
  const tinggiIsi = TINGGI - 2 * MARGIN - (kepala + 2) * TINGGI_BARIS;
  const perHalaman = Math.max(1, Math.floor(tinggiIsi / TINGGI_BARIS));
  const halaman: (readonly (readonly string[])[])[] = [];
  for (let i = 0; i < Math.max(doc.baris.length, 1); i += perHalaman) halaman.push(doc.baris.slice(i, i + perHalaman));

  // Objek: 1 Katalog, 2 Pages, 3 Courier, 4 Courier-Bold, lalu pasangan (Page, Content) per halaman.
  const objek: string[] = [];
  const idPage = (n: number) => 5 + n * 2;
  const idContent = (n: number) => 6 + n * 2;
  objek[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objek[2] = `<< /Type /Pages /Count ${halaman.length} /Kids [${halaman.map((_, n) => `${idPage(n)} 0 R`).join(" ")}] >>`;
  objek[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>";
  objek[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>";

  halaman.forEach((isi, n) => {
    const cmd: string[] = [];
    const teks = (font: "F1" | "F2", ukuran: number, x: number, y: number, s: string) => cmd.push(`BT /${font} ${ukuran} Tf 1 0 0 1 ${x} ${y.toFixed(2)} Tm (${escapePdf(s)}) Tj ET`);
    let y = TINGGI - MARGIN - 12;
    teks("F2", 13, MARGIN, y, doc.judul);
    y -= 15;
    if (doc.subjudul) teks("F1", 9, MARGIN, y, doc.subjudul);
    y -= TINGGI_BARIS * 2;
    teks("F2", UKURAN, MARGIN, y, baris(doc.kolom.map((k) => k.judul), doc.kolom));
    cmd.push(`0.5 w ${MARGIN} ${(y - 3).toFixed(2)} m ${LEBAR - MARGIN} ${(y - 3).toFixed(2)} l S`);
    y -= TINGGI_BARIS + 2;
    for (const b of isi) {
      teks("F1", UKURAN, MARGIN, y, baris(b, doc.kolom));
      y -= TINGGI_BARIS;
    }
    teks("F1", 7, MARGIN, MARGIN - 10, `Halaman ${n + 1} dari ${halaman.length}`);
    const aliran = cmd.join("\n");
    objek[idPage(n)] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LEBAR} ${TINGGI}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idContent(n)} 0 R >>`;
    objek[idContent(n)] = `<< /Length ${Buffer.byteLength(aliran, "latin1")} >>\nstream\n${aliran}\nendstream`;
  });

  const bagian: Buffer[] = [Buffer.from("%PDF-1.4\n", "latin1")];
  const offset: number[] = [];
  let posisi = bagian[0]!.length;
  for (let i = 1; i < objek.length; i++) {
    const b = Buffer.from(`${i} 0 obj\n${objek[i]}\nendobj\n`, "latin1");
    offset[i] = posisi;
    posisi += b.length;
    bagian.push(b);
  }
  const xref = [`xref\n0 ${objek.length}\n0000000000 65535 f \n`, ...offset.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  bagian.push(Buffer.from(`${xref}trailer\n<< /Size ${objek.length} /Root 1 0 R >>\nstartxref\n${posisi}\n%%EOF\n`, "latin1"));
  return new Uint8Array(Buffer.concat(bagian));
}
