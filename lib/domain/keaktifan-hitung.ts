/**
 * Perhitungan Skor_Keaktifan seluruh Anggota dari data mentah (PURE, tanpa I/O). Req 12.1, 12.7, 13.1–13.5.
 *
 * Service `lib/services/keaktifan` mengumpulkan data dari repositori lalu memanggil `hitungKeaktifanSemua`;
 * hasilnya deterministik untuk masukan yang sama.
 */
import {
  type Bobot,
  cekMendekatiSetahun,
  deteksiTidakAktif,
  type HasilDeteksi,
  type Komponen,
  type KomponenKeaktifan,
  komponenTidakBerlaku,
  hitungSkor,
  normalisasiBobot,
  nilaiKomponen,
} from "./keaktifan";
import { aktivitasTerakhir } from "./keaktifan-tren";
import { awalJendela, dalamJendela, kegiatanDalamJendela, selesaiTepatWaktu, tanggalWIB, type TugasMinimal } from "./kegiatan";
import type { StatusPresensi } from "./presensi";

export interface AnggotaKeaktifan {
  id: string;
  /** Tanggal bergabung; dipakai bila belum ada aktivitas sama sekali. */
  bergabung: Date;
}

export interface RapatKeaktifan {
  id: string;
  mulai: Date;
  status: "terjadwal" | "dibatalkan" | "selesai";
}

export interface KeterlibatanReka {
  anggotaId: string;
  /** `YYYY-MM-DD` */
  mulai: string;
  selesai: string;
  status: string;
}

export interface DataKeaktifan {
  anggota: readonly AnggotaKeaktifan[];
  rapat: readonly RapatKeaktifan[];
  pesertaWajib: readonly { rapatId: string; anggotaId: string }[];
  presensi: readonly { rapatId: string; anggotaId: string; status: StatusPresensi }[];
  tugas: readonly (TugasMinimal & { penerimaId: string })[];
  reka: readonly KeterlibatanReka[];
  /** `bulan` = `YYYY-MM-01` */
  iuran: readonly { anggotaId: string; bulan: string; status: string }[];
}

export interface OpsiHitung {
  now: Date;
  jendelaHari: number;
  bobot: Bobot;
  ambangTidakAktif: number;
  targetRekaKerja?: number;
}

export interface HasilKeaktifan {
  anggotaId: string;
  skor: number;
  /** Nilai 0–100 tiap komponen (belum dibobot). */
  nilai: Record<Komponen, number>;
  mentah: KomponenKeaktifan;
  tidakBerlaku: Komponen[];
  /** Bobot setelah komponen tidak berlaku dibagi ulang (Req 12.7); total 100. */
  bobotEfektif: Bobot;
  deteksi: HasilDeteksi;
  aktivitasTerakhir: Date;
  mendekatiSetahun: boolean;
}

export function hitungKeaktifanSemua(data: DataKeaktifan, opsi: OpsiHitung): HasilKeaktifan[] {
  const { now } = opsi;
  const awal = awalJendela(now, opsi.jendelaHari);
  const awalTanggal = tanggalWIB(awal);
  const akhirTanggal = tanggalWIB(now);
  const awalBulan = `${awalTanggal.slice(0, 7)}-01`;

  const rapatSelesai = data.rapat.filter((r) => r.status === "selesai" && r.mulai.getTime() <= now.getTime()).sort((a, b) => a.mulai.getTime() - b.mulai.getTime());
  const wajibPerAnggota = new Map<string, Set<string>>();
  for (const p of data.pesertaWajib) {
    const s = wajibPerAnggota.get(p.anggotaId) ?? new Set<string>();
    s.add(p.rapatId);
    wajibPerAnggota.set(p.anggotaId, s);
  }
  const statusPresensi = new Map<string, StatusPresensi>();
  for (const p of data.presensi) statusPresensi.set(`${p.rapatId}|${p.anggotaId}`, p.status);

  return data.anggota.map((a): HasilKeaktifan => {
    const wajib = wajibPerAnggota.get(a.id) ?? new Set<string>();
    // Status kronologis seluruh Rapat wajib yang sudah ditutup; tanpa catatan dianggap Alpa (penutupan sesi).
    const kronologis = rapatSelesai.filter((r) => wajib.has(r.id)).map((r) => ({ r, status: statusPresensi.get(`${r.id}|${a.id}`) ?? ("Alpa" as StatusPresensi) }));
    const dalam = kronologis.filter((x) => x.r.mulai.getTime() >= awal.getTime());

    const milik = data.tugas.filter((t) => t.penerimaId === a.id);
    const tugasJendela = milik.filter((t) => dalamJendela(t, awal, now));
    const iuranJendela = data.iuran.filter((i) => i.anggotaId === a.id && i.bulan >= awalBulan && i.bulan.slice(0, 7) <= akhirTanggal.slice(0, 7));

    const mentah: KomponenKeaktifan = {
      rapatWajib: dalam.length,
      hadir: dalam.filter((x) => x.status === "Hadir").length,
      terlambat: dalam.filter((x) => x.status === "Terlambat").length,
      tugasTotal: tugasJendela.length,
      tugasTepatWaktu: tugasJendela.filter(selesaiTepatWaktu).length,
      rekaKerja: data.reka.filter((k) => k.anggotaId === a.id && k.status !== "Dibatalkan" && kegiatanDalamJendela(k, awalTanggal, akhirTanggal)).length,
      iuranTotal: iuranJendela.length,
      iuranLunas: iuranJendela.filter((i) => i.status === "Lunas").length,
    };
    const opsiSkor = { targetRekaKerja: opsi.targetRekaKerja };
    const skor = hitungSkor(mentah, opsi.bobot, opsiSkor);
    const tidakBerlaku = komponenTidakBerlaku(mentah);

    const terakhir = aktivitasTerakhir(
      [...kronologis.filter((x) => x.status === "Hadir" || x.status === "Terlambat").map((x) => x.r.mulai), ...milik.map((t) => t.waktuSelesai)],
      a.bergabung,
    );
    return {
      anggotaId: a.id,
      skor,
      nilai: nilaiKomponen(mentah, opsiSkor),
      mentah,
      tidakBerlaku,
      bobotEfektif: normalisasiBobot(opsi.bobot, tidakBerlaku),
      deteksi: deteksiTidakAktif(skor, opsi.ambangTidakAktif, kronologis.map((x) => x.status)),
      aktivitasTerakhir: terakhir,
      mendekatiSetahun: cekMendekatiSetahun(terakhir, now),
    };
  });
}
