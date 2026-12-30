"use server";

/** Server Actions Modul Inventaris (tugas 19.3). Validasi, otorisasi, transaksi, dan audit ada di `lib/services/inventaris`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as inv from "@/lib/services/inventaris";
import { formToObject, runAction } from "@/lib/services/run-action";
import { berkasDariForm } from "@/lib/services/unggah";


function segarkan() {
  revalidatePath("/pengurus/sekretariat/inventaris");
  revalidatePath("/pengurus/sekretariat/peminjaman");
  revalidatePath("/anggota/inventaris");
}

export async function aksiTambahBarang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const b = await inv.tambahBarang(user, formToObject(fd), await berkasDariForm(fd, "foto", "inventaris", user));
    segarkan();
    return { message: `${b.nama} ditambahkan ke inventaris.` };
  });
}

export async function aksiUbahBarang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await inv.ubahBarang(user, formToObject(fd), await berkasDariForm(fd, "foto", "inventaris", user));
    segarkan();
    return { message: "Data barang diperbarui." };
  });
}

export async function aksiAjukanPinjam(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await inv.ajukanPeminjaman(user, formToObject(fd));
    segarkan();
    return { message: `Pengajuan pinjam ${r.barang.nama} terkirim. Sekretaris akan memutuskan.` };
  });
}

export async function aksiPutuskanPinjam(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await inv.putuskanPeminjaman(user, formToObject(fd));
    segarkan();
    return { message: r.status === "Dipinjam" ? `Peminjaman ${r.barang.nama} disetujui.` : `Peminjaman ${r.barang.nama} ditolak dan stok dilepas.` };
  });
}

export async function aksiKembalikanBarang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await inv.kembalikanBarang(user, formToObject(fd));
    segarkan();
    return { message: r.terlambat > 0 ? `${r.barang.nama} dikembalikan, terlambat ${r.terlambat} hari.` : `${r.barang.nama} dikembalikan dan stok tersedia lagi.` };
  });
}
