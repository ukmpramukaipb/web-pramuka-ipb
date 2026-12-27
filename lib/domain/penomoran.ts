/**
 * Penomoran tiket Request_Desain dan Surat Keluar (PURE). Req 22.3, 26.4.
 * Pemanggil membaca `urutTerakhir` dan menyimpan hasil dalam satu transaksi DB (kunci baris)
 * agar unik meski ada pengajuan bersamaan.
 */
import { FormatNomorTidakValidError, ValidasiDomainError } from "./errors";
import { bulanWIB, tahunWIB } from "./waktu";

export interface NomorBerikut {
  nomor: string;
  urut: number;
}

function cekUrut(urutTerakhir: number): void {
  if (!Number.isSafeInteger(urutTerakhir) || urutTerakhir < 0) {
    throw new ValidasiDomainError("urutTerakhir", "Nomor urut terakhir harus bilangan bulat ≥ 0.");
  }
}

export const PANJANG_URUT_TIKET = 4;

/** Tiket `HMI-TAHUN-URUT`, urut per tahun mulai 1 dan diisi nol sampai 4 digit (mis. HMI-2026-0007). */
export function nomorTiketBerikut(tahun: number, urutTerakhir: number): NomorBerikut {
  if (!Number.isInteger(tahun) || tahun < 1000 || tahun > 9999) throw new ValidasiDomainError("tahun", "Tahun harus 4 digit.");
  cekUrut(urutTerakhir);
  const urut = urutTerakhir + 1;
  return { nomor: `HMI-${tahun}-${String(urut).padStart(PANJANG_URUT_TIKET, "0")}`, urut };
}

const TIKET_REGEX = /^HMI-(\d{4})-(\d+)$/;
export function uraiNomorTiket(nomor: string): { tahun: number; urut: number } | null {
  const m = TIKET_REGEX.exec(nomor);
  return m ? { tahun: Number(m[1]), urut: Number(m[2]) } : null;
}

const ROMAWI = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"] as const;

/**
 * Placeholder format surat (diatur Admin_Sistem):
 * `{URUT}` atau `{URUT:n}` (diisi nol sampai n digit), `{TAHUN}`, `{BULAN}` (2 digit), `{BULAN_ROMAWI}`.
 * Contoh: `{URUT:3}/RSTK-IPK/{BULAN_ROMAWI}/{TAHUN}` → `001/RSTK-IPK/XI/2026`.
 */
const TOKEN_REGEX = /\{(URUT(?::(\d{1,2}))?|TAHUN|BULAN|BULAN_ROMAWI)\}/g;

type Bagian = { jenis: "literal"; teks: string } | { jenis: "URUT"; lebar: number } | { jenis: "TAHUN" | "BULAN" | "BULAN_ROMAWI" };

function uraiFormat(format: string): Bagian[] {
  const out: Bagian[] = [];
  let posisi = 0;
  for (const m of format.matchAll(TOKEN_REGEX)) {
    if (m.index > posisi) out.push({ jenis: "literal", teks: format.slice(posisi, m.index) });
    const nama = m[1]!;
    if (nama.startsWith("URUT")) out.push({ jenis: "URUT", lebar: m[2] ? Number(m[2]) : 0 });
    else out.push({ jenis: nama as "TAHUN" | "BULAN" | "BULAN_ROMAWI" });
    posisi = m.index + m[0].length;
  }
  if (posisi < format.length) out.push({ jenis: "literal", teks: format.slice(posisi) });
  return out;
}

/** Bagian yang dapat menghasilkan angka di tepi yang bersebelahan. */
function tepiAngka(b: Bagian | undefined, sisi: "awal" | "akhir"): boolean {
  if (!b) return false;
  if (b.jenis === "literal") return /\d/.test(sisi === "awal" ? b.teks[0]! : b.teks[b.teks.length - 1]!);
  return b.jenis !== "BULAN_ROMAWI";
}

/**
 * Validasi format: tepat satu `{URUT}` dan tidak bersebelahan dengan angka lain, sehingga urut
 * selalu menjadi deret angka tersendiri dan nomor berbeda untuk urut berbeda (Req 26.4).
 */
export function validasiFormatSurat(format: string): void {
  const bagian = uraiFormat(format);
  const idx = bagian.flatMap((b, i) => (b.jenis === "URUT" ? [i] : []));
  if (idx.length !== 1) throw new FormatNomorTidakValidError(format, "Format harus memuat tepat satu {URUT}.");
  const i = idx[0]!;
  if (tepiAngka(bagian[i - 1], "akhir") || tepiAngka(bagian[i + 1], "awal")) {
    throw new FormatNomorTidakValidError(format, "{URUT} harus dipisahkan dari angka lain dengan pemisah, mis. '/' atau '-'.");
  }
}

/** Nomor Surat Keluar berikutnya sesuai format (Req 26.4). Bulan/tahun mengikuti tanggal WIB. */
export function nomorSuratBerikut(format: string, urutTerakhir: number, tanggal: Date): NomorBerikut {
  validasiFormatSurat(format);
  cekUrut(urutTerakhir);
  const urut = urutTerakhir + 1;
  const bulan = bulanWIB(tanggal);
  const nomor = uraiFormat(format)
    .map((b) => {
      switch (b.jenis) {
        case "literal":
          return b.teks;
        case "URUT":
          return String(urut).padStart(b.lebar, "0");
        case "TAHUN":
          return String(tahunWIB(tanggal));
        case "BULAN":
          return String(bulan).padStart(2, "0");
        case "BULAN_ROMAWI":
          return ROMAWI[bulan - 1]!;
      }
    })
    .join("");
  return { nomor, urut };
}
