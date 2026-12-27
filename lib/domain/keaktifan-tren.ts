/** Bantuan murni untuk tren dan aktivitas terakhir Skor_Keaktifan (Req 12.6, 13.5). */

export interface TitikSkor {
  /** `YYYY-MM-DD` */
  periodeHitung: string;
  skor: number;
}

export interface TitikTren {
  /** `YYYY-MM` */
  bulan: string;
  skor: number;
}

/** Skor terakhir pada setiap bulan, urut naik, dipotong ke `jumlah` bulan terbaru. */
export function trenBulanan(titik: readonly TitikSkor[], jumlah = 6): TitikTren[] {
  const terakhir = new Map<string, TitikSkor>();
  for (const t of titik) {
    const bulan = t.periodeHitung.slice(0, 7);
    const ada = terakhir.get(bulan);
    if (!ada || ada.periodeHitung <= t.periodeHitung) terakhir.set(bulan, t);
  }
  return [...terakhir.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-jumlah)
    .map(([bulan, t]) => ({ bulan, skor: t.skor }));
}

/** Aktivitas terbaru dari Hadir/Terlambat dan Tugas selesai; bila tidak ada, `fallback` (tanggal bergabung). */
export function aktivitasTerakhir(waktu: readonly (Date | null | undefined)[], fallback: Date): Date {
  let terbaru = fallback;
  for (const w of waktu) if (w && w.getTime() > terbaru.getTime()) terbaru = w;
  return terbaru;
}

const NAMA_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"] as const;

/** `2026-03` → `Mar 26`. */
export function labelBulan(kunci: string): string {
  const [y, m] = kunci.split("-");
  const nama = NAMA_BULAN[Number(m) - 1] ?? kunci;
  return `${nama} ${String(y).slice(2)}`;
}
