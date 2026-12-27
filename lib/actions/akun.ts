"use server";

/** Server Actions akun Anggota (detail Anggota dan pembuatan massal) dan jadwal pendaftaran. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import { buatAkunAnggota, buatAkunMassal, type HasilMassal } from "@/lib/services/anggota/akun";
import { aturJadwalPendaftaran } from "@/lib/services/anggota/pendaftaran";
import { formToObject, runAction } from "@/lib/services/run-action";

const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const tgl = (d: string) => fmt.format(new Date(`${d}T00:00:00Z`));

function segarkan() {
  revalidatePath("/pengurus/anggota", "layout");
  revalidatePath("/pengurus/admin");
}

export async function aksiBuatAkunAnggota(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await buatAkunAnggota(user, formToObject(fd));
    segarkan();
    if (r.jenis === "ditautkan") return { message: `Akun ${r.email} yang sudah ada kini tertaut ke ${r.nama}.` };
    if (r.jalur === "demo") return { message: `Akun ${r.nama} tercatat dengan Peran Anggota. Mode demo tidak mengirim email.` };
    if (r.galat) return { message: `Akun ${r.nama} dibuat, tetapi email undangan gagal: ${r.galat} Admin Sistem bisa mengirim ulang dari Pengguna & Peran: Kelola, lalu Kirim ulang undangan.` };
    return { message: `Akun ${r.nama} dibuat. Undangan untuk membuat kata sandi dikirim ke ${r.email}.` };
  });
}

export async function aksiBuatAkunMassal(_: ActionState<HasilMassal>, fd: FormData): Promise<ActionState<HasilMassal>> {
  return runAction(async (user) => {
    const r = await buatAkunMassal(user, formToObject(fd));
    segarkan();
    const bagian = [
      r.dibuat.length ? `${r.dibuat.length} akun dibuat` : null,
      r.ditautkan.length ? `${r.ditautkan.length} akun lama ditautkan` : null,
      r.emailGagal.length ? `${r.emailGagal.length} akun dibuat tetapi emailnya gagal` : null,
      r.dilewati.length ? `${r.dilewati.length} dilewati` : null,
      r.belumDiproses.length ? `${r.belumDiproses.length} belum diproses` : null,
    ].filter(Boolean);
    return { message: bagian.length ? `${bagian.join(", ")}.` : "Tidak ada akun yang dibuat.", data: r };
  });
}

export async function aksiAturJadwalPendaftaran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await aturJadwalPendaftaran(user, formToObject(fd));
    revalidatePath("/pengurus", "layout");
    revalidatePath("/daftar");
    revalidatePath("/");
    const { buka, tutup } = r.jadwal;
    if (!buka && !tutup) return { message: "Jadwal otomatis dihapus. Pendaftaran mengikuti tombol Buka/Tutup." };
    const kalimat = [buka ? `dibuka otomatis mulai ${tgl(buka)}` : null, tutup ? `ditutup setelah ${tgl(tutup)}` : null].filter(Boolean).join(" dan ");
    return { message: `Jadwal disimpan: pendaftaran ${kalimat}. Saat ini pendaftaran ${r.dibukaSekarang ? "dibuka" : "ditutup"}.` };
  });
}
