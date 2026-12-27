"use server";

/** Server Actions Pengaturan Situs. Validasi, otorisasi, dan audit ada di `lib/services/situs`. */
import { revalidatePath } from "next/cache";
import { can } from "@/lib/authz/can";
import { canAccessPortal } from "@/lib/authz/portals";
import { getSessionUser } from "@/lib/authz/session";
import type { ActionState } from "@/lib/services/action-state";
import { formToObject, runAction } from "@/lib/services/run-action";
import { type BagianSitus, infoBagian, kembalikanBagianSitus, simpanBagianSitus } from "@/lib/services/situs";

const PENGATURAN = "/pengurus/situs";

/** Segarkan halaman publik yang memuat bagian ini agar perubahan langsung terlihat. */
function segarkan(kunci: BagianSitus) {
  const info = infoBagian(kunci);
  if (info.segarkan === "layout") revalidatePath("/", "layout");
  else for (const path of info.segarkan) revalidatePath(path);
  revalidatePath(PENGATURAN, "layout");
}

export async function aksiSimpanBagianSitus(_: ActionState<{ diubahPada: string }>, fd: FormData): Promise<ActionState<{ diubahPada: string }>> {
  return runAction(async (user) => {
    const r = await simpanBagianSitus(user, formToObject(fd));
    segarkan(r.kunci);
    return { message: `${infoBagian(r.kunci).judul} disimpan. Perubahan sudah tampil di situs.`, data: { diubahPada: r.diubahPada } };
  });
}

export async function aksiKembalikanBagianSitus(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await kembalikanBagianSitus(user, formToObject(fd));
    segarkan(r.kunci);
    return { message: `${infoBagian(r.kunci).judul} dikembalikan ke teks awal.` };
  });
}

/**
 * Apakah pengunjung halaman publik sedang masuk sebagai pengurus. Dipakai kotak "Contoh isi" yang hanya
 * tampil bagi pengurus, tanpa membuat halaman publik menjadi dinamis.
 */
export async function aksiStatusPengurusSitus(): Promise<{ pengurus: boolean; bolehUbah: boolean }> {
  const user = await getSessionUser();
  if (!user) return { pengurus: false, bolehUbah: false };
  return { pengurus: canAccessPortal(user.roles, "pengurus"), bolehUbah: can(user, "situs.kelola") };
}
