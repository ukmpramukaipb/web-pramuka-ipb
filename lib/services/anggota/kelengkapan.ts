/**
 * Kelengkapan data diri Anggota (PURE, aman diimpor Client Component).
 *
 * Yang dihitung hanya kolom penting untuk administrasi dan keadaan darurat. Golongan darah dan catatan
 * kesehatan sengaja tidak dihitung: opsional, sensitif, dan tidak semua orang tahu golongan darahnya.
 */
import type { AnggotaRecord } from "./types";

type Sumber = Partial<
  Pick<AnggotaRecord, "nim" | "fakultas" | "angkatan" | "kontak" | "tempatLahir" | "tanggalLahir" | "agama" | "alamatDomisili" | "kontakDaruratNama" | "kontakDaruratTelepon">
>;

const ada = (v: string | number | null | undefined) => (typeof v === "string" ? v.trim().length > 0 : v !== null && v !== undefined);

/** Urutan butir = urutan tampil di daftar "yang belum diisi". */
export const BUTIR_KELENGKAPAN: readonly { kunci: string; label: string; terisi: (a: Sumber) => boolean }[] = [
  { kunci: "nim", label: "NIM", terisi: (a) => ada(a.nim) },
  { kunci: "fakultas", label: "Fakultas", terisi: (a) => ada(a.fakultas) },
  { kunci: "angkatan", label: "Angkatan", terisi: (a) => ada(a.angkatan) },
  { kunci: "kontak", label: "Nomor WhatsApp", terisi: (a) => ada(a.kontak) },
  { kunci: "tempatLahir", label: "Tempat lahir", terisi: (a) => ada(a.tempatLahir) },
  { kunci: "tanggalLahir", label: "Tanggal lahir", terisi: (a) => ada(a.tanggalLahir) },
  { kunci: "agama", label: "Agama", terisi: (a) => ada(a.agama) },
  { kunci: "alamatDomisili", label: "Alamat domisili", terisi: (a) => ada(a.alamatDomisili) },
  { kunci: "kontakDarurat", label: "Kontak darurat (nama dan nomor)", terisi: (a) => ada(a.kontakDaruratNama) && ada(a.kontakDaruratTelepon) },
];

export interface Kelengkapan {
  terisi: number;
  total: number;
  /** Label butir yang belum diisi, urut seperti formulir. */
  kurang: string[];
  /** 0–100, dibulatkan ke bawah agar 100 hanya bila benar-benar lengkap. */
  persen: number;
}

export function kelengkapanDataDiri(a: Sumber): Kelengkapan {
  const kurang = BUTIR_KELENGKAPAN.filter((b) => !b.terisi(a)).map((b) => b.label);
  const total = BUTIR_KELENGKAPAN.length;
  const terisi = total - kurang.length;
  return { terisi, total, kurang, persen: Math.floor((terisi / total) * 100) };
}
