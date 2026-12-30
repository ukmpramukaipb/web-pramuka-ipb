"use server";

/** Server Actions Modul Kegiatan (tugas 13.1, 13.2, 13.4). Validasi + otorisasi + audit ada di `lib/services/kegiatan`. */
import { revalidatePath } from "next/cache";
import * as kegiatan from "@/lib/services/kegiatan";
import type { ActionState } from "@/lib/services/action-state";
import { formToObject, runAction } from "@/lib/services/run-action";
import { berkasDariForm } from "@/lib/services/unggah";

function segarkan() {
  revalidatePath("/pengurus/program", "layout");
  revalidatePath("/anggota/tugas");
  revalidatePath("/pembina/kegiatan");
  revalidatePath("/pembina/program");
}

export async function aksiBuatProgram(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await kegiatan.buatProgram(user, formToObject(fd));
    segarkan();
    return { message: "Program Kerja disimpan." };
  });
}

export async function aksiUbahProgram(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await kegiatan.ubahProgram(user, formToObject(fd));
    segarkan();
    return { message: "Program Kerja diperbarui." };
  });
}

export async function aksiSahkanProgram(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await kegiatan.sahkanProgram(user, formToObject(fd));
    segarkan();
    return { message: "Program Kerja disahkan dan isiannya dikunci." };
  });
}

export async function aksiBuatKegiatan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const k = await kegiatan.buatKegiatan(user, formToObject(fd));
    segarkan();
    return { message: `Kegiatan "${k.nama}" dibuat bersama susunan Reka Kerja.` };
  });
}

export async function aksiUbahStatusKegiatan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await kegiatan.ubahStatusKegiatan(user, formToObject(fd));
    segarkan();
    return { message: r.tugasDibuat > 0 ? `Status diubah menjadi ${r.status}. ${r.tugasDibuat} tugas pasca-kegiatan dibuat untuk Ketua Reka Kerja.` : `Status kegiatan diubah menjadi ${r.status}.` };
  });
}

export async function aksiTambahLaporan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await kegiatan.tambahLaporan(user, formToObject(fd), await berkasDariForm(fd, "foto", "bukti", user));
    segarkan();
    return { message: "Laporan perkembangan ditambahkan ke linimasa kegiatan." };
  });
}

export async function aksiTambahDelegasi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await kegiatan.tambahDelegasi(user, formToObject(fd));
    segarkan();
    return { message: "Delegasi Racana ditunjuk dan tugas Unggah LPJ Delegasi dibuat." };
  });
}
