/** Rekap kehadiran per Anggota/Bidang/Periode beserta ekspor CSV dan PDF (tugas 11.5, Req 8.4). */
import "server-only";
import { writeAudit } from "@/lib/audit";
import { authorize } from "@/lib/authz/guard";
import { grantFor } from "@/lib/authz/permissions";
import type { SessionUser } from "@/lib/authz/types";
import { type BarisRekap, type BarisRekapCsv, barisRekapKeSel, eksporRekapCSV, HEADER_REKAP, rekapPerAnggota, rentangBulan } from "@/lib/domain/rapat";
import { buatPdf } from "@/lib/pdf/simple-pdf";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni } from "../organisasi/types";
import { petaAnggota } from "./konteks";
import { pilihBulan } from "./index";
import { rapatRepo } from "./repo";

type Actor = SessionUser;

export interface ParamRekap {
  /** `YYYY-MM`; kosong + tanpa periode = seluruh Periode aktif. */
  bulan?: string;
  periodeId?: string;
  bidangId?: string;
  grup?: string;
}

export interface BarisRekapTampil {
  kunci: string;
  nama: string;
  nim: string;
  bidang: string;
  baris: BarisRekap;
}

/** Bidang yang boleh dilihat: null = semua; selain itu hanya Bidang yang dipimpin (Req 2.6). */
function cakupanBidang(user: Actor): readonly string[] | null {
  const ids: string[] = [];
  for (const a of user.assignments) {
    const g = grantFor("rapat.kelola", a.role);
    if (g === "all") return null;
    if (g === "bidang" && a.bidangId) ids.push(a.bidangId);
  }
  return ids;
}

export async function rekapPresensi(user: Actor, p: ParamRekap) {
  await authorize(user, "rapat.kelola");
  const org = organisasiRepo();
  const [periode, aktif] = await Promise.all([org.listPeriode(), org.periodeAktif()]);
  const terpilih = periode.find((x) => x.id === p.periodeId) ?? (p.bulan ? null : aktif);
  const bulan = p.bulan && rentangBulan(p.bulan) ? pilihBulan(p.bulan) : null;
  let dari: Date | undefined;
  let sampai: Date | undefined;
  let label: string;
  if (bulan) {
    const r = rentangBulan(bulan)!;
    dari = r.awal;
    sampai = r.akhir;
    label = `Bulan ${bulan}`;
  } else if (terpilih) {
    dari = new Date(`${terpilih.mulai}T00:00:00+07:00`);
    sampai = new Date(new Date(`${terpilih.selesai}T00:00:00+07:00`).getTime() + 24 * 3_600_000);
    label = `Periode ${terpilih.nama}`;
  } else {
    label = "Semua periode";
  }

  const repo = rapatRepo();
  const rapat = (await repo.list({ dari, sampai, status: ["selesai"] })).filter((r) => r.status === "selesai");
  const ids = rapat.map((r) => r.id);
  const [peserta, presensi, anggota, bidang] = await Promise.all([repo.pesertaPerRapat(ids), repo.presensiUntuk(ids), petaAnggota(), aktif ? org.listBidang(aktif.id) : Promise.resolve([])]);
  const namaBidang = new Map(bidang.map((b) => [b.id, b.nama]));

  const cakupan = cakupanBidang(user);
  const boleh = (anggotaId: string) => {
    const a = anggota.get(anggotaId);
    if (!a) return false;
    if (p.bidangId && a.bidangId !== p.bidangId) return false;
    if (cakupan && !(a.bidangId && cakupan.includes(a.bidangId))) return false;
    return true;
  };
  const saring = new Map([...peserta].map(([id, daftar]) => [id, daftar.filter(boleh)] as const));
  const per = rekapPerAnggota(saring, presensi);

  const perAnggota: BarisRekapTampil[] = per
    .map((b) => {
      const a = anggota.get(b.anggotaId)!;
      return { kunci: b.anggotaId, nama: a.nama, nim: a.nim ?? "—", bidang: a.bidangId ? (namaBidang.get(a.bidangId) ?? "—") : "Belum berbidang", baris: b };
    })
    .sort((x, y) => y.baris.persen - x.baris.persen || x.nama.localeCompare(y.nama, "id"));

  const grup = p.grup === "bidang" ? "bidang" : "anggota";
  let rows = perAnggota;
  if (grup === "bidang") {
    const agregat = new Map<string, BarisRekap & { anggotaSet: Set<string> }>();
    for (const r of perAnggota) {
      const k = r.bidang;
      const a = agregat.get(k) ?? { anggotaId: k, hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, total: 0, persen: 0, anggotaSet: new Set<string>() };
      a.hadir += r.baris.hadir;
      a.terlambat += r.baris.terlambat;
      a.izin += r.baris.izin;
      a.sakit += r.baris.sakit;
      a.alpa += r.baris.alpa;
      a.total += r.baris.total;
      a.anggotaSet.add(r.kunci);
      agregat.set(k, a);
    }
    rows = [...agregat.entries()]
      .map(([nama, a]) => ({ kunci: nama, nama, nim: `${a.anggotaSet.size} anggota`, bidang: nama, baris: { ...a, persen: a.total === 0 ? 0 : Math.round(((a.hadir + a.terlambat) / a.total) * 100) } }))
      .sort((x, y) => y.baris.persen - x.baris.persen);
  }
  const totalHadir = rows.reduce((n, r) => n + r.baris.hadir + r.baris.terlambat, 0);
  const totalWajib = rows.reduce((n, r) => n + r.baris.total, 0);
  return {
    label,
    grup,
    bulan,
    periodeId: terpilih?.id ?? null,
    jumlahRapat: rapat.length,
    rataPersen: totalWajib === 0 ? 0 : Math.round((totalHadir / totalWajib) * 100),
    rows,
    opsiPeriode: periode,
    opsiBidang: bidang.filter((b) => !cakupan || cakupan.includes(b.id)),
  };
}

export type FormatRekap = "csv" | "pdf";

/** Ekspor rekap: angka identik dengan tampilan layar karena memakai `rekapPresensi` yang sama. */
export async function eksporRekap(user: Actor, p: ParamRekap, format: FormatRekap) {
  const r = await rekapPresensi(user, p);
  const baris: BarisRekapCsv[] = r.rows.map((x) => ({ nama: x.nama, nim: x.nim, bidang: x.bidang, baris: x.baris }));
  const nama = `rekap-presensi-${r.grup}-${hariIni()}`;
  await writeAudit({ pelakuId: user.id, aksi: "rekap_presensi_diekspor", entitas: "presensi", entitasId: null, sesudah: { format, grup: r.grup, label: r.label, baris: baris.length } });
  if (format === "csv") return { nama: `${nama}.csv`, tipe: "text/csv; charset=utf-8", isi: eksporRekapCSV(baris) as string | Uint8Array, jumlah: baris.length };
  const pdf = buatPdf({
    judul: "Rekap Presensi Rapat — Pramuka IPB",
    subjudul: `${r.label} · ${r.jumlahRapat} rapat selesai · rata-rata kehadiran ${r.rataPersen}% · dicetak ${hariIni()}`,
    kolom: [
      { judul: HEADER_REKAP[0], lebar: 30 },
      { judul: HEADER_REKAP[1], lebar: 16 },
      { judul: HEADER_REKAP[2], lebar: 30 },
      { judul: "Wajib", lebar: 5, rata: "kanan" },
      { judul: "Hadir", lebar: 5, rata: "kanan" },
      { judul: "Telat", lebar: 5, rata: "kanan" },
      { judul: "Izin", lebar: 4, rata: "kanan" },
      { judul: "Sakit", lebar: 5, rata: "kanan" },
      { judul: "Alpa", lebar: 4, rata: "kanan" },
      { judul: "Hadir %", lebar: 7, rata: "kanan" },
    ],
    baris: baris.map((b) => barisRekapKeSel(b)),
  });
  return { nama: `${nama}.pdf`, tipe: "application/pdf", isi: pdf as string | Uint8Array, jumlah: baris.length };
}
