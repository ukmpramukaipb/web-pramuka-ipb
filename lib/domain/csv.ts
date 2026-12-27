/**
 * Pencetak_CSV dan Importir_CSV Data_Anggota (PURE). RFC 4180: pemisah koma, baris CRLF,
 * nilai yang memuat koma/kutip/baris baru dibungkus kutip ganda dan kutip digandakan.
 * Req 4.1, 4.2, 4.4, 4.5.
 */
import {
  barisAnggotaSchema,
  HEADER_ANGGOTA,
  KOLOM_WAJIB,
  keBarisAnggota,
  type DataAnggota,
  type KolomAnggota,
} from "@/lib/validation/anggota";

export interface RowError {
  /** Nomor baris seperti di spreadsheet: header = 1, rekaman data pertama = 2. */
  baris: number;
  kolom: string;
  alasan: string;
}

export interface HasilImpor {
  ok: DataAnggota[];
  /** Nomor baris spreadsheet untuk setiap elemen `ok` (indeks sama). */
  okBaris: number[];
  errors: RowError[];
}

const BOM = "\uFEFF";
const CRLF = "\r\n";

/** Escape satu nilai sesuai RFC 4180. Spasi tepi juga dikutip agar tidak hilang oleh editor spreadsheet. */
export function escapeCSV(nilai: string): string {
  return /[",\r\n]|^\s|\s$/.test(nilai) ? `"${nilai.replace(/"/g, '""')}"` : nilai;
}

/** Tulis Data_Anggota ke CSV UTF-8 dengan header templat (Req 4.4). BOM membantu Excel membaca UTF-8. */
export function exportAnggotaCSV(rows: readonly DataAnggota[], opsi: { bom?: boolean } = {}): string {
  const baris = [HEADER_ANGGOTA.map(escapeCSV).join(",")];
  for (const r of rows) {
    const b = keBarisAnggota(r);
    baris.push(HEADER_ANGGOTA.map((k) => escapeCSV(b[k])).join(","));
  }
  return (opsi.bom === false ? "" : BOM) + baris.join(CRLF) + CRLF;
}

/** Urai teks CSV RFC 4180 menjadi rekaman. Menerima akhir baris CRLF, LF, atau CR. */
export function parseCSV(teks: string): string[][] {
  const s = teks.startsWith(BOM) ? teks.slice(1) : teks;
  const rekaman: string[][] = [];
  let baris: string[] = [];
  let nilai = "";
  let dalamKutip = false;
  let i = 0;
  const akhiriNilai = () => {
    baris.push(nilai);
    nilai = "";
  };
  const akhiriBaris = () => {
    akhiriNilai();
    rekaman.push(baris);
    baris = [];
  };
  while (i < s.length) {
    const c = s[i]!;
    if (dalamKutip) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          nilai += '"';
          i += 2;
          continue;
        }
        dalamKutip = false;
      } else {
        nilai += c;
      }
      i++;
      continue;
    }
    if (c === '"' && nilai === "") {
      dalamKutip = true;
    } else if (c === ",") {
      akhiriNilai();
    } else if (c === "\r" || c === "\n") {
      akhiriBaris();
      if (c === "\r" && s[i + 1] === "\n") i++;
    } else {
      nilai += c; // toleran: karakter setelah kutip penutup ditambahkan apa adanya
    }
    i++;
  }
  if (nilai !== "" || baris.length > 0 || dalamKutip) akhiriBaris();
  return rekaman;
}

const kosong = (r: string[]) => r.length === 1 && r[0]!.trim() === "";

/**
 * Impor CSV Data_Anggota (Req 4.1, 4.2). Baris tidak valid tidak masuk `ok`; setiap masalah
 * dilaporkan sebagai (baris, kolom, alasan). Kolom header dicocokkan berdasarkan nama.
 */
export function importAnggotaCSV(csv: string): HasilImpor {
  const rekaman = parseCSV(csv);
  const errors: RowError[] = [];
  const ok: DataAnggota[] = [];
  const okBaris: number[] = [];
  if (rekaman.length === 0 || kosong(rekaman[0]!)) {
    return { ok, okBaris, errors: [{ baris: 1, kolom: "(header)", alasan: "Berkas kosong atau tanpa baris header" }] };
  }

  const header = rekaman[0]!.map((h) => h.trim().toLowerCase());
  const posisi = new Map<string, number>();
  header.forEach((h, idx) => {
    if (posisi.has(h)) errors.push({ baris: 1, kolom: h, alasan: "Nama kolom header ganda" });
    else posisi.set(h, idx);
  });
  for (const k of KOLOM_WAJIB) {
    if (!posisi.has(k)) errors.push({ baris: 1, kolom: k, alasan: "Kolom wajib tidak ada di header" });
  }
  if (errors.length > 0) return { ok, okBaris, errors };

  for (let r = 1; r < rekaman.length; r++) {
    const nilai = rekaman[r]!;
    if (kosong(nilai)) continue;
    const nomor = r + 1;
    if (nilai.length > header.length) {
      errors.push({ baris: nomor, kolom: "(baris)", alasan: `Jumlah nilai (${nilai.length}) melebihi kolom header (${header.length})` });
      continue;
    }
    const mentah = {} as Record<KolomAnggota, string>;
    for (const k of HEADER_ANGGOTA) {
      const idx = posisi.get(k);
      mentah[k] = idx === undefined ? "" : (nilai[idx] ?? "");
    }
    const hasil = barisAnggotaSchema.safeParse(mentah);
    if (hasil.success) {
      ok.push(hasil.data);
      okBaris.push(nomor);
      continue;
    }
    const sudah = new Set<string>();
    for (const issue of hasil.error.issues) {
      const kolom = String(issue.path[0] ?? "(baris)");
      if (sudah.has(kolom)) continue; // satu laporan per kolom
      sudah.add(kolom);
      errors.push({ baris: nomor, kolom, alasan: issue.message });
    }
  }
  return { ok, okBaris, errors };
}
