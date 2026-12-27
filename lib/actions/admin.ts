"use server";

/** Server Actions Admin Sistem (tugas 9.1). Validasi + otorisasi + audit ada di `lib/services/organisasi`. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as org from "@/lib/services/organisasi";
import { formToObject, runAction } from "@/lib/services/run-action";
import { ROLE_LABELS } from "@/lib/authz/roles";

const ADMIN = "/pengurus/admin";

/** Pesan hasil pembuatan akun, sama untuk semua cara membuat akun. */
function pesanAkunBaru(r: { nama: string; email: string; anggota: boolean; jenis: "dibuat" | "ditautkan"; terkirim: boolean; galat: string | null; demo: boolean }): string {
  if (r.jenis === "ditautkan") return `Akun ${r.email} yang sudah ada kini tertaut ke data ${r.nama} dan mendapat Peran Anggota.`;
  const peran = r.anggota ? " dan mendapat Peran Anggota" : ". Beri Peran lewat tombol Beri Peran";
  if (r.demo) return `Akun ${r.nama} tercatat${peran}. Mode demo tidak mengirim email, jadi akun ini tidak bisa dipakai masuk.`;
  if (r.galat) return `Akun ${r.nama} dibuat${peran}, tetapi email undangan gagal: ${r.galat} Coba lagi nanti: tekan Kelola pada nama ${r.nama}, lalu Kirim ulang undangan.`;
  return `Akun ${r.nama} dibuat${peran}. Undangan untuk membuat kata sandi dikirim ke ${r.email}.`;
}

export async function aksiTambahPengguna(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await org.tambahPengguna(user, formToObject(fd));
    revalidatePath(ADMIN);
    revalidatePath("/pengurus/anggota", "layout");
    return { message: pesanAkunBaru(r) };
  });
}

/** Formulir lama (akun tanpa data Anggota). */
export async function aksiBuatAkun(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const akun = await org.buatAkun(user, formToObject(fd));
    revalidatePath(ADMIN);
    return { message: pesanAkunBaru({ ...akun, anggota: false, jenis: "dibuat" }) };
  });
}

export async function aksiKirimUlangUndangan(_: ActionState<{ tautanDemo?: string }>, fd: FormData): Promise<ActionState<{ tautanDemo?: string }>> {
  return runAction(async (user) => {
    const r = await org.kirimUlangUndanganAkun(user, formToObject(fd));
    if (r.jalur === "demo") return { message: `Mode demo: email undangan untuk ${r.nama} tidak dikirim. Isinya tercatat di log server.` };
    return {
      message: r.menjadiAturUlang
        ? `${r.nama} sudah pernah membuat kata sandi, jadi yang dikirim ke ${r.email} adalah tautan atur ulang sandi.`
        : `Undangan dikirim ulang ke ${r.email}. Minta ${r.nama} memeriksa kotak masuk dan folder spam.`,
    };
  });
}

export async function aksiKirimAturUlangSandi(_: ActionState<{ tautanDemo?: string }>, fd: FormData): Promise<ActionState<{ tautanDemo?: string }>> {
  return runAction(async (user) => {
    const r = await org.kirimAturUlangSandi(user, formToObject(fd));
    if (r.jalur === "demo") {
      return r.tautanDemo
        ? { message: `Mode demo: email tidak dikirim. Tautan atur ulang untuk ${r.nama} ditampilkan di bawah.`, data: { tautanDemo: r.tautanDemo } }
        : { message: `Mode demo: ${r.nama} bukan akun demo, jadi tautan atur ulang tidak bisa dibuat.` };
    }
    return { message: `Tautan atur ulang sandi dikirim ke ${r.email}. Tautan berlaku 60 menit.` };
  });
}

export async function aksiUbahStatusAkun(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const akun = await org.ubahStatusAkun(user, formToObject(fd));
    revalidatePath(ADMIN);
    return { message: akun.status === "aktif" ? `Akun ${akun.nama} diaktifkan.` : `Akun ${akun.nama} dinonaktifkan. Ia tidak bisa masuk sampai diaktifkan lagi.` };
  });
}

export async function aksiBeriPeran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await org.beriPeran(user, formToObject(fd));
    revalidatePath(ADMIN, "layout");
    revalidatePath("/tentang/struktur");
    const dasar = `Peran ${ROLE_LABELS[r.peran.role]} diberikan. Berlaku pada halaman berikutnya yang dibuka orang tersebut.`;
    if (r.menggantikan) return { message: `${dasar} ${r.menggantikan} tidak lagi menjadi kepala bidang ini.` };
    if (r.tanpaBukuInduk) return { message: `${dasar} Akun ini belum tertaut ke buku induk, jadi nama kepala di halaman Bidang belum berubah.` };
    return { message: dasar };
  });
}

export async function aksiCabutPeran(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await org.cabutPeran(user, formToObject(fd));
    revalidatePath(ADMIN, "layout");
    revalidatePath("/tentang/struktur");
    return { message: "Peran dicabut. Hak akses berubah pada halaman berikutnya yang dibuka orang tersebut." };
  });
}

export async function aksiBuatPeriode(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await org.buatPeriode(user, formToObject(fd));
    revalidatePath("/pengurus", "layout");
    revalidatePath("/tentang/struktur");
    return { message: `Periode ${r.periode.nama} aktif. ${r.peranDiakhiri} Peran kepengurusan diakhiri, ${r.bidangDisalin} Bidang disalin, dan daftar ulang Anggota dibuka.` };
  });
}

export async function aksiTambahBidang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const b = await org.tambahBidang(user, formToObject(fd));
    revalidatePath(`${ADMIN}/bidang`);
    revalidatePath(ADMIN);
    revalidatePath("/tentang/struktur");
    return { message: b.kepalaTanpaAkun ? `Bidang ${b.nama} ditambahkan. Kepalanya belum punya akun, jadi hak Kepala Bidang belum diberikan.` : `Bidang ${b.nama} ditambahkan.` };
  });
}

export async function aksiUbahBidang(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await org.ubahBidang(user, formToObject(fd));
    revalidatePath(`${ADMIN}/bidang`);
    revalidatePath(ADMIN);
    revalidatePath("/tentang/struktur");
    if (r.baruTanpaAkun) return { message: "Bidang diperbarui. Kepala barunya belum punya akun, jadi hak Kepala Bidang belum diberikan. Buatkan akunnya dari detail Anggota." };
    if (r.peranDiberikan) return { message: `Bidang diperbarui. Hak Kepala Bidang ikut diberikan${r.lamaNama ? ` dan dicabut dari ${r.lamaNama}` : ""}.` };
    return { message: "Bidang diperbarui." };
  });
}

export async function aksiSimpanKeaktifan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await org.simpanPengaturanKeaktifan(user, formToObject(fd));
    revalidatePath(`${ADMIN}/pengaturan`);
    revalidatePath("/pengurus/kinerja", "layout");
    revalidatePath("/anggota/keaktifan");
    return { message: "Ambang, Jendela Penilaian, dan bobot keaktifan disimpan. Skor Keaktifan seluruh Anggota sudah dihitung ulang." };
  });
}

export async function aksiSimpanNomorSurat(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await org.simpanFormatNomorSurat(user, formToObject(fd));
    revalidatePath(`${ADMIN}/nomor-surat`);
    return { message: "Format nomor surat disimpan. Surat Keluar berikutnya memakai format ini." };
  });
}

export async function aksiSimpanMediaSosial(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    await org.simpanMediaSosial(user, formToObject(fd));
    revalidatePath(`${ADMIN}/media-sosial`);
    revalidatePath("/", "layout");
    return { message: "Tautan media sosial dan email publik disimpan." };
  });
}
