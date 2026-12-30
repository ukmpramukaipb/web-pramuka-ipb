/**
 * Aturan privasi data diri Anggota (PURE).
 *
 * - Data pribadi (tempat dan tanggal lahir, agama, alamat domisili, kontak darurat): tampil ke Anggota pemiliknya dan
 *   ke Peran yang memang boleh membuka detail Anggota itu (izin `anggota.baca` dengan scope-nya, atau Pembina lewat
 *   `pembina.pantau`). Tidak dimuat di daftar/tabel buku induk, ekspor CSV, halaman publik, maupun notifikasi.
 * - Data kesehatan (golongan darah, catatan kesehatan): lebih sempit, hanya izin `anggota.kesehatan`, yaitu
 *   Sekretaris, Ketua Dewan Racana, Pemangku Adat, Pembina, dan pemiliknya. Bendahara, Kepala Bidang, Huminfo,
 *   dan Admin Sistem tidak melihatnya di aplikasi. Cadangan lengkap (Admin Sistem) tetap memuat seluruh tabel.
 * - Log Audit mencatat bahwa data kesehatan berubah, tetapi isinya disamarkan.
 */
import { can, type AuthzSubject } from "@/lib/authz/can";
import type { AnggotaRecord } from "./types";

export const FIELD_KESEHATAN = ["golonganDarah", "catatanKesehatan"] as const;
export const FIELD_PRIBADI = ["tempatLahir", "tanggalLahir", "agama", "alamatDomisili", "kontakDaruratNama", "kontakDaruratHubungan", "kontakDaruratTelepon"] as const;
/** Seluruh kolom data diri tambahan. */
export const FIELD_DATA_DIRI = [...FIELD_PRIBADI, ...FIELD_KESEHATAN] as const;
export type FieldDataDiri = (typeof FIELD_DATA_DIRI)[number];

export function bolehLihatKesehatan(user: AuthzSubject, anggotaId: string): boolean {
  return can(user, "anggota.kesehatan", { anggotaId });
}

type DenganDataDiri = Partial<Pick<AnggotaRecord, FieldDataDiri>>;

/** Salinan tanpa kolom data diri tambahan (untuk daftar dan tabel). */
export function tanpaDataDiri<T extends DenganDataDiri>(a: T): T {
  const out = { ...a };
  for (const k of FIELD_DATA_DIRI) delete out[k];
  return out;
}

/** Salinan tanpa data kesehatan (pembaca detail yang tidak berizin `anggota.kesehatan`). */
export function tanpaKesehatan<T extends DenganDataDiri>(a: T): T {
  const out = { ...a };
  for (const k of FIELD_KESEHATAN) delete out[k];
  return out;
}

export const DISAMARKAN = "(disembunyikan)";

/** Satu objek untuk Log Audit (mis. anggota baru): isi data kesehatan diganti penanda. */
export function samarkanAudit<T extends object>(v: T): T {
  const out = { ...v } as Record<string, unknown>;
  for (const k of FIELD_KESEHATAN) if (out[k] !== undefined && out[k] !== null) out[k] = DISAMARKAN;
  return out as T;
}

/**
 * Pasangan sebelum/sesudah untuk Log Audit: isi data kesehatan disamarkan, tetapi perubahan tetap terlihat
 * ("isi lama" → "isi baru", atau kosong → terisi).
 */
export function samarkanPasanganAudit<A extends object, B extends object>(sebelum: A, sesudah: B): [A, B] {
  const s = { ...sebelum } as Record<string, unknown>;
  const t = { ...sesudah } as Record<string, unknown>;
  for (const k of FIELD_KESEHATAN) {
    const lama = s[k];
    const baru = t[k];
    const berubah = k in t && lama !== baru;
    if (lama !== undefined && lama !== null) s[k] = berubah ? "(isi lama disembunyikan)" : DISAMARKAN;
    if (baru !== undefined && baru !== null) t[k] = berubah ? "(isi baru disembunyikan)" : DISAMARKAN;
  }
  return [s as A, t as B];
}
