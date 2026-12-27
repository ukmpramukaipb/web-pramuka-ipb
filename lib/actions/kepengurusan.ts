"use server";

/** Server Actions wizard Ganti Kepengurusan. Aturan bisnis ada di `lib/services/organisasi/kepengurusan`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as svc from "@/lib/services/organisasi/kepengurusan";
import type { Perubahan } from "@/lib/services/organisasi/rencana";
import { formToObject, runAction } from "@/lib/services/run-action";

const HALAMAN = "/pengurus/admin/ganti-kepengurusan";
const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const tgl = (d: string) => fmt.format(new Date(`${d}T00:00:00Z`));

export async function aksiSimpanDrafKepengurusan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await svc.simpanDrafKepengurusan(user, formToObject(fd));
    revalidatePath(HALAMAN);
    return { message: "Draf disimpan. Anda bisa melanjutkannya kapan saja dari halaman ini." };
  });
}

export async function aksiTinjauKepengurusan(_: ActionState<Perubahan>, fd: FormData): Promise<ActionState<Perubahan>> {
  return runAction(async (user) => {
    const p = await svc.tinjauKepengurusan(user, formToObject(fd));
    return { message: "", data: p };
  });
}

export async function aksiJadwalkanKepengurusan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.jadwalkanKepengurusan(user, formToObject(fd));
    revalidatePath(HALAMAN);
    return { message: `Pergantian dijadwalkan. Kepengurusan ${r.periode.nama} aktif otomatis pada ${tgl(r.periode.mulai)} pukul 06.00 WIB.` };
  });
}

export async function aksiAktifkanKepengurusan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.aktifkanKepengurusan(user, formToObject(fd));
    revalidatePath("/pengurus", "layout");
    revalidatePath("/tentang/struktur");
    revalidatePath("/", "layout");
    return { message: `Kepengurusan ${r.periode.nama} sudah aktif. ${r.peranDiberikan} Peran diberikan dan ${r.peranDiakhiri} Peran lama diakhiri.` };
  });
}

export async function aksiBatalkanJadwalKepengurusan(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async (user) => {
    await svc.batalkanJadwalKepengurusan(user);
    revalidatePath(HALAMAN);
    return { message: "Jadwal dibatalkan. Rencana disimpan sebagai draf dan tidak akan dijalankan otomatis." };
  });
}

export async function aksiHapusRencanaKepengurusan(_: ActionState, fd: FormData): Promise<ActionState> {
  void fd;
  return runAction(async (user) => {
    await svc.hapusRencanaKepengurusan(user);
    revalidatePath(HALAMAN);
    return { message: "Draf dibuang. Anda bisa mulai dari awal." };
  });
}
