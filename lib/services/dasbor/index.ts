/**
 * Service dasbor pemantauan (tugas 17.1, 17.2; Req 14, 15.1–15.4, 18.6): agregasi baca-saja dari modul rapat,
 * kegiatan, tugas, keaktifan, dan keuangan untuk Ketua_DR (Portal_Pengurus) dan Pembina (Portal_Pembina).
 * Seluruh angka dihitung dari repositori yang sama dengan halaman modulnya, tanpa data tiruan.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { cashflowBulanan } from "@/lib/domain/keuangan";
import { tanggalWIB } from "@/lib/domain/kegiatan";
import { HARI_MS, kunciBulanWIB, awalBulanWIB, bulanWIB, tahunWIB } from "@/lib/domain/waktu";
import { anggotaRepo } from "../anggota/repo";
import type { AnggotaRecord } from "../anggota/types";
import { peringkatKeaktifan } from "../keaktifan";
import { type KegiatanItem, linimasaKegiatan } from "../kegiatan";
import { kegiatanRepo } from "../kegiatan/repo";
import type { KegiatanRecord, ProgramKerjaRecord } from "../kegiatan/types";
import { daftarPengajuan, muatKonteks, rekapAnggaranKegiatan, ringkasanBukuKas } from "../keuangan";
import { organisasiRepo } from "../organisasi/repo";
import { rapatRepo } from "../rapat/repo";
import { adalahPertemuanPembinaan } from "../rapat/types";
import { tugasRepo } from "../tugas/repo";
import { daftarTidakAktif, jumlahPersetujuanMenunggu } from "../pembinaan";

type Actor = SessionUser;

const BULAN_TREN = 6;

/* ---------------- Bantuan bersama ---------------- */

async function bidangPeriodeAktif() {
  const org = organisasiRepo();
  const aktif = await org.periodeAktif();
  return { periode: aktif, bidang: aktif ? await org.listBidang(aktif.id) : [] };
}

interface SebaranKehadiran {
  hadir: number;
  wajib: number;
}

const persen = (s: SebaranKehadiran): number | null => (s.wajib > 0 ? Math.round((s.hadir / s.wajib) * 100) : null);

/**
 * Kehadiran Peserta_Wajib pada Rapat selesai: per Anggota (`perAnggota`) dan per bulan (`perBulan`, kunci `YYYY-MM`).
 * Pertemuan pembinaan dikecualikan karena bukan kewajiban kehadiran.
 */
async function kumpulkanKehadiran(dari: Date | null) {
  const repo = rapatRepo();
  const rapat = (await repo.list({ status: ["selesai"], dari: dari ?? undefined })).filter((r) => !adalahPertemuanPembinaan(r));
  const ids = rapat.map((r) => r.id);
  const [peserta, presensi] = await Promise.all([repo.pesertaPerRapat(ids), repo.presensiUntuk(ids)]);
  const status = new Map(presensi.map((p) => [`${p.rapatId}:${p.anggotaId}`, p.status]));
  const perAnggota = new Map<string, SebaranKehadiran>();
  const perBulan = new Map<string, SebaranKehadiran>();
  for (const r of rapat) {
    const bulan = kunciBulanWIB(r.mulai);
    for (const anggotaId of peserta.get(r.id) ?? []) {
      const s = status.get(`${r.id}:${anggotaId}`);
      const hadir = s === "Hadir" || s === "Terlambat" ? 1 : 0;
      const a = perAnggota.get(anggotaId) ?? { hadir: 0, wajib: 0 };
      a.hadir += hadir;
      a.wajib += 1;
      perAnggota.set(anggotaId, a);
      const b = perBulan.get(bulan) ?? { hadir: 0, wajib: 0 };
      b.hadir += hadir;
      b.wajib += 1;
      perBulan.set(bulan, b);
    }
  }
  return { perAnggota, perBulan, jumlahRapat: rapat.length };
}

export interface TitikKehadiran {
  /** `YYYY-MM` */
  bulan: string;
  /** null bila tidak ada Rapat pada bulan itu. */
  persen: number | null;
  hadir: number;
  wajib: number;
}

function trenKehadiran(perBulan: ReadonlyMap<string, SebaranKehadiran>, now: Date): TitikKehadiran[] {
  return Array.from({ length: BULAN_TREN }, (_, i) => {
    const bulan = kunciBulanWIB(awalBulanWIB(tahunWIB(now), bulanWIB(now) - (BULAN_TREN - 1 - i)));
    const s = perBulan.get(bulan) ?? { hadir: 0, wajib: 0 };
    return { bulan, persen: persen(s), ...s };
  });
}

function jumlahPerJenjang(anggota: readonly AnggotaRecord[]) {
  const per = { tamu: 0, calon_pandega: 0, pandega: 0 };
  for (const a of anggota) per[a.jenjang]++;
  return per;
}

/* ---------------- 17.1 Dasbor Ketua (Req 14, 18.6) ---------------- */

export interface KartuBidang {
  id: string;
  kode: string;
  nama: string;
  jumlahAnggota: number;
  kehadiranPersen: number | null;
  hadir: number;
  wajib: number;
  proker: { disahkan: number; belum: number; total: number };
  tugasTerlambat: number;
  rataSkor: number | null;
}

export interface LpjTerlambat {
  id: string;
  judul: string;
  penanggungJawab: string;
  tenggat: Date;
  hariTerlambat: number;
}

/** Tugas dianggap terlambat bila berstatus Terlambat, atau masih Baru padahal tenggatnya lewat. */
function tugasTerlambat(t: { status: string; tenggat: Date }, now: Date): boolean {
  return t.status === "Terlambat" || (t.status === "Baru" && t.tenggat.getTime() < now.getTime());
}

export async function dasborKetua(user: Actor, now = new Date()) {
  await authorize(user, "dasbor.ketua");
  const [{ periode, bidang }, anggotaAktif, peringkat, pengaturan] = await Promise.all([bidangPeriodeAktif(), anggotaRepo().listAll({ status: ["aktif"] }), peringkatKeaktifan(user, now), organisasiRepo().pengaturan()]);
  const dari = new Date(now.getTime() - pengaturan.jendelaPenilaianHari * HARI_MS);
  const [kehadiran, program, kegiatan, tugas, tidakAktif, buku, pengajuan, rekap, anggotaSemua] = await Promise.all([
    kumpulkanKehadiran(dari),
    kegiatanRepo().listProgram(),
    kegiatanRepo().listKegiatan(),
    tugasRepo().list(),
    daftarTidakAktif(user, now),
    ringkasanBukuKas(user, now),
    daftarPengajuan(user),
    rekapAnggaranKegiatan(user),
    anggotaRepo().listAll({}),
  ]);
  const petaAnggota = new Map(anggotaSemua.map((a) => [a.id, a]));
  const petaKegiatan = new Map(kegiatan.map((k) => [k.id, k]));

  const bidangDari = (t: { bidangId: string | null; kegiatanId: string | null; penerimaId: string }) => t.bidangId ?? (t.kegiatanId ? (petaKegiatan.get(t.kegiatanId)?.bidangId ?? null) : null) ?? petaAnggota.get(t.penerimaId)?.bidangId ?? null;

  const kartu: KartuBidang[] = bidang.map((b) => {
    const anggotaBidang = anggotaAktif.filter((a) => a.bidangId === b.id);
    const sebaran = anggotaBidang.reduce<SebaranKehadiran>(
      (s, a) => {
        const k = kehadiran.perAnggota.get(a.id);
        return k ? { hadir: s.hadir + k.hadir, wajib: s.wajib + k.wajib } : s;
      },
      { hadir: 0, wajib: 0 },
    );
    const skor = peringkat.baris.filter((x) => x.bidangId === b.id);
    const prokerBidang = program.filter((p) => p.bidangId === b.id);
    return {
      id: b.id,
      kode: b.kode,
      nama: b.nama,
      jumlahAnggota: anggotaBidang.length,
      kehadiranPersen: persen(sebaran),
      ...sebaran,
      proker: { disahkan: prokerBidang.filter((p) => p.disahkan).length, belum: prokerBidang.filter((p) => !p.disahkan).length, total: prokerBidang.length },
      tugasTerlambat: tugas.filter((t) => tugasTerlambat(t, now) && bidangDari(t) === b.id).length,
      rataSkor: skor.length ? Math.round(skor.reduce((s, x) => s + x.skor, 0) / skor.length) : null,
    };
  });

  const lpj: LpjTerlambat[] = tugas
    .filter((t) => /^Unggah LPJ/i.test(t.judul) && t.status !== "Selesai_menunggu_verifikasi" && t.status !== "Diverifikasi" && t.tenggat.getTime() < now.getTime())
    .map((t) => ({ id: t.id, judul: t.judul, penanggungJawab: petaAnggota.get(t.penerimaId)?.nama ?? "Anggota", tenggat: t.tenggat, hariTerlambat: Math.max(1, Math.floor((now.getTime() - t.tenggat.getTime()) / HARI_MS)) }))
    .sort((a, b) => b.hariTerlambat - a.hariTerlambat);

  const hari = tanggalWIB(now);
  const batas = tanggalWIB(new Date(now.getTime() + 14 * HARI_MS));
  const berlangsung = kegiatan.filter((k) => k.status === "Berlangsung");
  const akanDatang = kegiatan.filter((k) => (k.status === "Direncanakan" || k.status === "Persiapan") && k.mulai >= hari && k.mulai <= batas).sort((a, b) => a.mulai.localeCompare(b.mulai));
  const lini = await linimasaKegiatan(user);
  const dekorasi = (k: KegiatanRecord) => lini.kegiatan.find((x) => x.id === k.id) ?? null;

  const menungguDana = pengajuan.items.filter((p) => p.status === "Diajukan");
  const melebihi = rekap.rekap.filter((r) => r.melebihiAnggaran);
  const melebihiPerKegiatan = new Set(melebihi.map((r) => r.kegiatanId));

  const totalHadir = [...kehadiran.perAnggota.values()].reduce((s, x) => ({ hadir: s.hadir + x.hadir, wajib: s.wajib + x.wajib }), { hadir: 0, wajib: 0 });
  return {
    periode: periode?.nama ?? null,
    diperbarui: now,
    ringkas: {
      anggotaAktif: anggotaAktif.length,
      tidakAktif: tidakAktif.baris.length,
      kehadiranPersen: persen(totalHadir),
      jendelaHari: pengaturan.jendelaPenilaianHari,
      rataSkor: peringkat.ringkas.rata,
      tugasTerlambat: kartu.reduce((s, b) => s + b.tugasTerlambat, 0),
      saldoTotal: buku.bukuKas.reduce((s, b) => s + b.saldo, 0),
    },
    kartu,
    tidakAktif: tidakAktif.baris,
    ambang: tidakAktif.ambang,
    kegiatan: {
      berlangsung: berlangsung.map((k) => ({ ...k, ketuaNama: dekorasi(k)?.ketuaNama ?? null, jumlahLaporan: dekorasi(k)?.jumlahLaporan ?? 0, melebihiAnggaran: melebihiPerKegiatan.has(k.id) })),
      akanDatang: akanDatang.map((k) => ({ ...k, melebihiAnggaran: melebihiPerKegiatan.has(k.id) })),
    },
    keuangan: {
      bukuKas: buku.bukuKas.map((b) => ({ id: b.id, nama: b.nama, saldo: b.saldo })),
      pengajuanMenunggu: menungguDana.map((p) => ({ id: p.id, kegiatanNama: p.kegiatanNama, pengaju: p.pengaju, total: p.total, tanggalDibutuhkan: p.tanggalDibutuhkan, disetujuiBendahara: p.disetujuiBendahara, melebihiAnggaran: p.melebihiAnggaran })),
      totalPengajuanMenunggu: menungguDana.reduce((s, p) => s + p.total, 0),
      melebihiAnggaran: melebihi,
    },
    lpjTerlambat: lpj,
  };
}

/* ---------------- 17.2 Dasbor Pembina (Req 15.1–15.4) ---------------- */

export interface ProgresBidang {
  id: string;
  kode: string;
  nama: string;
  proker: { disahkan: number; total: number };
  kegiatan: { selesai: number; berjalan: number; direncanakan: number; total: number };
  /** Persentase Kegiatan (tanpa yang dibatalkan) berstatus Selesai; null bila belum ada Kegiatan. */
  progresPersen: number | null;
}

function susunProgres(
  bidang: readonly { id: string; kode: string; nama: string }[],
  program: readonly ProgramKerjaRecord[],
  kegiatan: readonly KegiatanRecord[],
): ProgresBidang[] {
  return bidang.map((b) => {
    const proker = program.filter((p) => p.bidangId === b.id);
    const kg = kegiatan.filter((k) => k.bidangId === b.id && k.status !== "Dibatalkan");
    const selesai = kg.filter((k) => k.status === "Selesai").length;
    return {
      id: b.id,
      kode: b.kode,
      nama: b.nama,
      proker: { disahkan: proker.filter((p) => p.disahkan).length, total: proker.length },
      kegiatan: { selesai, berjalan: kg.filter((k) => k.status === "Berlangsung").length, direncanakan: kg.filter((k) => k.status === "Direncanakan" || k.status === "Persiapan").length, total: kg.length },
      progresPersen: kg.length ? Math.round((selesai / kg.length) * 100) : null,
    };
  });
}

export interface KegiatanBerlangsungPembina {
  id: string;
  nama: string;
  mulai: string;
  selesai: string;
  lokasi: string | null;
  ketuaNama: string | null;
  /** Kehadiran pada Rapat terakhir yang tertaut ke Kegiatan; null bila belum ada. */
  hadir: { hadir: number; wajib: number } | null;
  jumlahReka: number;
  laporanTerbaru: { teks: string; waktu: string; oleh: string | null } | null;
}

async function kegiatanBerlangsung(k: KegiatanItem[], lini: Awaited<ReturnType<typeof linimasaKegiatan>>["items"]): Promise<KegiatanBerlangsungPembina[]> {
  const repo = rapatRepo();
  const rapat = (await repo.list({ status: ["selesai"] })).filter((r) => r.kegiatanId && k.some((x) => x.id === r.kegiatanId));
  const ids = rapat.map((r) => r.id);
  const [peserta, presensi] = await Promise.all([repo.pesertaPerRapat(ids), repo.presensiUntuk(ids)]);
  return k.map((g) => {
    const terakhir = rapat.filter((r) => r.kegiatanId === g.id).sort((a, b) => b.mulai.getTime() - a.mulai.getTime())[0];
    const hadir = terakhir
      ? { hadir: presensi.filter((p) => p.rapatId === terakhir.id && (p.status === "Hadir" || p.status === "Terlambat")).length, wajib: (peserta.get(terakhir.id) ?? []).length }
      : null;
    const laporan = lini.filter((l) => l.kegiatanId === g.id)[0];
    return { id: g.id, nama: g.nama, mulai: g.mulai, selesai: g.selesai, lokasi: g.lokasi, ketuaNama: g.ketuaNama, hadir, jumlahReka: g.jumlahReka, laporanTerbaru: laporan ? { teks: laporan.teks, waktu: laporan.waktu, oleh: laporan.oleh } : null };
  });
}

export async function dasborPembina(user: Actor, now = new Date()) {
  await authorize(user, "pembina.pantau");
  const [{ periode, bidang }, anggota, peringkat, kehadiran, program, kegiatan, lini, buku, konteks, menunggu] = await Promise.all([
    bidangPeriodeAktif(),
    anggotaRepo().listAll({ status: ["aktif", "nonaktif"] }),
    peringkatKeaktifan(user, now),
    kumpulkanKehadiran(awalBulanWIB(tahunWIB(now), bulanWIB(now) - (BULAN_TREN - 1))),
    kegiatanRepo().listProgram(),
    kegiatanRepo().listKegiatan(),
    linimasaKegiatan(user),
    ringkasanBukuKas(user, now),
    muatKonteks(),
    jumlahPersetujuanMenunggu(),
  ]);
  const aktifIds = new Set(bidang.map((b) => b.id));
  return {
    periode: periode?.nama ?? null,
    diperbarui: now,
    jenjang: jumlahPerJenjang(anggota),
    totalAnggota: anggota.length,
    tidakAktif: peringkat.ringkas.tidakAktif,
    mendekatiSetahun: peringkat.ringkas.mendekatiBatas,
    rataSkor: peringkat.ringkas.rata,
    ambang: peringkat.ambang,
    tren: trenKehadiran(kehadiran.perBulan, now),
    kegiatan: await kegiatanBerlangsung(lini.kegiatan, lini.items),
    progres: susunProgres(bidang, program.filter((p) => aktifIds.has(p.bidangId)), kegiatan),
    keuangan: {
      bukuKas: buku.bukuKas.map((b) => ({ id: b.id, nama: b.nama, saldo: b.saldo, pemasukanBulanIni: b.bulanIni.pemasukan, pengeluaranBulanIni: b.bulanIni.pengeluaran })),
      labelBulan: buku.labelBulan,
      cashflow: cashflowBulanan(konteks.domain, now, 6),
    },
    persetujuanMenunggu: menunggu,
  };
}

/** Halaman Program Kerja Pembina (baca saja): progres per Bidang disertai daftar Program_Kerja dan Kegiatannya. */
export async function programPembina(user: Actor) {
  await authorize(user, "pembina.pantau");
  const [{ periode, bidang }, program, kegiatan, anggota] = await Promise.all([bidangPeriodeAktif(), kegiatanRepo().listProgram(), kegiatanRepo().listKegiatan(), anggotaRepo().listAll({})]);
  const nama = new Map(anggota.map((a) => [a.id, a.nama]));
  const progres = susunProgres(bidang, program, kegiatan);
  return {
    periode: periode?.nama ?? null,
    bidang: progres.map((p) => ({
      ...p,
      program: program
        .filter((x) => x.bidangId === p.id)
        .map((x) => ({
          ...x,
          kegiatan: kegiatan.filter((k) => k.programKerjaId === x.id).map((k) => ({ id: k.id, nama: k.nama, status: k.status, mulai: k.mulai, selesai: k.selesai, ketuaNama: k.ketuaRekaId ? (nama.get(k.ketuaRekaId) ?? null) : null })),
        })),
      tanpaProgram: kegiatan.filter((k) => k.bidangId === p.id && !k.programKerjaId).map((k) => ({ id: k.id, nama: k.nama, status: k.status, mulai: k.mulai, selesai: k.selesai, ketuaNama: k.ketuaRekaId ? (nama.get(k.ketuaRekaId) ?? null) : null })),
    })),
  };
}

/** Ringkasan keuangan baca-saja untuk Pembina: saldo tiap Buku_Kas dan cashflow bulanan (Req 15.4). */
export async function keuanganPembina(user: Actor, now = new Date()) {
  await authorize(user, "pembina.pantau");
  await authorize(user, "keuangan.baca");
  const [buku, konteks, rekap] = await Promise.all([ringkasanBukuKas(user, now), muatKonteks(), rekapAnggaranKegiatan(user)]);
  return {
    labelBulan: buku.labelBulan,
    bukuKas: buku.bukuKas,
    totalSaldo: buku.bukuKas.reduce((s, b) => s + b.saldo, 0),
    cashflow: cashflowBulanan(konteks.domain, now, 12),
    melebihiAnggaran: rekap.rekap.filter((r) => r.melebihiAnggaran),
  };
}
