/**
 * Langkah cron Modul Keuangan, dipanggil `lib/cron/jobs.ts` tanpa sesi pengguna:
 *  - tagihan Iuran bulanan untuk setiap Anggota aktif (Req 19.2)
 *  - pengingat Bendahara 14 hari sebelum Musyawarah Racana (Req 21.4)
 * Keduanya idempoten: tagihan dijaga UNIQUE(anggota, bulan), pengingat dijaga kunci dedupe.
 */
import "server-only";
import { HARI_MS } from "@/lib/domain/waktu";
import { fmtBulan, fmtRupiah } from "@/lib/format";
import { jadwalkanPengingat, kirimNotifikasi } from "@/lib/notif";
import { anggotaRepo } from "../anggota/repo";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { rapatRepo } from "../rapat/repo";
import { withTransaction } from "../tx";
import { keuanganRepo } from "./repo";

export interface HasilTagihanIuran {
  bulan: string;
  nominal: number;
  dibuat: number;
}

/** Awal bulan WIB `YYYY-MM-01` untuk `now`. */
function awalBulan(now: Date): string {
  return `${hariIni(now).slice(0, 7)}-01`;
}

/** Buat tagihan Iuran berstatus Belum Lunas bagi Anggota aktif yang belum punya tagihan bulan berjalan. */
export async function buatTagihanIuranBulanan(now: Date): Promise<HasilTagihanIuran> {
  const bulan = awalBulan(now);
  const [aktif, nominal] = await Promise.all([anggotaRepo().listAll({ status: ["aktif"] }), keuanganRepo().nominalIuran()]);
  const ada = new Set((await keuanganRepo().listIuran({ bulan })).map((i) => i.anggotaId));
  const baru = aktif.filter((a) => !ada.has(a.id));
  if (baru.length === 0) return { bulan, nominal, dibuat: 0 };
  return withTransaction(async (u) => {
    const dibuat = await keuanganRepo(u.db).insertIuran(baru.map((a) => ({ anggotaId: a.id, bulan, nominal, status: "Belum Lunas" as const })));
    await u.audit({ pelakuId: null, aksi: "tagihan_iuran_dibuat", entitas: "iuran", entitasId: bulan, sesudah: { bulan, nominal, jumlah: dibuat.length } });
    const dibuatAnggota = new Set(dibuat.map((i) => i.anggotaId));
    const penerima = baru.filter((a) => dibuatAnggota.has(a.id) && a.userId).map((a) => a.userId!);
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Tagihan iuran ${fmtBulan(bulan)} sudah terbit`, isi: `Iuran ${fmtRupiah(nominal)} jatuh tempo akhir bulan.`, tautan: "/anggota/iuran" }, { db: u.db, now });
    return { bulan, nominal, dibuat: dibuat.length };
  });
}

export interface HasilPengingatLaporan {
  musyawarah: number;
  penerima: number;
}

const HARI_SEBELUM = 14;
/** Hanya Musyawarah Racana yang jatuh dalam jendela ini yang dijadwalkan pengingatnya. */
const JENDELA_HARI = 180;

/**
 * Antrekan pengingat ke Bendahara tepat 14 hari sebelum setiap Musyawarah Racana terjadwal (atau segera bila
 * jadwalnya kurang dari 14 hari lagi). Pengingat gugur otomatis bila rapat dibatalkan atau dijadwal ulang.
 */
export async function pengingatLaporanKeuangan(now: Date): Promise<HasilPengingatLaporan> {
  const daftar = (await rapatRepo().list({ dari: now, sampai: new Date(now.getTime() + JENDELA_HARI * HARI_MS), status: ["terjadwal"] })).filter((r) => r.jenisRapat === "Musyawarah_Racana");
  if (daftar.length === 0) return { musyawarah: 0, penerima: 0 };
  const tanggal = hariIni(now);
  const bendahara = [...new Set((await organisasiRepo().listPeran()).filter((p) => p.role === "Bendahara" && peranBerlaku(p, tanggal)).map((p) => p.userId))];
  let penerima = 0;
  for (const r of daftar) {
    const kirimPada = new Date(Math.max(now.getTime(), r.mulai.getTime() - HARI_SEBELUM * HARI_MS));
    penerima += await jadwalkanPengingat({
      userIds: bendahara,
      kategori: "keuangan",
      judul: "Siapkan laporan keuangan untuk Musyawarah Racana",
      isi: `${r.judul} berlangsung ${hariIni(r.mulai)}. Susun dan ekspor laporan keuangan Periode paling lambat sebelum hari itu.`,
      tautan: "/pengurus/keuangan/laporan",
      kirimPada,
      dedupeKey: `laporan-keuangan:${r.id}:${r.mulai.toISOString()}`,
      syarat: { jenis: "rapat", rapatId: r.id, mulai: r.mulai.toISOString() },
    });
  }
  return { musyawarah: daftar.length, penerima };
}
