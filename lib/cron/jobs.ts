/**
 * Registri job cron (tugas 8.3, Req 25.1, 25.4). Dipanggil `app/api/cron/[job]/route.ts`.
 *
 * - `tick`   : proses outbox (email + pengingat terjadwal). Dipicu tiap 15 menit dari luar
 *              (GitHub Actions `.github/workflows/cron.yml` atau cron-job.org). Idempoten dan aman
 *              tumpang tindih: entri outbox diklaim sebelum diproses (lihat `prosesOutbox`).
 * - `harian` : 06.00 WIB via Vercel Cron — langkah per modul lalu `tick`.
 * Setiap jalannya dicatat di Status Sistem (`lib/services/sistem`).
 *
 * Langkah yang modulnya belum dibangun terdaftar sebagai no-op; modul terkait menggantinya dengan
 * implementasi (cukup ubah `jalankan` pada entri di `LANGKAH_HARIAN`).
 */
import { bersihkanBatasPercobaan } from "@/lib/auth/batas-store";
import { prosesOutbox, type RingkasanOutbox } from "@/lib/notif";
import { pengingatTenggatDesain } from "@/lib/services/desain/cron";
import { rekalkulasiHarian } from "@/lib/services/keaktifan";
import { peminjamanTerlambat } from "@/lib/services/inventaris/cron";
import { buatTagihanIuranBulanan, pengingatLaporanKeuangan } from "@/lib/services/keuangan/cron";
import { jalankanAktivasiKepengurusan } from "@/lib/services/organisasi/kepengurusan";
import { peringatanRapatBulanan } from "@/lib/services/rapat/cron";
import { tandaiTugasTerlambat } from "@/lib/services/tugas";
import { bersihkanUnggahanSementara } from "@/lib/services/unggah";

export interface HasilLangkah {
  langkah: string;
  status: "selesai" | "dilewati" | "gagal";
  detail?: unknown;
}

interface Langkah {
  nama: string;
  /** Modul/tugas yang akan mengisi langkah ini. */
  pemilik: string;
  jalankan: ((now: Date) => Promise<unknown>) | null;
}

const LANGKAH_HARIAN: Langkah[] = [
  { nama: "aktivasi_kepengurusan", pemilik: "Admin (Ganti Kepengurusan)", jalankan: jalankanAktivasiKepengurusan },
  { nama: "tagihan_iuran_bulanan", pemilik: "Keuangan (tugas 15.3)", jalankan: buatTagihanIuranBulanan },
  { nama: "pengingat_laporan_keuangan", pemilik: "Keuangan (tugas 15.4)", jalankan: pengingatLaporanKeuangan },
  { nama: "tugas_terlambat", pemilik: "Kegiatan & Tugas (tugas 13.3)", jalankan: tandaiTugasTerlambat },
  { nama: "rekalkulasi_keaktifan", pemilik: "Keaktifan (tugas 14.1–14.2)", jalankan: rekalkulasiHarian },
  { nama: "pengingat_tenggat_desain", pemilik: "Request Desain (tugas 18.2)", jalankan: pengingatTenggatDesain },
  { nama: "peminjaman_terlambat", pemilik: "Inventaris (tugas 19.3)", jalankan: peminjamanTerlambat },
  { nama: "peringatan_rapat_bulanan", pemilik: "Rapat (tugas 11.1)", jalankan: peringatanRapatBulanan },
  { nama: "bersihkan_batas_percobaan", pemilik: "Keamanan (pembatasan login & atur ulang sandi)", jalankan: bersihkanBatasPercobaan },
  { nama: "bersihkan_unggahan_sementara", pemilik: "Unggah langsung (berkas sementara/ > 24 jam)", jalankan: bersihkanUnggahanSementara },
];

/**
 * Batas satu putaran `tick`: pemicu luar (cron-job.org) memutus koneksi setelah 30 detik, jadi
 * putaran berhenti mengambil entri baru setelah 20 detik. Sisa antrean diproses putaran berikutnya.
 */
export const TICK = { batas: 50, anggaranMs: 20_000 } as const;

async function tick(now: Date): Promise<HasilLangkah[]> {
  const r: RingkasanOutbox = await prosesOutbox({ now, ...TICK });
  return [{ langkah: "proses_outbox", status: "selesai", detail: r }];
}

async function harian(now: Date): Promise<HasilLangkah[]> {
  const out: HasilLangkah[] = [];
  for (const l of LANGKAH_HARIAN) {
    if (!l.jalankan) {
      out.push({ langkah: l.nama, status: "dilewati", detail: `Belum diimplementasikan — ${l.pemilik}` });
      continue;
    }
    try {
      out.push({ langkah: l.nama, status: "selesai", detail: await l.jalankan(now) });
    } catch (error) {
      // Satu langkah gagal tidak menghentikan langkah lain; dicatat ke log server.
      console.error(`[cron] langkah ${l.nama} gagal`, error);
      out.push({ langkah: l.nama, status: "gagal", detail: error instanceof Error ? error.message : String(error) });
    }
  }
  return [...out, ...(await tick(now))];
}

export const JOBS = { tick, harian } as const;
export type JobName = keyof typeof JOBS;

export function isJobName(v: string): v is JobName {
  return Object.hasOwn(JOBS, v);
}
