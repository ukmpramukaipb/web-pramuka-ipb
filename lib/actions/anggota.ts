"use server";

/** Server Actions Modul Anggota (tugas 10). Validasi + otorisasi + audit ada di `lib/services/anggota`. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/services/action-state";
import * as svc from "@/lib/services/anggota";
import type { PratinjauImpor } from "@/lib/services/anggota/types";
import { formToObject, runAction } from "@/lib/services/run-action";

const BASE = "/pengurus/anggota";

function segarkan(id?: string) {
  revalidatePath(BASE, "layout");
  if (id) revalidatePath(`${BASE}/${id}`);
}

export async function aksiTambahAnggota(_: ActionState<{ id: string }>, fd: FormData): Promise<ActionState<{ id: string }>> {
  const state = await runAction(async (user) => {
    const rec = await svc.tambahAnggota(user, formToObject(fd));
    segarkan();
    return { message: `${rec.nama} ditambahkan ke buku induk.`, data: { id: rec.id } };
  });
  if (state.status === "success" && state.data) redirect(`${BASE}/${state.data.id}?baru=1`);
  return state;
}

export async function aksiUbahAnggota(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id") ?? "");
  const state = await runAction(async (user) => {
    await svc.ubahAnggota(user, formToObject(fd));
    segarkan(id);
    return { message: "Data anggota disimpan." };
  });
  if (state.status === "success") redirect(`${BASE}/${id}?disimpan=1`);
  return state;
}

/** "Lengkapi data diri" dari Profil Anggota; hanya rekaman milik pengguna yang login. */
export async function aksiPerbaruiDataDiri(_: ActionState<{ persen: number }>, fd: FormData): Promise<ActionState<{ persen: number }>> {
  return runAction(async (user) => {
    const r = await svc.perbaruiDataDiri(user, formToObject(fd));
    if (r.berubah.length === 0) return { message: "Tidak ada perubahan untuk disimpan.", data: { persen: r.kelengkapan.persen } };
    revalidatePath("/anggota", "layout");
    segarkan(user.anggotaId ?? undefined);
    if (user.anggotaId) revalidatePath(`/pembina/anggota/${user.anggotaId}`);
    const { terisi, total } = r.kelengkapan;
    return {
      message: terisi === total ? "Data diri tersimpan. Semua data penting sudah lengkap, terima kasih!" : `Data diri tersimpan. Sudah ${terisi} dari ${total} terisi.`,
      data: { persen: r.kelengkapan.persen },
    };
  });
}

export async function aksiUbahJenjang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await svc.ubahJenjang(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    return { message: "Jenjang diperbarui dan tercatat di riwayat jenjang." };
  });
}

export async function aksiSahkanButir(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await svc.sahkanButir(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    revalidatePath("/anggota/sku-skk");
    return { message: "Butir disahkan." };
  });
}

export async function aksiDaftarUlang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const p = await svc.catatDaftarUlang(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    revalidatePath("/anggota/profil");
    return { message: `Daftar ulang Periode ${p.nama} tercatat.` };
  });
}

export async function aksiAkhiriKeanggotaan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await svc.akhiriKeanggotaan(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    return { message: "Keanggotaan diakhiri; data dipindahkan ke daftar alumni." };
  });
}

export async function aksiTerbitkanSuratPeringatan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.terbitkanSuratPeringatan(user, formToObject(fd));
    segarkan(String(fd.get("anggotaId") ?? ""));
    return {
      message: r.rekomendasi
        ? `Surat peringatan ke-${r.nomorUrut} untuk ${r.nama} diterbitkan. Rekomendasi pemberhentian dikirim ke daftar Persetujuan Pembina.`
        : `Surat peringatan ke-${r.nomorUrut} untuk ${r.nama} diterbitkan.`,
    };
  });
}

export async function aksiPratinjauImpor(_: ActionState<PratinjauImpor>, fd: FormData): Promise<ActionState<PratinjauImpor>> {
  return runAction(async (user) => {
    const data = await svc.pratinjauImpor(user, formToObject(fd));
    return { message: `${data.valid.length} baris valid, ${new Set(data.errors.map((e) => e.baris)).size} baris bermasalah.`, data };
  });
}

export async function aksiSimpanImpor(_: ActionState<PratinjauImpor>, fd: FormData): Promise<ActionState<PratinjauImpor>> {
  return runAction(async (user) => {
    const r = await svc.simpanImpor(user, formToObject(fd));
    segarkan();
    return { message: `${r.disimpan} anggota disimpan ke buku induk${r.dilewati ? `; ${r.dilewati} baris bermasalah dilewati` : ""}.` };
  });
}
