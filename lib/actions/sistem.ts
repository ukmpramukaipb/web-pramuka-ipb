"use server";

/** Server Actions halaman Status Sistem. Otorisasi + validasi + audit ada di `lib/services/sistem`. */
import { revalidatePath } from "next/cache";
import { emailBelumDiatur } from "@/lib/notif/outbox";
import type { ActionState } from "@/lib/services/action-state";
import { kirimEmailUji, kirimUlangEmailGagal } from "@/lib/services/sistem";
import { runAction } from "@/lib/services/run-action";

const STATUS = "/pengurus/admin/status";

export type HasilEmailUji = { ok: boolean; belumDiatur: boolean };

export async function aksiKirimEmailUji(_: ActionState<HasilEmailUji>, __: FormData): Promise<ActionState<HasilEmailUji>> {
  void __;
  return runAction<HasilEmailUji>(async (user) => {
    const hasil = await kirimEmailUji(user);
    revalidatePath(STATUS);
    if (hasil.ok) return { message: `Email uji dikirim ke ${hasil.ke}. Periksa kotak masuk dan folder Spam dalam beberapa menit.`, data: { ok: true, belumDiatur: false } };
    if (emailBelumDiatur(hasil.pesan)) {
      return { message: "Email uji tidak dikirim karena email belum diatur. Isi RESEND_API_KEY dan EMAIL_FROM di Vercel, lalu deploy ulang.", data: { ok: false, belumDiatur: true } };
    }
    return { message: `Email uji gagal dikirim: ${hasil.pesan}`, data: { ok: false, belumDiatur: false } };
  });
}

export async function aksiKirimUlangEmail(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const ids = fd.getAll("id").filter((v): v is string => typeof v === "string");
    const r = await kirimUlangEmailGagal(user, { ids });
    revalidatePath(STATUS);
    if (r.diantrekan === 0) return { message: "Email tersebut sudah tidak berstatus gagal. Muat ulang halaman." };
    const sisa = r.dijadwalkanUlang + r.ditunda;
    return {
      message: `${r.terkirim} dari ${r.diantrekan} email terkirim.${sisa ? ` ${sisa} dicoba lagi otomatis pada putaran berikutnya.` : ""}${r.gagal ? ` ${r.gagal} masih gagal.` : ""}`,
    };
  });
}
