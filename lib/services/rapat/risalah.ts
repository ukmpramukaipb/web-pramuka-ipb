/** Risalah_Rapat (tugas 11.6, Req 9): tertaut ke Rapat dan rekap presensi, riwayat versi, tindak lanjut → Tugas. */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import { hitungKuorum } from "@/lib/domain/presensi";
import { kirimNotifikasi } from "@/lib/notif";
import { periksaIsiRisalah, risalahSchema } from "@/lib/validation/rapat";
import { AksiDitolakError, InputTidakValidError, parseInput, TidakDitemukanError } from "../errors";
import { anggotaRepo } from "../anggota/repo";
import { hariIni } from "../organisasi/types";
import { withTransaction } from "../tx";
import { bolehBukaNotulensi, bolehKelolaRapat, bolehLihatRapat, faseSesi } from "./index";
import { petaAnggota, userIdsDariAnggota } from "./konteks";
import { hapusNotulensi, type LampiranTersimpan, simpanNotulensi } from "./notulensi";
import { rapatRepo } from "./repo";
import type { RapatRecord, RisalahRecord } from "./types";

type Actor = SessionUser;

const scopeRapat = (r: Pick<RapatRecord, "bidangId" | "kegiatanId">) => ({ bidangId: r.bidangId, kegiatanId: r.kegiatanId });

export type StatusRisalah = "belum" | "draf" | "terbit";

/** Daftar rapat yang dapat diberi Risalah, beserta status risalahnya. */
export async function daftarRisalah(user: Actor) {
  await authorize(user, "rapat.kelola");
  const repo = rapatRepo();
  const semua = (await repo.list({ status: ["terjadwal", "selesai"] })).filter((r) => bolehLihatRapat(user, r) && r.mulai.getTime() <= Date.now() + 24 * 3_600_000);
  const risalah = new Map((await Promise.all(semua.map((r) => repo.getRisalah(r.id)))).filter((x) => x !== null).map((x) => [x.rapatId, x]));
  return semua
    .map((r) => {
      const x = risalah.get(r.id);
      const status: StatusRisalah = !x ? "belum" : x.diterbitkan ? "terbit" : "draf";
      return { id: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai, sesi: faseSesi(r), status, versi: x?.versi ?? 0, adaLampiran: Boolean(x?.lampiranPath), bolehUbah: bolehKelolaRapat(user, r) };
    })
    .sort((a, b) => b.mulai.getTime() - a.mulai.getTime());
}

/** Editor Risalah: isi, riwayat versi, rekap presensi, dan Tugas hasil tindak lanjut. */
export async function risalahRapat(user: Actor, rapatId: string) {
  const repo = rapatRepo();
  const r = await repo.get(rapatId);
  if (!r) {
    await authorize(user, "rapat.kelola", { bidangId: null });
    throw new TidakDitemukanError("Rapat tidak ditemukan.");
  }
  if (!bolehLihatRapat(user, r)) await authorize(user, "rapat.kelola", scopeRapat(r));
  const [risalah, pesertaIds, presensi, tugas, anggota] = await Promise.all([repo.getRisalah(rapatId), repo.pesertaIds(rapatId), repo.presensiRapat(rapatId), repo.tugasRapat(rapatId), petaAnggota()]);
  const versi = risalah ? await repo.versiRisalah(risalah.id) : [];
  const opsiAnggota = [...anggota.values()].filter((a) => a.status === "aktif").map((a) => ({ id: a.id, nama: a.nama })).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return {
    rapat: r,
    risalah,
    versi: versi.map((v) => ({ ...v, olehNama: v.dibuatOleh ? ([...anggota.values()].find((a) => a.userId === v.dibuatOleh)?.nama ?? null) : null })),
    rekap: hitungKuorum(rapatId, pesertaIds, presensi.map((p) => ({ rapatId: p.rapatId, anggotaId: p.anggotaId, status: p.status, waktuPresensi: p.waktuPresensi }))),
    tugas: tugas.map((t) => ({ id: t.id, judul: t.judul, tenggat: t.tenggat, status: t.status, penerimaNama: anggota.get(t.penerimaId)?.nama ?? "Anggota" })),
    opsiAnggota,
    bolehUbah: bolehKelolaRapat(user, r),
    /** Lampiran notulensi yang boleh dibuka pengguna ini (path penyimpanan tidak dikirim ke klien). */
    lampiran: risalah?.lampiranPath && bolehBukaNotulensi(user, r, risalah, pesertaIds) ? { nama: risalah.lampiranNama ?? "notulensi", ukuran: risalah.lampiranUkuran } : null,
  };
}

type KolomLampiran = Pick<RisalahRecord, "lampiranPath" | "lampiranNama" | "lampiranUkuran">;

/** Lampiran setelah penyimpanan: berkas baru menggantikan yang lama; tanpa berkas baru, lama dipertahankan kecuali dihapus. */
function lampiranAkhir(ada: KolomLampiran | null, baru: LampiranTersimpan | null, hapus: boolean): KolomLampiran {
  if (baru) return { lampiranPath: baru.path, lampiranNama: baru.nama, lampiranUkuran: baru.ukuran };
  if (!ada?.lampiranPath || hapus) return { lampiranPath: null, lampiranNama: null, lampiranUkuran: null };
  return { lampiranPath: ada.lampiranPath, lampiranNama: ada.lampiranNama, lampiranUkuran: ada.lampiranUkuran };
}

/** Teks atau lampiran wajib ada: lempar galat pada field `isi` bila keduanya kosong. */
function wajibIsiAtauLampiran(isi: string, adaLampiran: boolean) {
  const pesan = periksaIsiRisalah(isi, adaLampiran);
  if (pesan) throw new InputTidakValidError({ isi: pesan });
}

/** Tenggat dibaca sebagai akhir hari WIB. */
function akhirHariWIB(tanggal: string): Date {
  return new Date(`${tanggal}T23:59:00+07:00`);
}

export type PerubahanLampiran = "baru" | "dihapus" | "tetap";

/**
 * Simpan Risalah (Req 9.1–9.4). Isi berupa teks, lampiran notulensi (`lampiran`, PDF/DOCX/JPG/PNG ≤ 4 MB), atau
 * keduanya. Butir tindak lanjut baru → satu Tugas per butir. Setelah diterbitkan, setiap perubahan isi atau
 * lampiran menaikkan versi dan menyimpan snapshot di `risalah_versi`; penerbitan memberi notifikasi Peserta_Wajib.
 *
 * Berkas baru diunggah SEBELUM transaksi; bila transaksi gagal, berkas itu dihapus lagi. Berkas lama yang diganti
 * atau dihapus baru dibersihkan dari penyimpanan setelah transaksi berhasil (kegagalan hanya dicatat di log).
 */
export async function simpanRisalah(user: Actor, input: unknown, lampiran: BerkasMasuk | null = null, now = new Date()) {
  const v = parseInput(risalahSchema, input);
  const repo = rapatRepo();
  const rapat = await repo.get(v.rapatId);
  if (!rapat) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  await authorize(user, "rapat.kelola", scopeRapat(rapat));
  if (rapat.status === "dibatalkan") throw new AksiDitolakError("Rapat yang dibatalkan tidak memiliki risalah.");
  if (rapat.status === "terjadwal" && rapat.mulai.getTime() > now.getTime() + 24 * 3_600_000) throw new AksiDitolakError("Risalah baru dapat ditulis menjelang atau setelah rapat berlangsung.");

  const adaBerkasBaru = Boolean(lampiran && lampiran.size > 0);
  const sebelum = await repo.getRisalah(rapat.id);
  wajibIsiAtauLampiran(v.isi, adaBerkasBaru || Boolean(sebelum?.lampiranPath && !v.hapusLampiran));

  const today = hariIni(now);
  const anggotaAktif = new Map((await anggotaRepo().listAll({ status: ["aktif"] })).map((a) => [a.id, a]));
  v.tindakLanjut.forEach((b, i) => {
    if (!anggotaAktif.has(b.penanggungJawabId)) throw new AksiDitolakError(`Butir ${i + 1}: penanggung jawab harus Anggota aktif.`, "tindakLanjut");
    if (b.tenggat < today) throw new AksiDitolakError(`Butir ${i + 1}: tenggat tidak boleh di masa lalu.`, "tindakLanjut");
    if (Number.isNaN(akhirHariWIB(b.tenggat).getTime())) throw new AksiDitolakError(`Butir ${i + 1}: tenggat tidak valid.`, "tindakLanjut");
  });

  const baru = await simpanNotulensi(rapat.id, lampiran);
  const hasil = await withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    const ada = await r.getRisalah(rapat.id);
    // Dihitung ulang di dalam transaksi: lampiran bisa berubah sejak pemeriksaan awal.
    const akhir = lampiranAkhir(ada, baru, v.hapusLampiran);
    wajibIsiAtauLampiran(v.isi, akhir.lampiranPath !== null);
    const pathLama = ada?.lampiranPath ?? null;
    const lampiranBerubah = pathLama !== akhir.lampiranPath;
    const perubahanLampiran: PerubahanLampiran = !lampiranBerubah ? "tetap" : akhir.lampiranPath ? "baru" : "dihapus";
    let risalahId: string;
    let versi: number;
    let diterbitkan: boolean;
    let barusajaTerbit = false;
    if (!ada) {
      diterbitkan = v.terbitkan;
      versi = 1;
      const rec = await r.insertRisalah({ rapatId: rapat.id, isi: v.isi, versi, diterbitkan, diterbitkanPada: diterbitkan ? now : null, diubahOleh: user.id, diubahPada: now, ...akhir });
      risalahId = rec.id;
      if (diterbitkan) {
        barusajaTerbit = true;
        await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
      }
      await u.audit({ pelakuId: user.id, aksi: diterbitkan ? "risalah_diterbitkan" : "risalah_disimpan", entitas: "risalah_rapat", entitasId: rec.id, sesudah: { rapatId: rapat.id, versi, diterbitkan, lampiranNama: akhir.lampiranNama } });
    } else {
      risalahId = ada.id;
      diterbitkan = ada.diterbitkan;
      if (ada.diterbitkan) {
        // Perubahan pasca-terbit (isi atau lampiran): versi baru + snapshot (Req 9.4). Tanpa perubahan tidak membuat versi.
        versi = v.isi === ada.isi && !lampiranBerubah ? ada.versi : ada.versi + 1;
        if (versi !== ada.versi) {
          await r.updateRisalah(ada.id, { isi: v.isi, versi, diubahOleh: user.id, diubahPada: now, ...akhir });
          await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
          await u.audit({
            pelakuId: user.id,
            aksi: "risalah_diubah",
            entitas: "risalah_rapat",
            entitasId: ada.id,
            sebelum: { versi: ada.versi, isi: ada.isi, lampiranNama: ada.lampiranNama },
            sesudah: { versi, isi: v.isi, lampiranNama: akhir.lampiranNama },
          });
        }
      } else {
        versi = ada.versi;
        diterbitkan = v.terbitkan;
        barusajaTerbit = v.terbitkan;
        await r.updateRisalah(ada.id, { isi: v.isi, diterbitkan, diterbitkanPada: v.terbitkan ? now : null, diubahOleh: user.id, diubahPada: now, ...akhir });
        if (v.terbitkan) await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
        await u.audit({
          pelakuId: user.id,
          aksi: v.terbitkan ? "risalah_diterbitkan" : "risalah_disimpan",
          entitas: "risalah_rapat",
          entitasId: ada.id,
          sebelum: { isi: ada.isi, diterbitkan: false, lampiranNama: ada.lampiranNama },
          sesudah: { isi: v.isi, diterbitkan, lampiranNama: akhir.lampiranNama },
        });
      }
    }

    // Butir tindak lanjut → Tugas (Req 9.2).
    const dibuat: { id: string; judul: string }[] = [];
    for (const b of v.tindakLanjut) {
      const penerima = anggotaAktif.get(b.penanggungJawabId)!;
      const t = await r.insertTugas({
        judul: b.uraian,
        deskripsi: `Tindak lanjut ${rapat.judul}.`,
        penerimaId: b.penanggungJawabId,
        pemberiId: user.id,
        tenggat: akhirHariWIB(b.tenggat),
        kegiatanId: rapat.kegiatanId,
        bidangId: rapat.bidangId,
        rapatId: rapat.id,
      });
      dibuat.push({ id: t.id, judul: t.judul });
      await u.audit({ pelakuId: user.id, aksi: "tugas_dibuat", entitas: "tugas", entitasId: t.id, sesudah: { ...t, asal: "risalah_rapat" } });
      if (penerima.userId) {
        await kirimNotifikasi({ userIds: [penerima.userId], kategori: "tugas", judul: `Tugas baru: ${b.uraian}`, isi: `Tindak lanjut ${rapat.judul}. Tenggat ${b.tenggat}.`, tautan: "/anggota/tugas" }, { db: u.db, now });
      }
    }

    if (barusajaTerbit) {
      const peserta = await r.pesertaIds(rapat.id);
      await kirimNotifikasi(
        { userIds: await userIdsDariAnggota(peserta), kategori: "rapat", judul: `Risalah terbit: ${rapat.judul}`, isi: "Risalah rapat sudah dapat dibaca.", tautan: `/anggota/kalender/${rapat.id}` },
        { db: u.db, now },
      );
    }
    return { versi, diterbitkan, tugasDibuat: dibuat.length, barusajaTerbit, lampiran: perubahanLampiran, lampiranLama: lampiranBerubah ? pathLama : null };
  }).catch(async (error: unknown) => {
    // Transaksi gagal: berkas yang baru diunggah tidak dirujuk siapa pun, jadi dibuang lagi (best effort).
    if (baru) await hapusNotulensi(baru.path);
    throw error;
  });
  // Setelah commit: berkas lama yang diganti atau dihapus dibersihkan (best effort, tidak menggagalkan penyimpanan).
  await hapusNotulensi(hasil.lampiranLama);
  return { versi: hasil.versi, diterbitkan: hasil.diterbitkan, tugasDibuat: hasil.tugasDibuat, barusajaTerbit: hasil.barusajaTerbit, lampiran: hasil.lampiran };
}
