import { ROLE_LABELS, ROLES, type Role } from "@/lib/authz/roles";

import type { RingkasPanduan } from "./cari";
import { PANDUAN } from "./panduan";
import { KATEGORI_BANTUAN, type Panduan } from "./types";

export { cocokKueri, type RingkasPanduan } from "./cari";
export { PANDUAN } from "./panduan";
export { KATEGORI_BANTUAN, type KategoriBantuan, type Langkah, type Panduan, type TanyaJawab } from "./types";

export function panduanBySlug(slug: string): Panduan | undefined {
  return PANDUAN.find((p) => p.slug === slug);
}

/** Pecah teks bertanda `**tebal**` menjadi potongan untuk dirender. */
export function pecahTebal(teks: string): { teks: string; tebal: boolean }[] {
  return teks
    .split("**")
    .map((bagian, i) => ({ teks: bagian, tebal: i % 2 === 1 }))
    .filter((b) => b.teks.length > 0);
}

/** Teks polos tanpa penanda tebal. */
export function teksPolos(teks: string): string {
  return teks.replaceAll("**", "");
}

/** Peran yang biasanya tidak sekaligus Anggota racana; tetap disebut walau ada "Semua anggota". */
const BUKAN_ANGGOTA: readonly Role[] = ["Pembina", "Admin_Sistem"];

/**
 * Siapa yang bisa, dalam kata sehari-hari: "Semua pengguna", "Semua anggota" (pengurus juga Anggota), atau
 * daftar Peran, mis. ["Sekretaris", "Ketua Dewan Racana"].
 */
export function daftarSiapa(p: Pick<Panduan, "peran">): string[] {
  if (ROLES.every((r) => p.peran.includes(r))) return ["Semua pengguna"];
  if (p.peran.includes("Anggota")) return ["Semua anggota", ...p.peran.filter((r) => BUKAN_ANGGOTA.includes(r)).map((r) => ROLE_LABELS[r])];
  return p.peran.map((r) => ROLE_LABELS[r]);
}

export function labelSiapa(p: Pick<Panduan, "peran">): string {
  return daftarSiapa(p).join(", ");
}

/** Panduan relevan untuk pemilik Peran ini. */
export function untukPeran(p: Pick<Panduan, "peran">, roles: readonly Role[]): boolean {
  return p.peran.some((r) => roles.includes(r));
}

/** Seluruh teks yang dicari, huruf kecil, tanpa penanda. */
export function teksCari(p: Panduan): string {
  return [
    p.judul,
    p.ringkasan,
    p.kategori,
    labelSiapa(p),
    ...(p.kataKunci ?? []),
    ...p.langkah.flatMap((l) => [l.teks, l.catatan ?? ""]),
    ...(p.tips ?? []),
    ...(p.tanyaJawab ?? []).flatMap((t) => [t.tanya, t.jawab]),
  ]
    .map(teksPolos)
    .join(" ")
    .toLowerCase();
}

export function ringkasPanduan(roles: readonly Role[] | null): RingkasPanduan[] {
  return PANDUAN.map((p) => ({
    slug: p.slug,
    judul: p.judul,
    ringkasan: p.ringkasan,
    kategori: p.kategori,
    siapa: labelSiapa(p),
    jumlahLangkah: p.langkah.length,
    untukAnda: roles ? untukPeran(p, roles) : true,
    cari: teksCari(p),
  })).sort((a, b) => KATEGORI_BANTUAN.indexOf(a.kategori) - KATEGORI_BANTUAN.indexOf(b.kategori));
}
