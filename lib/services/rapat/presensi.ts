/**
 * Presensi (tugas 11.2–11.4): validasi Kode_Presensi dari Anggota, koreksi manual, Izin ketidakhadiran,
 * dan riwayat presensi pribadi. Logika inti murni ada di `lib/domain/presensi.ts`.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { type CatatanPresensi, PESAN_KODE_TIDAK_BERLAKU, type StatusPresensi, terapkanPresensi, validasiKode } from "@/lib/domain/presensi";
import { presensiSecret } from "@/lib/env";
import { kirimNotifikasi } from "@/lib/notif";
import { izinSchema, keputusanIzinSchema, kodePresensiSchema, koreksiPresensiSchema } from "@/lib/validation/rapat";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import { usesDatabase } from "../mode";
import { withTransaction } from "../tx";
import { type BerkasMasuk, isiBerkas, UploadRejectedError, uploadFile } from "@/lib/supabase/storage";
import { validateUpload } from "@/lib/validation/upload";
import { bolehKelolaSesi, faseSesi } from "./index";
import { penyelenggaraUserIds, petaAnggota } from "./konteks";
import { rapatRepo } from "./repo";
import { catatGagal, resetGagal, terlaluBanyakGagal } from "./throttle";
import type { IzinRecord, RapatRecord } from "./types";

type Actor = SessionUser;

const scopeRapat = (r: Pick<RapatRecord, "bidangId" | "kegiatanId">) => ({ bidangId: r.bidangId, kegiatanId: r.kegiatanId });

/* ---------------- Presensi dengan kode ---------------- */

export type HasilPresensi =
  | { ok: true; hasil: "dicatat" | "sudah_tercatat" | "diperbarui"; status: StatusPresensi; waktu: string | null; rapat: { id: string; judul: string } }
  | { ok: false; alasan: "tidak_berlaku" | "bukan_peserta" | "tanpa_profil" | "terlalu_banyak"; pesan: string };

const gagal = (alasan: Exclude<HasilPresensi, { ok: true }>["alasan"], pesan: string): HasilPresensi => ({ ok: false, alasan, pesan });

/**
 * Catat presensi Anggota dari token QR atau kode 6 karakter (Req 6.2–6.5).
 * - Token QR memuat identitas Rapat; kode 6 karakter dicocokkan ke sesi terbuka milik Anggota.
 * - Kode kedaluwarsa/bukan milik rapat → "Kode presensi tidak berlaku" (Req 6.4).
 * - Hanya Peserta_Wajib; presensi berulang mempertahankan catatan pertama (Req 6.5).
 */
export async function catatPresensiKode(user: Actor, input: unknown, now = new Date()): Promise<HasilPresensi> {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  const v = parseInput(kodePresensiSchema, input);
  if (!user.anggotaId) return gagal("tanpa_profil", "Akun Anda belum tertaut ke profil Anggota. Hubungi Sekretaris.");
  const anggotaId = user.anggotaId;
  if (terlaluBanyakGagal(user.id, now.getTime())) return gagal("terlalu_banyak", "Terlalu banyak percobaan. Tunggu satu menit lalu coba lagi.");

  const repo = rapatRepo();
  const secret = presensiSecret();
  const token = v.kode.trim();

  // Tentukan Rapat sasaran: dari token QR, atau dari sesi terbuka milik Anggota (kode 6 karakter).
  let sasaran: RapatRecord | null = null;
  if (token.startsWith("p1.")) {
    const hasil = validasiKode(token, now, secret, v.rapatId);
    if (hasil.valid) sasaran = await repo.get(hasil.rapatId);
  } else {
    const kandidat = v.rapatId ? [await repo.get(v.rapatId)] : await repo.list({ status: ["terjadwal"], pesertaId: anggotaId });
    for (const r of kandidat) {
      if (r && r.sesiPresensiBuka && validasiKode(token, now, secret, r.id).valid) {
        sasaran = r;
        break;
      }
    }
  }
  if (!sasaran || sasaran.status !== "terjadwal" || !sasaran.sesiPresensiBuka) {
    catatGagal(user.id, now.getTime());
    return gagal("tidak_berlaku", PESAN_KODE_TIDAK_BERLAKU);
  }

  const peserta = await repo.pesertaIds(sasaran.id);
  if (!peserta.includes(anggotaId)) return gagal("bukan_peserta", "Anda tidak termasuk peserta wajib rapat ini.");

  const rapat = sasaran;
  return withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    const ada = await r.getPresensi(rapat.id, anggotaId);
    const lama: CatatanPresensi[] = ada ? [{ rapatId: ada.rapatId, anggotaId: ada.anggotaId, status: ada.status, waktuPresensi: ada.waktuPresensi }] : [];
    const hasil = terapkanPresensi(lama, { rapatId: rapat.id, anggotaId, waktuPresensi: now, waktuMulai: rapat.mulai });
    if (hasil.hasil !== "sudah_tercatat") {
      await r.upsertPresensi({ rapatId: rapat.id, anggotaId, status: hasil.terkini.status, waktuPresensi: hasil.terkini.waktuPresensi, dikoreksiOleh: null, alasanKoreksi: null });
      await u.audit({
        pelakuId: user.id,
        aksi: "presensi_dicatat",
        entitas: "presensi",
        entitasId: `${rapat.id}:${anggotaId}`,
        sebelum: ada ? { status: ada.status } : null,
        sesudah: { rapatId: rapat.id, status: hasil.terkini.status, waktu: now.toISOString() },
      });
    }
    resetGagal(user.id);
    return {
      ok: true as const,
      hasil: hasil.hasil,
      status: hasil.terkini.status,
      waktu: hasil.terkini.waktuPresensi?.toISOString() ?? null,
      rapat: { id: rapat.id, judul: rapat.judul },
    };
  });
}

/* ---------------- Koreksi manual ---------------- */

/** Koreksi Status_Presensi oleh penyelenggara; alasan wajib dan tercatat di Log_Audit (Req 6.8). */
export async function koreksiPresensi(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(koreksiPresensiSchema, input);
  const repo = rapatRepo();
  const rapat = await repo.get(v.rapatId);
  if (!rapat) {
    await authorize(user, "presensi.sesi", { bidangId: null });
    throw new TidakDitemukanError("Rapat tidak ditemukan.");
  }
  await authorize(user, "presensi.sesi", scopeRapat(rapat));
  if (rapat.status === "dibatalkan") throw new AksiDitolakError("Rapat ini sudah dibatalkan.");
  if (!(await repo.pesertaIds(rapat.id)).includes(v.anggotaId)) throw new TidakDitemukanError("Anggota ini bukan peserta wajib rapat tersebut.");
  const sebelum = await repo.getPresensi(rapat.id, v.anggotaId);
  if (sebelum?.status === v.status) throw new AksiDitolakError(`Status presensi sudah ${v.status}.`, "status");
  const hadir = v.status === "Hadir" || v.status === "Terlambat";
  await withTransaction(async (u) => {
    await rapatRepo(u.db).upsertPresensi({
      rapatId: rapat.id,
      anggotaId: v.anggotaId,
      status: v.status,
      waktuPresensi: hadir ? (sebelum?.waktuPresensi ?? now) : null,
      dikoreksiOleh: user.id,
      alasanKoreksi: v.alasan,
    });
    await u.audit({
      pelakuId: user.id,
      aksi: "presensi_dikoreksi",
      entitas: "presensi",
      entitasId: `${rapat.id}:${v.anggotaId}`,
      sebelum: sebelum ? { status: sebelum.status } : null,
      sesudah: { status: v.status, alasan: v.alasan },
    });
  });
}

/* ---------------- Izin ---------------- */

export interface IzinItem extends IzinRecord {
  anggotaNama: string;
  rapatJudul: string;
  rapatMulai: Date;
  rapatId: string;
  bolehPutuskan: boolean;
}

/**
 * Simpan Bukti opsional Izin. Mode db: Supabase Storage (tipe dan ukuran divalidasi di server).
 * Mode demo: hanya divalidasi, berkas tidak disimpan (path bertanda `demo/`).
 */
async function simpanBukti(rapatId: string, file: BerkasMasuk | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  try {
    if (usesDatabase()) return (await uploadFile("bukti", file, ["izin", rapatId])).path;
    const bytes = await isiBerkas(file);
    const cek = validateUpload("bukti", { name: file.name, size: bytes.byteLength }, bytes.subarray(0, 16));
    if (!cek.ok) throw new UploadRejectedError(cek.message);
    return `demo/${rapatId}/${crypto.randomUUID()}.${cek.kind}`;
  } catch (error) {
    if (error instanceof UploadRejectedError) throw new AksiDitolakError(error.message, "bukti");
    throw error;
  }
}

/** Ajukan Izin/Sakit (Req 7.1, 7.2, 7.5). `bukti` opsional (JPG/PNG/PDF ≤ 5 MB). */
export async function ajukanIzin(user: Actor, input: unknown, bukti: BerkasMasuk | null = null) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  const v = parseInput(izinSchema, input);
  if (!user.anggotaId) throw new AksiDitolakError("Akun Anda belum tertaut ke profil Anggota. Hubungi Sekretaris.");
  const anggotaId = user.anggotaId;
  const repo = rapatRepo();
  const rapat = await repo.get(v.rapatId);
  if (!rapat) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  if (!(await repo.pesertaIds(rapat.id)).includes(anggotaId)) throw new AksiDitolakError("Anda tidak termasuk peserta wajib rapat ini.", "rapatId");
  if (rapat.status === "dibatalkan") throw new AksiDitolakError("Rapat ini sudah dibatalkan.", "rapatId");
  if ((await repo.getIzinAnggota(rapat.id, anggotaId)) !== null) throw new AksiDitolakError("Anda sudah mengajukan izin untuk rapat ini.", "rapatId");
  const presensi = await repo.getPresensi(rapat.id, anggotaId);
  if (presensi && (presensi.status === "Hadir" || presensi.status === "Terlambat")) throw new AksiDitolakError("Kehadiran Anda pada rapat ini sudah tercatat.", "rapatId");
  // Setelah sesi ditutup → "Terlambat diajukan" agar penyelenggara memutuskan manual (Req 7.5).
  const status = faseSesi(rapat) === "ditutup" ? ("Terlambat_diajukan" as const) : ("Menunggu" as const);
  const buktiPath = await simpanBukti(rapat.id, bukti);
  return withTransaction(async (u) => {
    const rec = await rapatRepo(u.db).insertIzin({ rapatId: rapat.id, anggotaId, jenis: v.jenis, alasan: v.alasan, buktiPath, status, alasanTolak: null, diputuskanOleh: null });
    await u.audit({ pelakuId: user.id, aksi: "izin_diajukan", entitas: "izin", entitasId: rec.id, sesudah: rec });
    await kirimNotifikasi(
      {
        userIds: (await penyelenggaraUserIds(rapat)).filter((id) => id !== user.id),
        kategori: "presensi",
        judul: `${user.nama} mengajukan ${v.jenis === "Sakit" ? "izin sakit" : "izin"}: ${rapat.judul}`,
        isi: status === "Terlambat_diajukan" ? `Terlambat diajukan (sesi sudah ditutup). ${v.alasan}` : v.alasan,
        tautan: "/pengurus/rapat/izin",
      },
      { db: u.db },
    );
    return rec;
  });
}

/** Setujui atau tolak Izin (Req 7.3, 7.4). Menyetujui mencatat Status_Presensi sesuai jenis Izin. */
export async function putuskanIzin(user: Actor, input: unknown) {
  const v = parseInput(keputusanIzinSchema, input);
  const repo = rapatRepo();
  const izin = await repo.getIzin(v.izinId);
  if (!izin) throw new TidakDitemukanError("Pengajuan izin tidak ditemukan.");
  const rapat = await repo.get(izin.rapatId);
  if (!rapat) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  await authorize(user, "presensi.sesi", scopeRapat(rapat));
  if (izin.status !== "Menunggu" && izin.status !== "Terlambat_diajukan") throw new AksiDitolakError("Pengajuan izin ini sudah diputuskan.");
  const anggota = (await petaAnggota()).get(izin.anggotaId);
  const setuju = v.keputusan === "setujui";
  await withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    await r.updateIzin(izin.id, { status: setuju ? "Disetujui" : "Ditolak", alasanTolak: setuju ? null : v.alasanTolak, diputuskanOleh: user.id });
    if (setuju) {
      const ada = await r.getPresensi(rapat.id, izin.anggotaId);
      // Kehadiran yang sudah tercatat tidak ditimpa; selainnya status mengikuti jenis Izin.
      if (!ada || (ada.status !== "Hadir" && ada.status !== "Terlambat")) {
        await r.upsertPresensi({ rapatId: rapat.id, anggotaId: izin.anggotaId, status: izin.jenis, waktuPresensi: null, dikoreksiOleh: user.id, alasanKoreksi: `Izin disetujui (${izin.jenis})` });
      }
    }
    await u.audit({
      pelakuId: user.id,
      aksi: setuju ? "izin_disetujui" : "izin_ditolak",
      entitas: "izin",
      entitasId: izin.id,
      sebelum: { status: izin.status },
      sesudah: { status: setuju ? "Disetujui" : "Ditolak", alasanTolak: setuju ? null : v.alasanTolak },
    });
    if (anggota?.userId) {
      await kirimNotifikasi(
        {
          userIds: [anggota.userId],
          kategori: "presensi",
          judul: setuju ? `Izin disetujui: ${rapat.judul}` : `Izin ditolak: ${rapat.judul}`,
          isi: setuju ? `Status presensi Anda: ${izin.jenis}.` : v.alasanTolak,
          tautan: "/anggota/presensi/izin",
        },
        { db: u.db },
      );
    }
  });
}

/** Pengajuan Izin untuk penyelenggara: yang menunggu keputusan dan keputusan terakhir. */
export async function daftarIzinMasuk(user: Actor) {
  await authorize(user, "presensi.sesi");
  const repo = rapatRepo();
  const [semua, anggota, rapat] = await Promise.all([
    Promise.all([repo.izinDenganStatus(["Menunggu", "Terlambat_diajukan"]), repo.izinDenganStatus(["Disetujui", "Ditolak"])]),
    petaAnggota(),
    repo.list(),
  ]);
  const petaRapat = new Map(rapat.map((r) => [r.id, r]));
  const ubah = (i: IzinRecord): IzinItem | null => {
    const r = petaRapat.get(i.rapatId);
    if (!r || !bolehKelolaSesi(user, r)) return null;
    return { ...i, anggotaNama: anggota.get(i.anggotaId)?.nama ?? "Anggota", rapatJudul: r.judul, rapatMulai: r.mulai, bolehPutuskan: i.status === "Menunggu" || i.status === "Terlambat_diajukan" };
  };
  const terkini = (a: IzinItem, b: IzinItem) => b.createdAt.getTime() - a.createdAt.getTime();
  return {
    menunggu: semua[0].map(ubah).filter((x): x is IzinItem => x !== null).sort(terkini),
    selesai: semua[1].map(ubah).filter((x): x is IzinItem => x !== null).sort(terkini).slice(0, 15),
  };
}

/* ---------------- Portal Anggota ---------------- */

/** Sesi presensi yang sedang terbuka untuk Anggota yang login (halaman pemindai). */
export async function sesiTerbukaSaya(user: Actor) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false, sesi: [] as { id: string; judul: string; mulai: Date; sudahTercatat: StatusPresensi | null }[] };
  const repo = rapatRepo();
  const [daftar, presensi] = await Promise.all([repo.list({ status: ["terjadwal"], pesertaId: user.anggotaId }), repo.presensiAnggota(user.anggotaId)]);
  return {
    punyaProfil: true,
    sesi: daftar
      .filter((r) => r.sesiPresensiBuka)
      .map((r) => ({
        id: r.id,
        judul: r.judul,
        mulai: r.mulai,
        sudahTercatat: ((): StatusPresensi | null => {
          const p = presensi.find((x) => x.rapatId === r.id);
          return p && (p.status === "Hadir" || p.status === "Terlambat") ? p.status : null;
        })(),
      })),
  };
}

/** Riwayat presensi pribadi beserta Izin (Req 7, 8). */
export async function riwayatPresensiSaya(user: Actor) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false, baris: [], ringkas: { total: 0, hadir: 0, persen: 0 } };
  const repo = rapatRepo();
  const [presensi, izin, daftar] = await Promise.all([repo.presensiAnggota(user.anggotaId), repo.izinAnggota(user.anggotaId), repo.list({ pesertaId: user.anggotaId })]);
  const baris = daftar
    .filter((r) => r.status === "selesai")
    .map((r) => {
      const p = presensi.find((x) => x.rapatId === r.id);
      return { rapatId: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai, status: (p?.status ?? "Alpa") as StatusPresensi, waktu: p?.waktuPresensi ?? null, izin: izin.find((i) => i.rapatId === r.id) ?? null };
    })
    .sort((a, b) => b.mulai.getTime() - a.mulai.getTime());
  const hadir = baris.filter((b) => b.status === "Hadir" || b.status === "Terlambat").length;
  return { punyaProfil: true, baris, ringkas: { total: baris.length, hadir, persen: baris.length === 0 ? 0 : Math.round((hadir / baris.length) * 100) } };
}

/** Rapat yang dapat diberi Izin (belum dibatalkan, belum ada izin) dan daftar izin pribadi. */
export async function izinSaya(user: Actor) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false, pilihan: [], izin: [] };
  const repo = rapatRepo();
  const [daftar, izin] = await Promise.all([repo.list({ pesertaId: user.anggotaId }), repo.izinAnggota(user.anggotaId)]);
  const petaRapat = new Map(daftar.map((r) => [r.id, r]));
  const adaIzin = new Set(izin.map((i) => i.rapatId));
  const sekarang = Date.now();
  return {
    punyaProfil: true,
    pilihan: daftar.filter((r) => r.status === "terjadwal" && !adaIzin.has(r.id) && r.mulai.getTime() > sekarang - 12 * 3_600_000).map((r) => ({ id: r.id, judul: r.judul, mulai: r.mulai })),
    izin: izin
      .map((i) => ({ ...i, rapatJudul: petaRapat.get(i.rapatId)?.judul ?? "Rapat", rapatMulai: petaRapat.get(i.rapatId)?.mulai ?? i.createdAt }))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
  };
}

/** Rincian rapat untuk peserta (Portal Anggota): jadwal, presensi sendiri, dan Risalah yang sudah terbit. */
export async function detailRapatAnggota(user: Actor, rapatId: string) {
  await authorize(user, "presensi.diri", { anggotaId: user.anggotaId });
  const repo = rapatRepo();
  const rapat = await repo.get(rapatId);
  if (!rapat || !user.anggotaId || !(await repo.pesertaIds(rapatId)).includes(user.anggotaId)) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  const [presensi, izin, risalah, bidang] = await Promise.all([
    repo.getPresensi(rapatId, user.anggotaId),
    repo.getIzinAnggota(rapatId, user.anggotaId),
    repo.getRisalah(rapatId),
    rapat.bidangId ? organisasiRepo().getBidang(rapat.bidangId) : Promise.resolve(null),
  ]);
  return {
    rapat,
    bidangNama: bidang?.nama ?? null,
    presensi,
    izin,
    sesi: faseSesi(rapat),
    risalah: risalah?.diterbitkan
      ? {
          isi: risalah.isi,
          versi: risalah.versi,
          diterbitkanPada: risalah.diterbitkanPada,
          // Peserta yang melihat risalah terbit juga boleh membuka lampirannya (`bolehBukaNotulensi`).
          lampiran: risalah.lampiranPath ? { nama: risalah.lampiranNama ?? "notulensi", ukuran: risalah.lampiranUkuran } : null,
        }
      : null,
  };
}
