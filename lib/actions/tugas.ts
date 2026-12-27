"use server";

/** Server Actions Tugas (tugas 13.3). Validasi + otorisasi + audit ada di `lib/services/tugas`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import { formToObject, runAction } from "@/lib/services/run-action";
import * as tugas from "@/lib/services/tugas";

function segarkan() {
  revalidatePath("/pengurus/program", "layout");
  revalidatePath("/anggota/tugas");
  revalidatePath("/anggota/keaktifan");
}

export async function aksiBuatTugas(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await tugas.buatTugas(user, formToObject(fd));
    segarkan();
    return { message: "Tugas dibuat dan penerima diberi tahu." };
  });
}

export async function aksiUbahTugas(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await tugas.ubahTugas(user, formToObject(fd));
    segarkan();
    return { message: "Tugas diperbarui dan penerima diberi tahu." };
  });
}

export async function aksiTandaiSelesai(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await tugas.tandaiSelesai(user, formToObject(fd));
    segarkan();
    return { message: "Tugas ditandai selesai. Pemberi tugas akan memverifikasi." };
  });
}

export async function aksiVerifikasiTugas(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await tugas.verifikasiTugas(user, formToObject(fd));
    segarkan();
    return { message: "Tugas diverifikasi dan penerima diberi tahu." };
  });
}

export async function aksiNilaiTugas(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await tugas.nilaiTugas(user, formToObject(fd));
    segarkan();
    return { message: "Penilaian kualitas disimpan." };
  });
}
