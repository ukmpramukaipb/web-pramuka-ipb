/**
 * Perbandingan nilai sebelum/sesudah Log_Audit (PURE, Req 30.1). Objek bertingkat diratakan menjadi
 * jalur bertitik (`a.b[0]`) sehingga tampilan hanya memuat bagian yang benar-benar berubah.
 */
export type JenisPerubahan = "tambah" | "ubah" | "hapus";

export interface PerubahanNilai {
  jalur: string;
  jenis: JenisPerubahan;
  sebelum: unknown;
  sesudah: unknown;
}

const LAPIS_MAKS = 6;

function adalahBerkas(v: unknown): v is Record<string, unknown> | unknown[] {
  return typeof v === "object" && v !== null;
}

function ratakan(nilai: unknown, jalur: string, keluar: Map<string, unknown>, lapis: number): void {
  if (adalahBerkas(nilai) && lapis < LAPIS_MAKS) {
    const entri = Array.isArray(nilai) ? nilai.map((v, i) => [`${jalur}[${i}]`, v] as const) : Object.entries(nilai).map(([k, v]) => [jalur ? `${jalur}.${k}` : k, v] as const);
    if (entri.length > 0) {
      for (const [k, v] of entri) ratakan(v, k, keluar, lapis + 1);
      return;
    }
  }
  keluar.set(jalur || "(nilai)", nilai);
}

function sama(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** Daftar perubahan dari `sebelum` ke `sesudah`; kosong bila keduanya sama. Urut menurut jalur. */
export function bandingkanNilai(sebelum: unknown, sesudah: unknown): PerubahanNilai[] {
  const a = new Map<string, unknown>();
  const b = new Map<string, unknown>();
  if (sebelum !== null && sebelum !== undefined) ratakan(sebelum, "", a, 0);
  if (sesudah !== null && sesudah !== undefined) ratakan(sesudah, "", b, 0);
  const jalur = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x.localeCompare(y));
  const out: PerubahanNilai[] = [];
  for (const j of jalur) {
    const ada = a.has(j);
    const baru = b.has(j);
    if (ada && baru) {
      if (!sama(a.get(j), b.get(j))) out.push({ jalur: j, jenis: "ubah", sebelum: a.get(j), sesudah: b.get(j) });
    } else if (baru) out.push({ jalur: j, jenis: "tambah", sebelum: undefined, sesudah: b.get(j) });
    else out.push({ jalur: j, jenis: "hapus", sebelum: a.get(j), sesudah: undefined });
  }
  return out;
}

/** Teks ringkas satu nilai untuk sel diff; teks panjang dipotong. */
export function teksNilai(v: unknown, maks = 120): string {
  if (v === undefined) return "—";
  if (v === null) return "kosong";
  const t = typeof v === "string" ? v : JSON.stringify(v);
  return t.length > maks ? `${t.slice(0, maks - 1)}…` : t;
}
