/**
 * Pembatas laju sederhana (jendela geser) untuk endpoint publik tanpa sesi.
 *
 * Penyimpanan ada di memori proses. Pada hosting serverless setiap instans punya hitungan sendiri,
 * sehingga ini hanya lapisan pertama melawan penyalahgunaan; pengaman utama tetap validasi, NIM unik,
 * dan honeypot. Untuk batas global, ganti `store` dengan Redis/Upstash tanpa mengubah pemanggil.
 */
interface Jendela {
  waktu: number[];
}

const g = globalThis as typeof globalThis & { __pramukaRateLimit?: Map<string, Jendela> };
const store = (g.__pramukaRateLimit ??= new Map<string, Jendela>());

export interface HasilLaju {
  diizinkan: boolean;
  /** Detik sampai percobaan berikutnya diizinkan (0 bila diizinkan). */
  tungguDetik: number;
}

/** Catat satu percobaan untuk `kunci`; tolak bila sudah `maks` kali dalam `jendelaMs`. */
export function batasiLaju(kunci: string, opsi: { maks: number; jendelaMs: number }, now = Date.now()): HasilLaju {
  const awal = now - opsi.jendelaMs;
  const j = store.get(kunci) ?? { waktu: [] };
  j.waktu = j.waktu.filter((t) => t > awal);
  if (j.waktu.length >= opsi.maks) {
    store.set(kunci, j);
    return { diizinkan: false, tungguDetik: Math.max(1, Math.ceil((j.waktu[0]! + opsi.jendelaMs - now) / 1000)) };
  }
  j.waktu.push(now);
  store.set(kunci, j);
  // Pangkas kunci kedaluwarsa agar memori tidak tumbuh tanpa batas.
  if (store.size > 5000) {
    for (const [k, v] of store) if (v.waktu.every((t) => t <= awal)) store.delete(k);
  }
  return { diizinkan: true, tungguDetik: 0 };
}

export function resetBatasLaju(): void {
  store.clear();
}
