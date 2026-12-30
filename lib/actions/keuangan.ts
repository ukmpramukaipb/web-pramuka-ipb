"use server";

/** Server Actions Modul Keuangan (tugas 15). Validasi + otorisasi + audit ada di `lib/services/keuangan`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as keu from "@/lib/services/keuangan";
import { formToObject, runAction } from "@/lib/services/run-action";
import { berkasDariForm } from "@/lib/services/unggah";


function segarkan(...tambahan: string[]) {
  revalidatePath("/pengurus/keuangan", "layout");
  // Transparansi harus menampilkan data terbaru ≤ 1 menit setelah Bendahara menyimpan (Req 20.6).
  revalidatePath("/anggota/transparansi");
  revalidatePath("/anggota/iuran");
  revalidatePath("/anggota/pengajuan-dana");
  for (const p of tambahan) revalidatePath(p);
}

export async function aksiCatatTransaksi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const rec = await keu.catatTransaksi(user, formToObject(fd), await berkasDariForm(fd, "bukti", "bukti", user));
    segarkan();
    return { message: rec.buktiStatus === "belum" ? "Transaksi disimpan dengan status Bukti belum lengkap. Lampirkan bukti dari daftar tunggakan." : "Transaksi disimpan." };
  });
}

export async function aksiUbahTransaksi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.ubahTransaksi(user, formToObject(fd));
    segarkan();
    return { message: "Transaksi diperbarui. Nilai sebelum dan sesudah tercatat di Log Audit." };
  });
}

export async function aksiBatalkanTransaksi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.batalkanTransaksi(user, formToObject(fd));
    segarkan();
    return { message: "Transaksi dibatalkan dan saldo dihitung ulang." };
  });
}

export async function aksiLampirkanBukti(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.lampirkanBukti(user, formToObject(fd), await berkasDariForm(fd, "bukti", "bukti", user));
    segarkan();
    return { message: "Bukti dilampirkan." };
  });
}

export async function aksiTetapkanAnggaran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.tetapkanAnggaran(user, formToObject(fd));
    segarkan();
    return { message: "Anggaran kegiatan disimpan." };
  });
}

export async function aksiAjukanDana(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.ajukanDana(user, formToObject(fd));
    segarkan();
    return { message: "Pengajuan dana dikirim. Bendahara dan Ketua DR sudah diberi tahu." };
  });
}

export async function aksiPutusPengajuan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await keu.putusPengajuan(user, formToObject(fd));
    segarkan();
    return { message: r.status === "Ditolak" ? "Pengajuan ditolak dan pengaju diberi tahu." : r.status === "Disetujui" ? "Persetujuan lengkap. Bendahara dapat mencairkan dana." : "Persetujuan Anda tercatat. Menunggu persetujuan pihak lain." };
  });
}

export async function aksiCairkanPengajuan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.cairkanPengajuan(user, formToObject(fd), await berkasDariForm(fd, "bukti", "bukti", user));
    segarkan();
    return { message: "Dana dicairkan dan dicatat sebagai Pengeluaran tertaut." };
  });
}

export async function aksiTetapkanNominalIuran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.tetapkanNominalIuran(user, formToObject(fd));
    segarkan();
    return { message: "Nominal iuran bulanan disimpan. Berlaku untuk tagihan berikutnya." };
  });
}

export async function aksiCatatBayarIuran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.catatBayarIuran(user, formToObject(fd));
    segarkan();
    return { message: "Pembayaran iuran dicatat: tagihan Lunas dan Pemasukan Kas Induk dibuat." };
  });
}

export async function aksiVerifikasiIuran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await keu.verifikasiIuran(user, formToObject(fd));
    segarkan();
    return { message: r.status === "Lunas" ? "Bukti diterima: iuran Lunas dan Pemasukan dicatat." : "Bukti ditolak dan Anggota diberi tahu." };
  });
}

export async function aksiUnggahBuktiIuran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await keu.unggahBuktiIuran(user, formToObject(fd), await berkasDariForm(fd, "bukti", "bukti", user));
    segarkan();
    return { message: "Bukti terkirim. Bendahara akan memverifikasi." };
  });
}
