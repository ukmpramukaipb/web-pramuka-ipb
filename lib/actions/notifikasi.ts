"use server";

/** Server Actions pusat notifikasi dan preferensi (tugas 8.2). */
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/authz/session";
import type { NotifikasiView } from "@/lib/notif/types";
import type { ActionState } from "@/lib/services/action-state";
import { bukaNotifikasi, notifikasiSaya, simpanPreferensiSaya, tandaiSemuaNotifikasi } from "@/lib/services/notifikasi";
import { formToObject, runAction } from "@/lib/services/run-action";

/** Muat ulang daftar (polling mode demo / pemicu Realtime). */
export async function ambilNotifikasi(): Promise<{ items: NotifikasiView[]; belumDibaca: number } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  try {
    return await notifikasiSaya(user);
  } catch {
    return null;
  }
}

export async function aksiBukaNotifikasi(id: string): Promise<ActionState<{ tautan: string | null }>> {
  return runAction(async (user) => ({ message: "Dibaca", data: { tautan: await bukaNotifikasi(user, { id }) } }));
}

export async function aksiTandaiSemua(): Promise<ActionState> {
  return runAction(async (user) => {
    const n = await tandaiSemuaNotifikasi(user);
    return { message: n > 0 ? `${n} notifikasi ditandai dibaca.` : "Semua notifikasi sudah dibaca." };
  });
}

export async function aksiSimpanPreferensi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await simpanPreferensiSaya(user, formToObject(fd));
    revalidatePath("/anggota/profil");
    return { message: "Preferensi notifikasi email disimpan." };
  });
}
