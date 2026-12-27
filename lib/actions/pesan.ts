"use server";

/** Server Actions Modul_Pesan (tugas 17.4). Validasi + otorisasi + audit ada di `lib/services/pesan`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as svc from "@/lib/services/pesan";
import { formToObject, runAction } from "@/lib/services/run-action";

function segarkan() {
  for (const portal of ["anggota", "pengurus", "pembina"]) revalidatePath(`/${portal}/pesan`);
}

export async function aksiKirimPesan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.kirimPesan(user, formToObject(fd));
    segarkan();
    return { message: r.jumlah > 1 ? `Pesan terkirim sebagai ${r.jumlah} percakapan terpisah. Setiap penerima juga mendapat email.` : "Pesan terkirim. Penerima mendapat notifikasi dan email." };
  });
}

export async function aksiBalasPesan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await svc.balasPesan(user, formToObject(fd));
    segarkan();
    return { message: "Balasan terkirim." };
  });
}
