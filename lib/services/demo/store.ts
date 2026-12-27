/**
 * Penyimpanan data demo di memori proses (singleton `globalThis`, aman terhadap HMR dev).
 *
 * Pola untuk modul baru (rapat, keuangan, request desain, ...):
 *
 * ```ts
 * // lib/services/demo/seed/rapat.ts
 * export const demoRapat = defineDemoCollection("rapat", () => ({ rapat: [...], presensi: [...] }));
 * // repo-demo.ts
 * const { rapat } = demoRapat();   // diisi sekali saat pertama dipakai, lalu dipakai ulang
 * rapat.push(baru);                // mutasi langsung; bertahan sampai server dimulai ulang
 * ```
 *
 * Seeder boleh memanggil accessor koleksi lain (mis. butuh ID anggota) karena semuanya lazy.
 * Tidak memakai `server-only` agar dapat diuji di Vitest; jangan impor dari Client Component.
 */

type Store = Map<string, unknown>;

const globalForDemo = globalThis as unknown as { __pramukaDemoStore?: Store };

function store(): Store {
  globalForDemo.__pramukaDemoStore ??= new Map();
  return globalForDemo.__pramukaDemoStore;
}

/** Daftarkan koleksi demo bernama; mengembalikan accessor yang mengisi data saat pertama dipanggil. */
export function defineDemoCollection<T extends object>(nama: string, seed: () => T): () => T {
  return () => {
    const s = store();
    if (!s.has(nama)) s.set(nama, seed());
    return s.get(nama) as T;
  };
}

/** Kosongkan seluruh data demo (dipakai pengujian). */
export function resetDemoStore(): void {
  store().clear();
}

/** Daftar koleksi demo yang sudah terisi, nama → isi (baca saja; dipakai Cadangan Data). */
export function daftarKoleksiDemo(): ReadonlyMap<string, unknown> {
  return store();
}

/**
 * Jalankan `fn` secara "atomik" terhadap data demo: bila melempar, seluruh koleksi dipulihkan
 * ke kondisi sebelum `fn` (meniru rollback transaksi basis data).
 */
export async function demoTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const s = store();
  const snapshot = structuredClone(new Map(s));
  try {
    return await fn();
  } catch (error) {
    s.clear();
    for (const [k, v] of snapshot) s.set(k, v);
    throw error;
  }
}

/** UUID deterministik untuk data contoh: `00000000-0000-4000-8{ns}-{n}`. */
export function demoId(ns: number, n: number): string {
  return `00000000-0000-4000-8${ns.toString(16).padStart(3, "0")}-${n.toString(16).padStart(12, "0")}`;
}

export function newId(): string {
  return crypto.randomUUID();
}
