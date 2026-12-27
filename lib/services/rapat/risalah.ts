/** Risalah_Rapat (tugas 11.6, Req 9): tertaut ke Rapat dan rekap presensi, riwayat versi, tindak lanjut → Tugas. */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { hitungKuorum } from "@/lib/domain/presensi";
import { kirimNotifikasi } from "@/lib/notif";
import { risalahSchema } from "@/lib/validation/rapat";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { anggotaRepo } from "../anggota/repo";
import { hariIni } from "../organisasi/types";
import { withTransaction } from "../tx";
import { bolehKelolaRapat, bolehLihatRapat, faseSesi } from "./index";
import { petaAnggota, userIdsDariAnggota } from "./konteks";
import { rapatRepo } from "./repo";
import type { RapatRecord } from "./types";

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
      return { id: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai, sesi: faseSesi(r), status, versi: x?.versi ?? 0, bolehUbah: bolehKelolaRapat(user, r) };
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
  };
}

/** Tenggat dibaca sebagai akhir hari WIB. */
function akhirHariWIB(tanggal: string): Date {
  return new Date(`${tanggal}T23:59:00+07:00`);
}

/**
 * Simpan Risalah (Req 9.1–9.4). Butir tindak lanjut baru → satu Tugas per butir. Setelah diterbitkan, setiap
 * perubahan menaikkan versi dan menyimpan snapshot di `risalah_versi`; penerbitan memberi notifikasi Peserta_Wajib.
 */
export async function simpanRisalah(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(risalahSchema, input);
  const repo = rapatRepo();
  const rapat = await repo.get(v.rapatId);
  if (!rapat) throw new TidakDitemukanError("Rapat tidak ditemukan.");
  await authorize(user, "rapat.kelola", scopeRapat(rapat));
  if (rapat.status === "dibatalkan") throw new AksiDitolakError("Rapat yang dibatalkan tidak memiliki risalah.");
  if (rapat.status === "terjadwal" && rapat.mulai.getTime() > now.getTime() + 24 * 3_600_000) throw new AksiDitolakError("Risalah baru dapat ditulis menjelang atau setelah rapat berlangsung.");

  const today = hariIni(now);
  const anggotaAktif = new Map((await anggotaRepo().listAll({ status: ["aktif"] })).map((a) => [a.id, a]));
  v.tindakLanjut.forEach((b, i) => {
    if (!anggotaAktif.has(b.penanggungJawabId)) throw new AksiDitolakError(`Butir ${i + 1}: penanggung jawab harus Anggota aktif.`, "tindakLanjut");
    if (b.tenggat < today) throw new AksiDitolakError(`Butir ${i + 1}: tenggat tidak boleh di masa lalu.`, "tindakLanjut");
    if (Number.isNaN(akhirHariWIB(b.tenggat).getTime())) throw new AksiDitolakError(`Butir ${i + 1}: tenggat tidak valid.`, "tindakLanjut");
  });

  return withTransaction(async (u) => {
    const r = rapatRepo(u.db);
    const ada = await r.getRisalah(rapat.id);
    let risalahId: string;
    let versi: number;
    let diterbitkan: boolean;
    let barusajaTerbit = false;
    if (!ada) {
      diterbitkan = v.terbitkan;
      versi = 1;
      const rec = await r.insertRisalah({ rapatId: rapat.id, isi: v.isi, versi, diterbitkan, diterbitkanPada: diterbitkan ? now : null, diubahOleh: user.id, diubahPada: now });
      risalahId = rec.id;
      if (diterbitkan) {
        barusajaTerbit = true;
        await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
      }
      await u.audit({ pelakuId: user.id, aksi: diterbitkan ? "risalah_diterbitkan" : "risalah_disimpan", entitas: "risalah_rapat", entitasId: rec.id, sesudah: { rapatId: rapat.id, versi, diterbitkan } });
    } else {
      risalahId = ada.id;
      diterbitkan = ada.diterbitkan;
      if (ada.diterbitkan) {
        // Perubahan pasca-terbit: versi baru + snapshot (Req 9.4). Tanpa perubahan isi tidak membuat versi.
        versi = v.isi === ada.isi ? ada.versi : ada.versi + 1;
        if (versi !== ada.versi) {
          await r.updateRisalah(ada.id, { isi: v.isi, versi, diubahOleh: user.id, diubahPada: now });
          await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
          await u.audit({ pelakuId: user.id, aksi: "risalah_diubah", entitas: "risalah_rapat", entitasId: ada.id, sebelum: { versi: ada.versi, isi: ada.isi }, sesudah: { versi, isi: v.isi } });
        }
      } else {
        versi = ada.versi;
        diterbitkan = v.terbitkan;
        barusajaTerbit = v.terbitkan;
        await r.updateRisalah(ada.id, { isi: v.isi, diterbitkan, diterbitkanPada: v.terbitkan ? now : null, diubahOleh: user.id, diubahPada: now });
        if (v.terbitkan) await r.insertVersi({ risalahId, versi, isi: v.isi, dibuatOleh: user.id });
        await u.audit({ pelakuId: user.id, aksi: v.terbitkan ? "risalah_diterbitkan" : "risalah_disimpan", entitas: "risalah_rapat", entitasId: ada.id, sebelum: { isi: ada.isi, diterbitkan: false }, sesudah: { isi: v.isi, diterbitkan } });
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
    return { versi, diterbitkan, tugasDibuat: dibuat.length, barusajaTerbit };
  });
}
