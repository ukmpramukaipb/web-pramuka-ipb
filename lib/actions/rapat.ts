"use server";

/** Server Actions Modul Rapat & Presensi (tugas 11). Validasi + otorisasi + audit ada di `lib/services/rapat`. */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/lib/services/action-state";
import * as rapat from "@/lib/services/rapat";
import * as presensi from "@/lib/services/rapat/presensi";
import * as risalah from "@/lib/services/rapat/risalah";
import { formToObject, runAction } from "@/lib/services/run-action";
import { berkasDariForm } from "@/lib/services/unggah";

const BASE = "/pengurus/rapat";

function segarkan(id?: string) {
  revalidatePath(BASE, "layout");
  revalidatePath("/anggota/kalender", "layout");
  revalidatePath("/anggota/presensi", "layout");
  if (id) revalidatePath(`${BASE}/${id}`);
}

export async function aksiBuatRapat(_: ActionState<{ id: string }>, fd: FormData): Promise<ActionState<{ id: string }>> {
  const state = await runAction(async (user) => {
    const r = await rapat.buatRapat(user, formToObject(fd));
    segarkan();
    return { message: `Rapat dijadwalkan. ${r.jumlahPeserta} peserta wajib diundang.`, data: { id: r.rapat.id } };
  });
  if (state.status === "success" && state.data) redirect(`${BASE}/${state.data.id}?baru=1`);
  return state;
}

export async function aksiUbahRapat(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = String(fd.get("id") ?? "");
  const state = await runAction(async (user) => {
    await rapat.ubahRapat(user, formToObject(fd));
    segarkan(id);
    return { message: "Rapat diperbarui dan peserta diberi tahu." };
  });
  if (state.status === "success") redirect(`${BASE}/${id}?disimpan=1`);
  return state;
}

export async function aksiBatalkanRapat(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await rapat.batalkanRapat(user, formToObject(fd));
    segarkan(String(fd.get("id") ?? ""));
    return { message: "Rapat dibatalkan dan peserta diberi tahu." };
  });
}

export async function aksiBukaSesi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await rapat.bukaSesi(user, formToObject(fd));
    segarkan(String(fd.get("rapatId") ?? ""));
    return { message: "Sesi presensi dibuka." };
  });
}

export async function aksiTutupSesi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await rapat.tutupSesi(user, formToObject(fd));
    segarkan(String(fd.get("rapatId") ?? ""));
    return { message: r.alpa > 0 ? `Sesi ditutup. ${r.alpa} peserta tanpa keterangan dicatat Alpa.` : "Sesi ditutup. Semua peserta sudah memiliki status." };
  });
}

export async function aksiKoreksiPresensi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await presensi.koreksiPresensi(user, formToObject(fd));
    segarkan(String(fd.get("rapatId") ?? ""));
    return { message: "Status presensi dikoreksi dan dicatat di Log Audit." };
  });
}

export async function aksiAjukanIzin(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const rec = await presensi.ajukanIzin(user, formToObject(fd), await berkasDariForm(fd, "bukti", "bukti", user));
    segarkan();
    return {
      message: rec.status === "Terlambat_diajukan" ? "Izin tercatat sebagai terlambat diajukan; penyelenggara akan memutuskannya manual." : "Pengajuan izin terkirim. Penyelenggara akan memutuskannya.",
    };
  });
}

export async function aksiPutuskanIzin(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await presensi.putuskanIzin(user, formToObject(fd));
    segarkan();
    return { message: fd.get("keputusan") === "setujui" ? "Izin disetujui; status presensi dicatat." : "Izin ditolak dan anggota diberi tahu." };
  });
}

export async function aksiSimpanRisalah(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    // Berkas notulensi (File atau tiket unggah langsung) diteruskan terpisah dari isian teks.
    const r = await risalah.simpanRisalah(user, formToObject(fd), await berkasDariForm(fd, "lampiran", "notulensi", user));
    segarkan(String(fd.get("rapatId") ?? ""));
    revalidatePath(`${BASE}/risalah`);
    const bagian = [r.barusajaTerbit ? "Risalah diterbitkan; peserta diberi tahu." : r.diterbitkan ? `Perubahan disimpan sebagai versi ${r.versi}.` : "Draf risalah disimpan."];
    if (r.lampiran === "baru") bagian.push("Lampiran notulensi tersimpan.");
    if (r.lampiran === "dihapus") bagian.push("Lampiran notulensi dihapus.");
    if (r.tugasDibuat > 0) bagian.push(`${r.tugasDibuat} tugas tindak lanjut dibuat.`);
    return { message: bagian.join(" ") };
  });
}
