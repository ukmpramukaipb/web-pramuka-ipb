/**
 * Pembacaan aktivitas satu Anggota (riwayat presensi, Skor_Keaktifan, Iuran) untuk unduh data
 * pribadi (Req 30.6). Modul Rapat/Keaktifan/Keuangan kelak menyediakan repositori lengkapnya.
 */
import { desc, eq } from "drizzle-orm";
import { iuran, presensi, rapat, skorKeaktifan } from "@/lib/db/schema";
import { demoAktivitas } from "../demo/seed/aktivitas";
import { usesDatabase } from "../mode";
import { readExecutor } from "../tx";

export interface RiwayatPresensiItem {
  rapat: string;
  jenisRapat: string;
  tanggal: string;
  status: string;
  waktuPresensi: string | null;
}

export interface SkorItem {
  periodeHitung: string;
  skor: number;
  komponen: Record<string, number>;
}

export interface IuranItem {
  bulan: string;
  nominal: number;
  status: string;
}

export async function aktivitasAnggota(anggotaId: string): Promise<{ presensi: RiwayatPresensiItem[]; skor: SkorItem[]; iuran: IuranItem[] }> {
  if (!usesDatabase()) {
    const d = demoAktivitas();
    const rapatById = new Map(d.rapat.map((r) => [r.id, r]));
    return {
      presensi: d.presensi
        .filter((p) => p.anggotaId === anggotaId)
        .map((p) => {
          const r = rapatById.get(p.rapatId)!;
          return { rapat: r.judul, jenisRapat: r.jenisRapat, tanggal: r.mulai.toISOString(), status: p.status, waktuPresensi: p.waktu?.toISOString() ?? null };
        })
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
      skor: d.skor
        .filter((s) => s.anggotaId === anggotaId)
        .map(({ periodeHitung, skor, komponen }) => ({ periodeHitung, skor, komponen }))
        .sort((a, b) => b.periodeHitung.localeCompare(a.periodeHitung)),
      iuran: d.iuran
        .filter((i) => i.anggotaId === anggotaId)
        .map(({ bulan, nominal, status }) => ({ bulan, nominal, status }))
        .sort((a, b) => b.bulan.localeCompare(a.bulan)),
    };
  }
  const db = readExecutor()!;
  const [p, s, i] = await Promise.all([
    db
      .select({ rapat: rapat.judul, jenisRapat: rapat.jenisRapat, mulai: rapat.mulai, status: presensi.status, waktu: presensi.waktuPresensi })
      .from(presensi)
      .innerJoin(rapat, eq(rapat.id, presensi.rapatId))
      .where(eq(presensi.anggotaId, anggotaId))
      .orderBy(desc(rapat.mulai)),
    db.select().from(skorKeaktifan).where(eq(skorKeaktifan.anggotaId, anggotaId)).orderBy(desc(skorKeaktifan.periodeHitung)),
    db.select().from(iuran).where(eq(iuran.anggotaId, anggotaId)).orderBy(desc(iuran.bulan)),
  ]);
  return {
    presensi: p.map((r) => ({ rapat: r.rapat, jenisRapat: r.jenisRapat, tanggal: r.mulai.toISOString(), status: r.status, waktuPresensi: r.waktu?.toISOString() ?? null })),
    skor: s.map((r) => ({ periodeHitung: r.periodeHitung, skor: r.skor, komponen: r.komponen as Record<string, number> })),
    iuran: i.map((r) => ({ bulan: r.bulan, nominal: Number(r.nominal), status: r.status })),
  };
}
