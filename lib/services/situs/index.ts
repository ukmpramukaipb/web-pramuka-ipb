/**
 * Service Pengaturan Situs. Pembacaan untuk halaman publik tanpa otorisasi (isinya memang publik);
 * penulisan: `authorize("situs.kelola")` → validasi Zod → cek versi → transaksi (repo + Log_Audit).
 */
import "server-only";
import { cache } from "react";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { AksiDitolakError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import type { MediaSosial } from "../organisasi/types";
import { withTransaction } from "../tx";
import { situsRepo } from "./repo";
import { parseBagianSitus } from "./skema";
import { type BagianSitus, DAFTAR_BAGIAN, gabungSitus, type IsiSitus, type PengaturanSitus } from "./types";

export * from "./types";

/** Pengaturan Situs lengkap (simpanan digabung dengan teks bawaan). Di-cache per request. */
export const ambilSitus = cache(async (): Promise<PengaturanSitus> => gabungSitus(await situsRepo().baca()));

export interface DataPengaturanSitus {
  situs: PengaturanSitus;
  mediaSosial: MediaSosial;
}

/** Data halaman Pengaturan Situs (wajib `situs.kelola`). */
export async function muatPengaturanSitus(user: SessionUser): Promise<DataPengaturanSitus> {
  await authorize(user, "situs.kelola");
  const [situs, pengaturan] = await Promise.all([ambilSitus(), organisasiRepo().pengaturan()]);
  return { situs, mediaSosial: pengaturan.mediaSosial };
}

function kunciDari(bagian: unknown): BagianSitus {
  const info = DAFTAR_BAGIAN.find((b) => b.kunci === bagian);
  if (!info) throw new AksiDitolakError("Bagian pengaturan tidak dikenal. Muat ulang halaman, lalu coba lagi.");
  return info.kunci;
}

/** Tolak simpan bila bagian sudah diubah orang lain sejak formulir dibuka (mencegah tertimpa diam-diam). */
function cekVersi(versiForm: string | undefined, sekarang: PengaturanSitus[BagianSitus]) {
  const disimpan = sekarang.diubahPada ?? "";
  if ((versiForm ?? "") === disimpan) return;
  const oleh = sekarang.diubahOleh ? ` oleh ${sekarang.diubahOleh}` : "";
  throw new AksiDitolakError(
    `Bagian ini baru saja disimpan${oleh} saat Anda sedang mengetik. Salin dulu teks Anda bila perlu, lalu muat ulang halaman untuk melihat isi terbaru.`,
  );
}

export interface HasilSimpanSitus {
  kunci: BagianSitus;
  diubahPada: string;
}

/** Simpan satu bagian. `input.bagian` = kunci bagian, `input.versi` = `diubahPada` saat formulir dibuka. */
export async function simpanBagianSitus(user: SessionUser, input: Record<string, string>): Promise<HasilSimpanSitus> {
  await authorize(user, "situs.kelola");
  const kunci = kunciDari(input.bagian);
  const { data, mediaSosial } = parseBagianSitus(kunci, input);
  const sebelum = (await ambilSitusSegar())[kunci];
  cekVersi(input.versi, sebelum);

  const diubahPada = new Date().toISOString();
  const nilai: IsiSitus[BagianSitus] & { diubahPada: string; diubahOleh: string } = { ...data, diubahPada, diubahOleh: user.nama };
  await withTransaction(async (u) => {
    await situsRepo(u.db).tulisBagian(kunci, nilai, user.id);
    await u.audit({ pelakuId: user.id, aksi: "situs_diubah", entitas: "pengaturan_sistem", entitasId: `situs.${kunci}`, sebelum, sesudah: nilai });
    if (mediaSosial) {
      const lama = (await organisasiRepo(u.db).pengaturan()).mediaSosial;
      if (JSON.stringify(lama) !== JSON.stringify(mediaSosial)) {
        await organisasiRepo(u.db).simpanPengaturan({ mediaSosial }, user.id);
        await u.audit({ pelakuId: user.id, aksi: "media_sosial_diubah", entitas: "pengaturan_sistem", entitasId: "media_sosial", sebelum: lama, sesudah: mediaSosial });
      }
    }
  });
  return { kunci, diubahPada };
}

/** Kembalikan satu bagian ke teks bawaan (kotak "Contoh isi" muncul lagi bagi pengurus). Media sosial tidak tersentuh. */
export async function kembalikanBagianSitus(user: SessionUser, input: Record<string, string>): Promise<{ kunci: BagianSitus }> {
  await authorize(user, "situs.kelola");
  const kunci = kunciDari(input.bagian);
  const sebelum = (await ambilSitusSegar())[kunci];
  await withTransaction(async (u) => {
    await situsRepo(u.db).tulisBagian(kunci, null, user.id);
    await u.audit({ pelakuId: user.id, aksi: "situs_dikembalikan", entitas: "pengaturan_sistem", entitasId: `situs.${kunci}`, sebelum, sesudah: null });
  });
  return { kunci };
}

/** Tanpa cache React (dipakai setelah/menjelang tulis dalam request yang sama). */
async function ambilSitusSegar(): Promise<PengaturanSitus> {
  return gabungSitus(await situsRepo().baca());
}
