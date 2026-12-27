"use server";

/** Server Actions pendaftaran Tamu Racana (tugas 20.2). Validasi dan aturan bisnis ada di `lib/services/anggota/pendaftaran`. */
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import type { ActionState } from "@/lib/services/action-state";
import * as svc from "@/lib/services/anggota/pendaftaran";
import { formToObject, runAction, runPublicAction } from "@/lib/services/run-action";

async function alamatIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "tak-dikenal";
}

/** Aksi publik: tanpa sesi. */
export async function aksiDaftarTamu(_: ActionState<{ nama: string; email: string; emailTerkirim: boolean }>, fd: FormData): Promise<ActionState<{ nama: string; email: string; emailTerkirim: boolean }>> {
  return runPublicAction(async () => {
    const r = await svc.daftarTamu(formToObject(fd), { ip: await alamatIp() });
    revalidatePath("/pengurus/anggota/pendaftar");
    return { message: "Pendaftaran diterima.", data: r };
  });
}

export async function aksiLantikTamu(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.catatPelantikanTamu(user, formToObject(fd));
    revalidatePath("/pengurus/anggota", "layout");
    if (r.demo) return { message: `${r.nama} dilantik sebagai Tamu Racana dan akunnya tercatat. Mode demo tidak mengirim email undangan.` };
    return {
      message: r.undanganTerkirim
        ? `${r.nama} dilantik sebagai Tamu Racana. Undangan untuk membuat kata sandi dikirim ke ${r.email}.`
        : `${r.nama} dilantik dan akunnya dibuat, tetapi email undangan gagal${r.galatUndangan ? `: ${r.galatUndangan}` : "."} Minta Admin Sistem membuka Pengguna & Peran, menekan Kelola pada nama ${r.nama}, lalu Kirim ulang undangan.`,
    };
  });
}

export async function aksiAturPendaftaran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await svc.aturPendaftaran(user, formToObject(fd));
    revalidatePath("/pengurus", "layout");
    revalidatePath("/daftar");
    revalidatePath("/kontak");
    const jadwal = r.jadwalDihapus ? " Jadwal otomatis ikut dihapus." : "";
    return { message: r.dibuka ? `Pendaftaran dibuka. Formulir tampil di halaman Daftar.${jadwal}` : `Pendaftaran ditutup. Pengunjung melihat informasi penutupan.${jadwal}` };
  });
}
