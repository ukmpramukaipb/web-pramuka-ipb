"use server";

/** Server Actions Pembinaan dan Persetujuan Pembina (tugas 17.3, 17.4). Aturan ada di `lib/services/pembinaan`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as svc from "@/lib/services/pembinaan";
import { formToObject, runAction } from "@/lib/services/run-action";

function segarkan(anggotaId?: string) {
  revalidatePath("/pembina", "layout");
  revalidatePath("/pengurus/kinerja", "layout");
  revalidatePath("/pengurus");
  if (anggotaId) revalidatePath(`/pembina/anggota/${anggotaId}`);
}

export async function aksiCatatTindakLanjut(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.catatTindakLanjut(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    return { message: `Tindak lanjut pembinaan untuk ${r.nama} tersimpan.` };
  });
}

export async function aksiJadwalkanPertemuan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.jadwalkanPertemuan(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    revalidatePath("/pengurus/rapat");
    return { message: r.diundang ? `Pertemuan dengan ${r.nama} dijadwalkan dan undangan terkirim.` : `Pertemuan dengan ${r.nama} dijadwalkan. ${r.nama} belum memiliki akun, sehingga undangan perlu disampaikan langsung.` };
  });
}

export async function aksiPutuskanPersetujuan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.putuskanPersetujuan(user, formToObject(fd));
    segarkan();
    return { message: `Keputusan tercatat: pengajuan untuk ${r.nama} ${r.status === "Disetujui" ? "disetujui" : "ditolak"}.` };
  });
}
