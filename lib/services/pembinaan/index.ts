/**
 * Service Pembinaan (tugas 17.3, 17.4; Req 13.6, 15.5, 15.6, 16.4, 16.5): daftar Anggota_Tidak_Aktif untuk Pembina,
 * detail Anggota, Tindak_Lanjut_Pembinaan, jadwal pertemuan pembinaan (sebagai Rapat dengan undangan), dan
 * daftar Persetujuan Pembina beserta keputusan.
 *
 * Pola aksi tulis: `authorize()` → `parseInput()` (Zod) → aturan bisnis → `withTransaction()` berisi perubahan +
 * `u.audit()` + notifikasi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { kirimNotifikasi } from "@/lib/notif";
import { jadwalPertemuanSchema, LABEL_HASIL, putusanPersetujuanSchema, tindakLanjutSchema } from "@/lib/validation/pembinaan";
import { anggotaRepo } from "../anggota/repo";
import type { AnggotaRecord, JenisPersetujuan, StatusPersetujuan, TindakLanjutRecord } from "../anggota/types";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { type BarisKeaktifan, hitungUntuk, peringkatKeaktifan } from "../keaktifan";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni } from "../organisasi/types";
import { rapatRepo } from "../rapat/repo";
import { jadwalkanPengingatRapat } from "../rapat";
import { AWALAN_PERTEMUAN_PEMBINAAN } from "../rapat/types";
import { withTransaction } from "../tx";

type Actor = SessionUser;

const fmtWib = new Intl.DateTimeFormat("id-ID", { dateStyle: "full", timeStyle: "short", timeZone: "Asia/Jakarta" });

async function petaNamaAkun(): Promise<Map<string, string>> {
  return new Map((await organisasiRepo().listAkun()).map((a) => [a.id, a.nama]));
}

async function petaBidang(): Promise<Map<string, string>> {
  const org = organisasiRepo();
  const out = new Map<string, string>();
  for (const p of await org.listPeriode()) for (const b of await org.listBidang(p.id)) out.set(b.id, b.nama);
  return out;
}

export interface TindakLanjutItem extends TindakLanjutRecord {
  olehNama: string | null;
  anggotaNama: string;
}

function perkayaTindakLanjut(daftar: readonly TindakLanjutRecord[], akun: ReadonlyMap<string, string>, anggota: ReadonlyMap<string, AnggotaRecord>): TindakLanjutItem[] {
  return daftar.map((t) => ({ ...t, olehNama: akun.get(t.olehId) ?? null, anggotaNama: anggota.get(t.anggotaId)?.nama ?? "Anggota" }));
}

const bolehPesan = (user: Actor) => can(user, "pesan.kirim");
const bolehPembinaan = (user: Actor) => can(user, "pembinaan.kelola");

/* ---------------- Anggota_Tidak_Aktif untuk Pembina/Ketua (Req 13, 16) ---------------- */

export interface BarisTidakAktif {
  anggotaId: string;
  nama: string;
  bidangNama: string | null;
  skor: number;
  alasan: BarisKeaktifan["alasan"];
  ditandaiPada: Date | null;
  aktivitasTerakhir: Date;
  mendekatiSetahun: boolean;
  /** Memiliki akun sehingga dapat menerima pesan. */
  punyaAkun: boolean;
  jumlahSp: number;
  terakhir: { tanggal: string; bentuk: TindakLanjutRecord["bentuk"]; hasil: TindakLanjutRecord["hasil"]; olehNama: string | null } | null;
}

/** Daftar Anggota_Tidak_Aktif beserta Tindak_Lanjut_Pembinaan terakhir (Req 14.2, 16.1, 16.2). */
export async function daftarTidakAktif(user: Actor, now = new Date()) {
  await authorize(user, "keaktifan.baca");
  const [peringkat, tl, akun, sp, anggota] = await Promise.all([
    peringkatKeaktifan(user, now),
    anggotaRepo().listTindakLanjut(),
    petaNamaAkun(),
    anggotaRepo().suratPeringatan(),
    anggotaRepo().listAll({}),
  ]);
  const peta = new Map(anggota.map((a) => [a.id, a]));
  const baris: BarisTidakAktif[] = peringkat.baris
    .filter((b) => b.status === "tidak_aktif")
    .map((b) => {
      const t = tl.find((x) => x.anggotaId === b.anggotaId);
      return {
        anggotaId: b.anggotaId,
        nama: b.nama,
        bidangNama: b.bidangNama,
        skor: b.skor,
        alasan: b.alasan,
        ditandaiPada: b.ditandaiPada,
        aktivitasTerakhir: b.aktivitasTerakhir,
        mendekatiSetahun: b.mendekatiSetahun,
        punyaAkun: Boolean(peta.get(b.anggotaId)?.userId),
        jumlahSp: sp.filter((s) => s.anggotaId === b.anggotaId).length,
        terakhir: t ? { tanggal: t.tanggal, bentuk: t.bentuk, hasil: t.hasil, olehNama: akun.get(t.olehId) ?? null } : null,
      };
    });
  return { baris, ambang: peringkat.ambang, boleh: { pesan: bolehPesan(user), pembinaan: bolehPembinaan(user) } };
}

/* ---------------- Detail Anggota untuk Pembina (Req 15.5) ---------------- */

export async function detailAnggotaPembina(user: Actor, id: string, now = new Date()) {
  await authorize(user, "pembina.pantau");
  const repo = anggotaRepo();
  const a = await repo.get(id);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  const rRapat = rapatRepo();
  const [bidang, akun, riwayat, progres, sp, tl, presensi, rapat, persetujuan, peringkat] = await Promise.all([
    petaBidang(),
    petaNamaAkun(),
    repo.riwayat(id),
    repo.progres([id]),
    repo.suratPeringatan(id),
    repo.listTindakLanjut(id),
    rRapat.presensiAnggota(id),
    rRapat.list({ status: ["selesai"] }),
    repo.listPersetujuan(),
    a.status === "aktif" ? peringkatKeaktifan(user, now) : Promise.resolve(null),
  ]);
  const judulRapat = new Map(rapat.map((r) => [r.id, r]));
  const riwayatPresensi = presensi
    .filter((p) => judulRapat.has(p.rapatId))
    .map((p) => ({ id: p.id, status: p.status, judul: judulRapat.get(p.rapatId)!.judul, mulai: judulRapat.get(p.rapatId)!.mulai }))
    .sort((x, y) => y.mulai.getTime() - x.mulai.getTime())
    .slice(0, 10);
  const total = presensi.filter((p) => judulRapat.has(p.rapatId));
  const hadir = total.filter((p) => p.status === "Hadir" || p.status === "Terlambat").length;
  const baris = peringkat?.baris.find((b) => b.anggotaId === id) ?? null;
  const hitung = a.status === "aktif" ? await hitungUntuk([a], now) : null;
  const h = hitung?.hasil[0] ?? null;
  const keaktifan =
    hitung && h
      ? { skor: h.skor, nilai: h.nilai, mentah: h.mentah, bobot: hitung.bobot, bobotEfektif: h.bobotEfektif, tidakBerlaku: h.tidakBerlaku, ambang: hitung.ambang, status: baris?.status ?? ("aktif" as const), alasan: baris?.alasan ?? [], mendekatiSetahun: h.mendekatiSetahun }
      : null;
  return {
    anggota: {
      ...a,
      bidangNama: a.bidangId ? (bidang.get(a.bidangId) ?? null) : null,
    },
    keaktifan,
    kehadiran: { hadir, total: total.length },
    riwayatPresensi,
    riwayat: riwayat.map((r) => ({ ...r, olehNama: r.diubahOleh ? (akun.get(r.diubahOleh) ?? null) : null })),
    progres,
    suratPeringatan: sp.map((s) => ({ ...s, olehNama: akun.get(s.olehId) ?? null })),
    tindakLanjut: perkayaTindakLanjut(tl, akun, new Map([[a.id, a]])),
    persetujuan: persetujuan.filter((p) => p.anggotaId === id),
    rekomendasiPemberhentian: sp.length >= 3 && a.status !== "alumni",
    boleh: { pesan: bolehPesan(user) && a.status !== "alumni" && a.status !== "pendaftar", pembinaan: bolehPembinaan(user) && (a.status === "aktif" || a.status === "nonaktif") },
    punyaAkun: Boolean(a.userId),
  };
}

/* ---------------- Tindak_Lanjut_Pembinaan (Req 16.4) ---------------- */

/** Riwayat seluruh Tindak_Lanjut_Pembinaan (halaman Kinerja → Tindak Lanjut Pembinaan). */
export async function daftarTindakLanjut(user: Actor) {
  await authorize(user, "keaktifan.baca");
  const [tl, akun, anggota] = await Promise.all([anggotaRepo().listTindakLanjut(), petaNamaAkun(), anggotaRepo().listAll({ status: ["aktif", "nonaktif"] })]);
  const peta = new Map(anggota.map((a) => [a.id, a]));
  return {
    items: perkayaTindakLanjut(tl, akun, peta),
    anggota: anggota.map((a) => ({ id: a.id, nama: a.nama })),
    boleh: { catat: bolehPembinaan(user) },
  };
}

/** Simpan Tindak_Lanjut_Pembinaan: tanggal, bentuk interaksi, ringkasan, dan hasil (Req 16.4). */
export async function catatTindakLanjut(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "pembinaan.kelola");
  const v = parseInput(tindakLanjutSchema, input);
  if (v.tanggal > hariIni(now)) throw new AksiDitolakError("Tanggal pembinaan tidak boleh di masa depan.", "tanggal");
  if (Number.isNaN(new Date(`${v.tanggal}T00:00:00Z`).getTime())) throw new AksiDitolakError("Tanggal tidak valid.", "tanggal");
  const a = await anggotaRepo().get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (a.status !== "aktif" && a.status !== "nonaktif") throw new AksiDitolakError("Pembinaan hanya untuk Anggota aktif atau nonaktif.", "anggotaId");
  return withTransaction(async (u) => {
    const rec = await anggotaRepo(u.db).insertTindakLanjut({ anggotaId: a.id, olehId: user.id, tanggal: v.tanggal, bentuk: v.bentuk, ringkasan: v.ringkasan, hasil: v.hasil });
    await u.audit({ pelakuId: user.id, aksi: "tindak_lanjut_pembinaan_dicatat", entitas: "tindak_lanjut_pembinaan", entitasId: rec.id, sesudah: { ...rec, hasilLabel: LABEL_HASIL[v.hasil] } });
    return { id: rec.id, nama: a.nama };
  });
}

/* ---------------- Pertemuan pembinaan sebagai Rapat (Req 16.5) ---------------- */

/** Jadwalkan pertemuan pembinaan: membuat Rapat dengan Anggota sebagai satu-satunya peserta dan mengirim undangan. */
export async function jadwalkanPertemuan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "pembinaan.kelola");
  const v = parseInput(jadwalPertemuanSchema, input);
  const a = await anggotaRepo().get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  if (a.status !== "aktif" && a.status !== "nonaktif") throw new AksiDitolakError("Pertemuan hanya untuk Anggota aktif atau nonaktif.", "anggotaId");
  if (v.mulai.getTime() <= now.getTime()) throw new AksiDitolakError("Waktu pertemuan harus di masa depan.", "mulai");
  const selesai = new Date(v.mulai.getTime() + Number(v.durasi) * 60_000);
  return withTransaction(async (u) => {
    const rec = await rapatRepo(u.db).insert(
      {
        jenisRapat: "Rapat_Koordinasi",
        judul: `${AWALAN_PERTEMUAN_PEMBINAAN} ${a.nama}`,
        mulai: v.mulai,
        selesai,
        lokasi: v.lokasi,
        tautan: v.tautan,
        agenda: v.agenda,
        bidangId: null,
        kegiatanId: null,
        wajibKuorum: false,
        dibuatOleh: user.id,
        status: "terjadwal",
        sesiPresensiBuka: false,
      },
      [a.id],
    );
    await u.audit({ pelakuId: user.id, aksi: "pertemuan_pembinaan_dijadwalkan", entitas: "rapat", entitasId: rec.id, sesudah: { ...rec, anggotaId: a.id } });
    let diundang = false;
    if (a.userId) {
      await kirimNotifikasi(
        { userIds: [a.userId], kategori: "rapat", judul: `Undangan: pertemuan dengan ${user.nama}`, isi: `${fmtWib.format(rec.mulai)} WIB · ${rec.lokasi ?? rec.tautan ?? "Lokasi menyusul"}`, tautan: `/anggota/kalender/${rec.id}` },
        { db: u.db, now },
      );
      await jadwalkanPengingatRapat(rec, [a.id], { db: u.db }, now);
      diundang = true;
    }
    return { rapatId: rec.id, nama: a.nama, diundang };
  });
}

/* ---------------- Persetujuan Pembina (Req 15.6) ---------------- */

export interface PersetujuanItem {
  id: string;
  jenis: JenisPersetujuan;
  status: StatusPersetujuan;
  anggotaId: string;
  anggotaNama: string;
  jenjang: AnggotaRecord["jenjang"];
  bidangNama: string | null;
  alasanPengajuan: string;
  diajukanOleh: string;
  diajukanPada: string;
  diputuskanOleh: string | null;
  catatanKeputusan: string | null;
  diputuskanPada: string | null;
  jumlahSp: number;
}

/** Daftar Persetujuan: menunggu lebih dulu (terlama di atas), lalu riwayat keputusan (terbaru di atas). */
export async function daftarPersetujuan(user: Actor) {
  await authorize(user, "pembina.pantau");
  const [daftar, anggota, akun, bidang, sp] = await Promise.all([anggotaRepo().listPersetujuan(), anggotaRepo().listAll({}), petaNamaAkun(), petaBidang(), anggotaRepo().suratPeringatan()]);
  const peta = new Map(anggota.map((a) => [a.id, a]));
  const items: PersetujuanItem[] = daftar.map((p) => {
    const a = peta.get(p.anggotaId);
    return {
      id: p.id,
      jenis: p.jenis,
      status: p.status,
      anggotaId: p.anggotaId,
      anggotaNama: a?.nama ?? "Anggota",
      jenjang: a?.jenjang ?? "tamu",
      bidangNama: a?.bidangId ? (bidang.get(a.bidangId) ?? null) : null,
      alasanPengajuan: p.alasanPengajuan,
      diajukanOleh: akun.get(p.diajukanOleh) ?? "Dewan Racana",
      diajukanPada: p.createdAt.toISOString(),
      diputuskanOleh: p.diputuskanOleh ? (akun.get(p.diputuskanOleh) ?? "Pembina") : null,
      catatanKeputusan: p.catatanKeputusan,
      diputuskanPada: p.diputuskanPada?.toISOString() ?? null,
      jumlahSp: sp.filter((s) => s.anggotaId === p.anggotaId).length,
    };
  });
  return {
    menunggu: items.filter((i) => i.status === "Menunggu").sort((x, y) => x.diajukanPada.localeCompare(y.diajukanPada)),
    diputuskan: items.filter((i) => i.status !== "Menunggu").sort((x, y) => (y.diputuskanPada ?? "").localeCompare(x.diputuskanPada ?? "")),
    boleh: { putuskan: can(user, "persetujuan.putuskan") },
  };
}

const LABEL_JENIS: Record<JenisPersetujuan, string> = {
  pemberhentian: "pemberhentian",
  rehabilitasi: "rehabilitasi",
  pelantikan_pandega: "kenaikan jenjang Pandega",
  penghargaan: "penghargaan",
};

/** Catat keputusan Pembina beserta catatan; pengaju diberi tahu. Pelaksanaan keputusan tetap oleh Dewan Racana. */
export async function putuskanPersetujuan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "persetujuan.putuskan");
  const v = parseInput(putusanPersetujuanSchema, input);
  const repo = anggotaRepo();
  const p = await repo.getPersetujuan(v.id);
  if (!p) throw new TidakDitemukanError("Pengajuan tidak ditemukan.");
  if (p.status !== "Menunggu") throw new AksiDitolakError("Pengajuan ini sudah diputuskan.");
  const status = v.keputusan === "setujui" ? "Disetujui" : "Ditolak";
  const a = await repo.get(p.anggotaId);
  return withTransaction(async (u) => {
    await anggotaRepo(u.db).putuskanPersetujuan(p.id, { status, diputuskanOleh: user.id, catatanKeputusan: v.catatan, diputuskanPada: now });
    await u.audit({
      pelakuId: user.id,
      aksi: "persetujuan_pembina_diputuskan",
      entitas: "persetujuan_pembina",
      entitasId: p.id,
      sebelum: { status: p.status },
      sesudah: { status, jenis: p.jenis, anggotaId: p.anggotaId, catatan: v.catatan },
    });
    await kirimNotifikasi(
      { userIds: [p.diajukanOleh], kategori: "persetujuan", judul: `Pengajuan ${LABEL_JENIS[p.jenis]} ${a?.nama ?? ""} ${status === "Disetujui" ? "disetujui" : "ditolak"} Pembina`.replace("  ", " "), isi: v.catatan, tautan: "/pengurus" },
      { db: u.db, now },
    );
    return { status, nama: a?.nama ?? "Anggota", jenis: p.jenis };
  });
}

/** Jumlah pengajuan yang menunggu (untuk dasbor Pembina). */
export async function jumlahPersetujuanMenunggu(): Promise<number> {
  return (await anggotaRepo().listPersetujuan()).filter((p) => p.status === "Menunggu").length;
}
