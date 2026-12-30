"use server";

/** Server Actions Modul Dokumen dan Surat (tugas 19.1–19.2). Validasi, otorisasi, transaksi, dan audit ada di `lib/services/dokumen`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as dokumen from "@/lib/services/dokumen";
import { formToObject, runAction } from "@/lib/services/run-action";
import { berkasDariForm } from "@/lib/services/unggah";


function segarkan() {
  revalidatePath("/pengurus/dokumen");
  revalidatePath("/pengurus/sekretariat");
  revalidatePath("/anggota/dokumen");
  revalidatePath("/pembina/dokumen");
  revalidatePath("/anggota/tugas");
  revalidatePath("/pengurus/program", "layout");
}

export async function aksiUnggahDokumen(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await dokumen.unggahDokumen(user, formToObject(fd), await berkasDariForm(fd, "berkas", "dokumen", user));
    segarkan();
    return { message: `Dokumen “${r.judul}” diarsipkan.` };
  });
}

export async function aksiUnggahLpj(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await dokumen.unggahLpj(user, formToObject(fd), await berkasDariForm(fd, "berkas", "dokumen", user));
    segarkan();
    return { message: "LPJ diunggah dan diarsipkan. Tugas menunggu verifikasi Sekretaris." };
  });
}

export async function aksiBuatSuratKeluar(_: ActionState<{ nomor: string }>, fd: FormData): Promise<ActionState<{ nomor: string }>> {
  return runAction(async (user) => {
    const r = await dokumen.buatSuratKeluar(user, formToObject(fd), await berkasDariForm(fd, "berkas", "dokumen", user));
    segarkan();
    return { message: `Surat Keluar dibuat dengan nomor ${r.nomorSurat}.`, data: { nomor: r.nomorSurat ?? "" } };
  });
}

export async function aksiCatatSuratMasuk(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await dokumen.catatSuratMasuk(user, formToObject(fd), await berkasDariForm(fd, "berkas", "dokumen", user));
    segarkan();
    return { message: "Surat Masuk dicatat." };
  });
}

export async function aksiLampirkanBerkasSurat(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await dokumen.lampirkanBerkasSurat(user, formToObject(fd), await berkasDariForm(fd, "berkas", "dokumen", user));
    segarkan();
    return { message: "Berkas surat dilampirkan." };
  });
}
