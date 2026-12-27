/**
 * Service Modul Keaktifan (tugas 14.1–14.3, Req 12, 13): rekalkulasi Skor_Keaktifan dari data rapat, tugas,
 * Reka_Kerja, dan iuran dalam Jendela_Penilaian; deteksi Anggota_Tidak_Aktif; dan pembacaan untuk halaman.
 *
 * Perhitungan murni ada di `lib/domain/keaktifan*.ts`; berkas ini hanya mengumpulkan data, menyimpan hasil,
 * dan mengirim notifikasi. Data selalu dihitung dengan bobot, ambang, dan jendela terbaru.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { Role } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import type { Bobot, Komponen } from "@/lib/domain/keaktifan";
import { type DataKeaktifan, type HasilKeaktifan, hitungKeaktifanSemua } from "@/lib/domain/keaktifan-hitung";
import { trenBulanan, type TitikTren } from "@/lib/domain/keaktifan-tren";
import { tanggalWIB } from "@/lib/domain/kegiatan";
import { kunciBulanWIB } from "@/lib/domain/waktu";
import { jadwalkanPengingat, kirimNotifikasi } from "@/lib/notif";
import { anggotaRepo } from "../anggota/repo";
import type { AnggotaRecord } from "../anggota/types";
import { kegiatanRepo } from "../kegiatan/repo";
import { usesDatabase } from "../mode";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { petaAnggota } from "../rapat/konteks";
import { rapatRepo } from "../rapat/repo";
import { adalahPertemuanPembinaan } from "../rapat/types";
import { tugasRepo } from "../tugas/repo";
import { type UnitOfWork, withTransaction } from "../tx";
import { keaktifanRepo } from "./repo";
import type { AlasanTidakAktif, PenandaRecord } from "./types";

export * from "./types";

type Actor = SessionUser;

export const LABEL_ALASAN: Record<AlasanTidakAktif, string> = {
  skor: "Skor di bawah ambang",
  alpa3: "Alpa 3 rapat berturut-turut",
};

/* ---------------- Pengumpulan data ---------------- */

function tanggalBergabung(a: AnggotaRecord): Date {
  return a.tglPelantikanTamu ? new Date(`${a.tglPelantikanTamu}T00:00:00+07:00`) : a.createdAt;
}

async function kumpulkanData(anggota: readonly AnggotaRecord[]): Promise<DataKeaktifan> {
  const repo = rapatRepo();
  // Pertemuan pembinaan satu-lawan-satu bukan kewajiban kehadiran Anggota, jadi tidak dihitung sebagai Alpa.
  const rapat = (await repo.list({ status: ["selesai"] })).filter((r) => !adalahPertemuanPembinaan(r));
  const ids = rapat.map((r) => r.id);
  const [peserta, presensi, tugas, reka, iuran] = await Promise.all([repo.pesertaPerRapat(ids), repo.presensiUntuk(ids), tugasRepo().list(), kegiatanRepo().keterlibatanReka(), keaktifanRepo().iuran()]);
  return {
    anggota: anggota.map((a) => ({ id: a.id, bergabung: tanggalBergabung(a) })),
    rapat: rapat.map((r) => ({ id: r.id, mulai: r.mulai, status: r.status })),
    pesertaWajib: [...peserta.entries()].flatMap(([rapatId, daftar]) => daftar.map((anggotaId) => ({ rapatId, anggotaId }))),
    presensi: presensi.map((p) => ({ rapatId: p.rapatId, anggotaId: p.anggotaId, status: p.status })),
    tugas: tugas.map((t) => ({ penerimaId: t.penerimaId, status: t.status, tenggat: t.tenggat, waktuSelesai: t.waktuSelesai })),
    reka: reka.map((k) => ({ anggotaId: k.anggotaId, mulai: k.mulai, selesai: k.selesai, status: k.status })),
    iuran,
  };
}

/** Pengaturan yang dipakai perhitungan: bobot, ambang, dan Jendela_Penilaian. */
async function pengaturanHitung() {
  const p = await organisasiRepo().pengaturan();
  return { bobot: p.bobot, ambangTidakAktif: p.ambangTidakAktif, jendelaHari: p.jendelaPenilaianHari };
}

/** Hitung (tanpa menyimpan) Skor_Keaktifan untuk Anggota yang diberikan. */
export async function hitungUntuk(anggota: readonly AnggotaRecord[], now: Date): Promise<{ hasil: HasilKeaktifan[]; bobot: Bobot; ambang: number; jendelaHari: number }> {
  const [data, p] = await Promise.all([kumpulkanData(anggota), pengaturanHitung()]);
  const hasil = hitungKeaktifanSemua(data, { now, jendelaHari: p.jendelaHari, bobot: p.bobot, ambangTidakAktif: p.ambangTidakAktif });
  return { hasil, bobot: p.bobot, ambang: p.ambangTidakAktif, jendelaHari: p.jendelaHari };
}

/* ---------------- Penerima notifikasi ---------------- */

async function userIdsPeran(roles: readonly Role[], bidangId: string | null = null): Promise<string[]> {
  const tanggal = hariIni();
  const ids = (await organisasiRepo().listPeran())
    .filter((p) => peranBerlaku(p, tanggal) && roles.includes(p.role) && (p.role !== "Kepala_Bidang" || (bidangId !== null && p.bidangId === bidangId)))
    .map((p) => p.userId);
  return [...new Set(ids)];
}

/* ---------------- 14.2 Deteksi Anggota_Tidak_Aktif ---------------- */

export interface HasilDeteksiTidakAktif {
  ditandai: string[];
  dipulihkan: string[];
  mendekatiSetahun: string[];
}

/**
 * Tandai Anggota_Tidak_Aktif (skor < ambang atau 3 Alpa berturut-turut) dan notifikasi Ketua_DR, Kepala_Bidang
 * anggota tersebut, dan Pembina (Req 13.1–13.3). Cabut tanda beserta tanggal pemulihan bila syarat tidak lagi
 * terpenuhi (Req 13.4). Beri peringatan "Mendekati batas 1 tahun tidak aktif" setelah 300 hari (Req 13.5).
 * Dipanggil di dalam transaksi `recomputeKeaktifan`.
 */
export async function deteksiTidakAktif(u: UnitOfWork, pelakuId: string | null, hasil: readonly HasilKeaktifan[], anggota: ReadonlyMap<string, AnggotaRecord>, now: Date): Promise<HasilDeteksiTidakAktif> {
  const repo = keaktifanRepo(u.db);
  const aktif = new Map((await repo.listPenanda()).filter((p) => p.aktif).map((p) => [p.anggotaId, p]));
  const out: HasilDeteksiTidakAktif = { ditandai: [], dipulihkan: [], mendekatiSetahun: [] };
  const bulan = kunciBulanWIB(now);

  for (const h of hasil) {
    const a = anggota.get(h.anggotaId);
    if (!a) continue;
    const ada = aktif.get(h.anggotaId);
    if (h.deteksi.tidakAktif && !ada) {
      const alasan = h.deteksi.alasan[0]!;
      const rec = await repo.insertPenanda({ anggotaId: h.anggotaId, aktif: true, alasan, ditandaiPada: now, dipulihkanPada: null });
      await u.audit({ pelakuId, aksi: "anggota_ditandai_tidak_aktif", entitas: "penanda_tidak_aktif", entitasId: rec.id, sesudah: { anggotaId: h.anggotaId, alasan: h.deteksi.alasan, skor: h.skor } });
      const penerima = [...(await userIdsPeran(["Ketua_DR", "Pembina"])), ...(await userIdsPeran(["Kepala_Bidang"], a.bidangId))];
      await kirimNotifikasi(
        { userIds: penerima, kategori: "keaktifan", judul: `${a.nama} ditandai tidak aktif`, isi: `${h.deteksi.alasan.map((x) => LABEL_ALASAN[x]).join("; ")} (skor ${h.skor}).`, tautan: "/pengurus/kinerja/tidak-aktif" },
        { db: u.db, now },
      );
      out.ditandai.push(h.anggotaId);
    } else if (!h.deteksi.tidakAktif && ada) {
      await repo.pulihkanPenanda(ada.id, now);
      await u.audit({ pelakuId, aksi: "anggota_tidak_aktif_dipulihkan", entitas: "penanda_tidak_aktif", entitasId: ada.id, sebelum: { aktif: true }, sesudah: { aktif: false, dipulihkanPada: now, skor: h.skor } });
      out.dipulihkan.push(h.anggotaId);
    }

    if (h.mendekatiSetahun) {
      const penerima = await userIdsPeran(["Ketua_DR", "Pemangku_Adat", "Pembina"]);
      await jadwalkanPengingat(
        {
          userIds: penerima,
          kategori: "keaktifan",
          judul: `Mendekati batas 1 tahun tidak aktif: ${a.nama}`,
          isi: "Tidak ada kehadiran maupun tugas selesai selama 300 hari. Adat Racana menetapkan pemberhentian setelah satu tahun tidak aktif.",
          tautan: "/pengurus/kinerja/tidak-aktif",
          kirimPada: now,
          dedupeKey: `mendekati-setahun:${h.anggotaId}:${bulan}`,
        },
        { db: u.db },
      );
      out.mendekatiSetahun.push(h.anggotaId);
    }
  }
  return out;
}

/* ---------------- 14.1 Rekalkulasi ---------------- */

export interface HasilRekalkulasi {
  tanggal: string;
  jumlahAnggota: number;
  deteksi: HasilDeteksiTidakAktif;
}

/**
 * Hitung ulang Skor_Keaktifan seluruh Anggota aktif dengan bobot, ambang, dan jendela terbaru, simpan satu skor
 * per Anggota untuk hari ini (tren bulanan memakai skor terakhir tiap bulan), lalu jalankan deteksi
 * Anggota_Tidak_Aktif. Dipanggil cron harian dan saat bobot diubah (Req 12.2). `pelakuId` null = sistem.
 */
export async function recomputeKeaktifan(now: Date = new Date(), pelakuId: string | null = null): Promise<HasilRekalkulasi> {
  const aktif = await anggotaRepo().listAll({ status: ["aktif"] });
  const { hasil } = await hitungUntuk(aktif, now);
  const tanggal = tanggalWIB(now);
  const peta = new Map(aktif.map((a) => [a.id, a]));
  return withTransaction(async (u) => {
    const repo = keaktifanRepo(u.db);
    for (const h of hasil) await repo.upsertSkor({ anggotaId: h.anggotaId, periodeHitung: tanggal, skor: h.skor, komponen: { ...h.nilai } });
    const deteksi = await deteksiTidakAktif(u, pelakuId, hasil, peta, now);
    await u.audit({ pelakuId, aksi: "keaktifan_dihitung_ulang", entitas: "skor_keaktifan", entitasId: tanggal, sesudah: { jumlahAnggota: hasil.length, ditandai: deteksi.ditandai.length, dipulihkan: deteksi.dipulihkan.length } });
    return { tanggal, jumlahAnggota: hasil.length, deteksi };
  });
}

/** Langkah cron harian `rekalkulasi_keaktifan`. */
export async function rekalkulasiHarian(now: Date): Promise<HasilRekalkulasi> {
  return recomputeKeaktifan(now, null);
}

/**
 * Mode demo tidak menjalankan cron: bila belum ada skor hari ini, jalankan rekalkulasi saat halaman dibuka.
 * Mode db mengandalkan cron harian.
 */
async function pastikanTerkini(now: Date) {
  if (usesDatabase()) return;
  const hariIniStr = tanggalWIB(now);
  const skor = await keaktifanRepo().skorSemua();
  if (!skor.some((s) => s.periodeHitung === hariIniStr)) await recomputeKeaktifan(now, null);
}

/* ---------------- Pembacaan ---------------- */

export type StatusKeaktifan = "aktif" | "mendekati_batas" | "tidak_aktif";

export interface BarisKeaktifan {
  anggotaId: string;
  nama: string;
  bidangId: string | null;
  bidangNama: string | null;
  skor: number;
  nilai: Record<Komponen, number>;
  tidakBerlaku: Komponen[];
  status: StatusKeaktifan;
  alasan: AlasanTidakAktif[];
  aktivitasTerakhir: Date;
  /** Tanpa Hadir, Terlambat, atau Tugas selesai ≥300 hari (Req 13.5). */
  mendekatiSetahun: boolean;
  /** Selisih skor dengan bulan sebelumnya; null bila belum ada pembanding. */
  selisih: number | null;
  ditandaiPada: Date | null;
}

function statusDari(h: HasilKeaktifan, penanda: PenandaRecord | undefined): StatusKeaktifan {
  if (penanda?.aktif || h.deteksi.tidakAktif) return "tidak_aktif";
  return h.mendekatiSetahun ? "mendekati_batas" : "aktif";
}

async function petaBidang(): Promise<Map<string, string>> {
  const org = organisasiRepo();
  const out = new Map<string, string>();
  for (const p of await org.listPeriode()) for (const b of await org.listBidang(p.id)) out.set(b.id, b.nama);
  return out;
}

/** Skor bulan lalu per Anggota (skor terakhir pada bulan sebelum bulan `now`). */
function skorBulanLalu(skor: readonly { anggotaId: string; periodeHitung: string; skor: number }[], now: Date): Map<string, number> {
  const bulanIni = kunciBulanWIB(now);
  const out = new Map<string, { periodeHitung: string; skor: number }>();
  for (const s of skor) {
    if (s.periodeHitung.slice(0, 7) >= bulanIni) continue;
    const ada = out.get(s.anggotaId);
    if (!ada || ada.periodeHitung < s.periodeHitung) out.set(s.anggotaId, s);
  }
  return new Map([...out].map(([k, v]) => [k, v.skor]));
}

/** Peringkat keaktifan Anggota aktif dalam cakupan pengguna (Kepala_Bidang: bidangnya). Req 12, 13. */
export async function peringkatKeaktifan(user: Actor, now = new Date()) {
  await authorize(user, "keaktifan.baca");
  await pastikanTerkini(now);
  const aktif = (await anggotaRepo().listAll({ status: ["aktif"] })).filter((a) => can(user, "keaktifan.baca", { bidangId: a.bidangId }));
  const [{ hasil, bobot, ambang, jendelaHari }, penanda, skor, bidang] = await Promise.all([hitungUntuk(aktif, now), keaktifanRepo().listPenanda(), keaktifanRepo().skorSemua(), petaBidang()]);
  const peta = new Map(aktif.map((a) => [a.id, a]));
  const penandaAktif = new Map(penanda.filter((p) => p.aktif).map((p) => [p.anggotaId, p]));
  const lalu = skorBulanLalu(skor, now);

  const baris: BarisKeaktifan[] = hasil
    .map((h) => {
      const a = peta.get(h.anggotaId)!;
      const p = penandaAktif.get(h.anggotaId);
      return {
        anggotaId: h.anggotaId,
        nama: a.nama,
        bidangId: a.bidangId,
        bidangNama: a.bidangId ? (bidang.get(a.bidangId) ?? null) : null,
        skor: h.skor,
        nilai: h.nilai,
        tidakBerlaku: h.tidakBerlaku,
        status: statusDari(h, p),
        alasan: p?.alasan ? [p.alasan, ...h.deteksi.alasan.filter((x) => x !== p.alasan)] : h.deteksi.alasan,
        aktivitasTerakhir: h.aktivitasTerakhir,
        mendekatiSetahun: h.mendekatiSetahun,
        selisih: lalu.has(h.anggotaId) ? h.skor - lalu.get(h.anggotaId)! : null,
        ditandaiPada: p?.ditandaiPada ?? null,
      };
    })
    .sort((a, b) => b.skor - a.skor || a.nama.localeCompare(b.nama, "id"));

  const ids = new Set(aktif.map((a) => a.id));
  const pulih = penanda.filter((p) => !p.aktif && p.dipulihkanPada && ids.has(p.anggotaId)).map((p) => ({ anggotaId: p.anggotaId, nama: peta.get(p.anggotaId)?.nama ?? "Anggota", alasan: p.alasan, ditandaiPada: p.ditandaiPada, dipulihkanPada: p.dipulihkanPada! }));
  const rata = baris.length ? Math.round(baris.reduce((s, b) => s + b.skor, 0) / baris.length) : null;
  return {
    baris,
    pulih,
    bobot,
    ambang,
    jendelaHari,
    ringkas: {
      jumlah: baris.length,
      rata,
      tidakAktif: baris.filter((b) => b.status === "tidak_aktif").length,
      mendekatiBatas: baris.filter((b) => b.mendekatiSetahun).length,
    },
    bolehUbahBobot: can(user, "akun.kelola"),
  };
}

/** Pengaturan bobot (baca saja untuk non-Admin_Sistem). */
export async function pengaturanBobot(user: Actor) {
  await authorize(user, "keaktifan.baca");
  const p = await organisasiRepo().pengaturan();
  return { bobot: p.bobot, ambang: p.ambangTidakAktif, jendelaHari: p.jendelaPenilaianHari, bolehUbah: can(user, "akun.kelola") };
}

export interface KeaktifanSaya {
  punyaProfil: boolean;
  skor: number | null;
  nilai: Record<Komponen, number> | null;
  mentah: HasilKeaktifan["mentah"] | null;
  bobot: Bobot;
  bobotEfektif: Bobot | null;
  tidakBerlaku: Komponen[];
  ambang: number;
  jendelaHari: number;
  status: StatusKeaktifan | null;
  mendekatiSetahun: boolean;
  alasan: AlasanTidakAktif[];
  tren: TitikTren[];
  /** Skor bulan lalu bila ada. */
  selisih: number | null;
}

/** Halaman "Keaktifan Saya" (Req 12.6): skor, rincian tiap komponen, dan tren bulanan. */
export async function keaktifanSaya(user: Actor, now = new Date()): Promise<KeaktifanSaya> {
  await authorize(user, "keaktifan.diri", { anggotaId: user.anggotaId });
  const p = await pengaturanHitung();
  const kosong: KeaktifanSaya = { punyaProfil: false, skor: null, nilai: null, mentah: null, bobot: p.bobot, bobotEfektif: null, tidakBerlaku: [], ambang: p.ambangTidakAktif, jendelaHari: p.jendelaHari, status: null, mendekatiSetahun: false, alasan: [], tren: [], selisih: null };
  if (!user.anggotaId) return kosong;
  const saya = (await petaAnggota()).get(user.anggotaId);
  if (!saya) return kosong;
  await pastikanTerkini(now);
  const [{ hasil }, riwayat, penanda] = await Promise.all([hitungUntuk([saya], now), keaktifanRepo().skorAnggota(saya.id), keaktifanRepo().listPenanda()]);
  const h = hasil[0]!;
  const tren = trenBulanan([...riwayat.filter((s) => s.periodeHitung !== tanggalWIB(now)).map((s) => ({ periodeHitung: s.periodeHitung, skor: s.skor })), { periodeHitung: tanggalWIB(now), skor: h.skor }], 6);
  const lalu = tren.length >= 2 ? tren[tren.length - 2]!.skor : null;
  const pa = penanda.find((x) => x.anggotaId === saya.id && x.aktif);
  return {
    punyaProfil: true,
    skor: h.skor,
    nilai: h.nilai,
    mentah: h.mentah,
    bobot: p.bobot,
    bobotEfektif: h.bobotEfektif,
    tidakBerlaku: h.tidakBerlaku,
    ambang: p.ambangTidakAktif,
    jendelaHari: p.jendelaHari,
    status: statusDari(h, pa),
    mendekatiSetahun: h.mendekatiSetahun,
    alasan: h.deteksi.alasan,
    tren,
    selisih: lalu === null ? null : h.skor - lalu,
  };
}
