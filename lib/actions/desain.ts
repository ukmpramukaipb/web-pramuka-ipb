"use server";

/** Server Actions Modul Request Desain dan Konten (tugas 18). Validasi, otorisasi, transisi, dan audit ada di service. */
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/services/action-state";
import * as desain from "@/lib/services/desain";
import * as konten from "@/lib/services/desain/konten";
import { formToObject, runAction } from "@/lib/services/run-action";
import { banyakBerkasDariForm, berkasDariForm } from "@/lib/services/unggah";

/** Media konten (foto berita/album) tetap dikirim bersama formulir; fotonya sudah dikecilkan di peramban. */
const banyakBerkas = (fd: FormData, nama: string) => fd.getAll(nama).filter((f): f is File => f instanceof File);

/** Segarkan halaman publik yang memuat konten, termasuk halaman detail berita (slug kini dan slug lama). */
function segarkanKonten(slugs: readonly (string | null | undefined)[] = []) {
  revalidatePath("/pengurus/huminfo/konten", "layout");
  revalidatePath("/");
  revalidatePath("/kegiatan");
  revalidatePath("/kegiatan/halaman/[n]", "page");
  revalidatePath("/galeri");
  revalidatePath("/sitemap.xml");
  for (const s of new Set(slugs)) if (s) revalidatePath(`/kegiatan/${s}`);
}

const WAKTU_WIB = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

function pesanSimpan(r: konten.HasilSimpanKonten): string {
  const apa = r.jenis === "berita" ? "Berita" : "Album";
  const alih = r.dialihkan ? " Alamat lama tetap mengarah ke alamat baru." : "";
  if (r.status === "terjadwal" && r.terbitPada) return `${apa} dijadwalkan. Tampil di situs mulai ${WAKTU_WIB.format(new Date(r.terbitPada))} WIB.${alih}`;
  if (r.status === "terbit") return `${apa} sudah tampil di situs.${alih}`;
  return "Draf disimpan. Belum tampil di situs.";
}

export async function aksiAjukanRequest(_: ActionState<{ id: string }>, fd: FormData): Promise<ActionState<{ id: string }>> {
  return runAction(async (user) => {
    const r = await desain.ajukanRequest(user, formToObject(fd), await banyakBerkasDariForm(fd, "lampiran", "desain", user));
    return { message: `Request ${r.nomorTiket} terkirim${r.mendesak ? " dengan label Mendesak" : ""}. Kepala Bidang Huminfo sudah diberi tahu.`, data: { id: r.id } };
  });
}

export async function aksiTerimaRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.terimaRequest(user, formToObject(fd));
    return { message: `${r.nomorTiket} masuk antrean dan pengerja sudah ditunjuk.` };
  });
}

export async function aksiTolakRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.tolakRequest(user, formToObject(fd));
    return { message: `${r.nomorTiket} ditolak dan pemohon diberi tahu.` };
  });
}

export async function aksiMulaiKerjakan(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.mulaiKerjakan(user, formToObject(fd));
    return { message: `${r.nomorTiket} mulai dikerjakan dan pemohon diberi tahu.` };
  });
}

export async function aksiUnggahVersi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.unggahVersi(user, formToObject(fd), await berkasDariForm(fd, "berkas", "desain", user));
    return { message: `Versi ${r.versi} diunggah. ${r.nomorTiket} menunggu review pemohon.` };
  });
}

export async function aksiMintaRevisi(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.mintaRevisi(user, formToObject(fd));
    return { message: `Revisi ke-${r.jumlahRevisi} diminta. Pengerja diberi tahu.` };
  });
}

export async function aksiSetujuiDesain(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.setujuiDesain(user, formToObject(fd));
    return { message: `${r.nomorTiket} disetujui. Versi terbaru ditandai sebagai versi final.` };
  });
}

export async function aksiSelesaikanRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await desain.selesaikanRequest(user, formToObject(fd));
    return { message: `${r.nomorTiket} selesai. Versi final tersimpan di arsip dokumen.` };
  });
}

export async function aksiSimpanKonten(_: ActionState<konten.HasilSimpanKonten>, fd: FormData): Promise<ActionState<konten.HasilSimpanKonten>> {
  return runAction(async (user) => {
    const r = await konten.simpanKonten(user, formToObject(fd), banyakBerkas(fd, "media"));
    segarkanKonten([r.slug, ...r.slugLama]);
    return { message: pesanSimpan(r), data: r };
  });
}

export async function aksiTerbitKonten(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await konten.ubahTerbitKonten(user, formToObject(fd));
    segarkanKonten([r.slug, ...r.slugLama]);
    const apa = r.jenis === "berita" ? "Berita" : "Album";
    if (!r.terbit) return { message: `${apa} ditarik dari situs dan kembali menjadi draf.` };
    return { message: r.status === "terjadwal" && r.terbitPada ? `${apa} dijadwalkan tampil mulai ${WAKTU_WIB.format(new Date(r.terbitPada))} WIB.` : `${apa} sudah tampil di situs.` };
  });
}

export async function aksiHapusKonten(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await konten.hapusKonten(user, formToObject(fd));
    segarkanKonten([r.slug, ...r.slugLama]);
    return { message: `${r.jenis === "berita" ? "Berita" : "Album"} dan fotonya sudah dihapus.` };
  });
}

export async function aksiHapusMedia(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async (user) => {
    const r = await konten.hapusMediaKonten(user, formToObject(fd));
    segarkanKonten([r.slug, ...r.slugLama]);
    return { message: "Foto dihapus." };
  });
}
