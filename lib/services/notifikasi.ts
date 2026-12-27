/** Service pusat notifikasi & preferensi milik pengguna sendiri (tugas 8.2, Req 25.1–25.5). */
import "server-only";
import { z } from "zod";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import {
  ambilPreferensi,
  daftarNotifikasi,
  KATEGORI_NOTIFIKASI,
  type NotifikasiView,
  type PreferensiEmail,
  simpanPreferensi,
  tandaiDibaca,
  tandaiSemuaDibaca,
} from "@/lib/notif";
import { parseInput } from "./errors";
import { withTransaction } from "./tx";

export async function notifikasiSaya(user: SessionUser, limit = 20): Promise<{ items: NotifikasiView[]; belumDibaca: number }> {
  await authorize(user, "notifikasi.diri");
  const { items, belumDibaca } = await daftarNotifikasi(user.id, limit);
  return { items: items.map((n) => ({ id: n.id, kategori: n.kategori, judul: n.judul, isi: n.isi, tautan: n.tautan, dibaca: n.dibaca, dibuatPada: n.dibuatPada.toISOString() })), belumDibaca };
}

const bukaSchema = z.object({ id: z.string().uuid("Notifikasi tidak valid") });

/** Buka notifikasi: tandai dibaca (Req 25.3) lalu kembalikan tautan tujuan. */
export async function bukaNotifikasi(user: SessionUser, input: unknown): Promise<string | null> {
  await authorize(user, "notifikasi.diri");
  const { id } = parseInput(bukaSchema, input);
  return withTransaction(async (u) => {
    const sebelum = await tandaiDibaca(user.id, id, u.db);
    if (sebelum && !sebelum.dibaca) {
      await u.audit({ pelakuId: user.id, aksi: "notifikasi_dibaca", entitas: "notifikasi", entitasId: id, sebelum: { dibaca: false }, sesudah: { dibaca: true } });
    }
    return sebelum?.tautan ?? null;
  });
}

export async function tandaiSemuaNotifikasi(user: SessionUser): Promise<number> {
  await authorize(user, "notifikasi.diri");
  return withTransaction(async (u) => {
    const n = await tandaiSemuaDibaca(user.id, u.db);
    if (n > 0) await u.audit({ pelakuId: user.id, aksi: "notifikasi_dibaca_semua", entitas: "notifikasi", entitasId: null, sesudah: { jumlah: n } });
    return n;
  });
}

export async function preferensiSaya(user: SessionUser): Promise<PreferensiEmail> {
  await authorize(user, "notifikasi.diri");
  return ambilPreferensi(user.id);
}

/** Masukan: kunci kategori bernilai "on" bila email diaktifkan (checkbox/switch FormData). */
const preferensiSchema = z.record(z.string(), z.string()).transform(
  (v) => Object.fromEntries(KATEGORI_NOTIFIKASI.map((k) => [k, v[k] === "on" || v[k] === "true"])) as PreferensiEmail,
);

export async function simpanPreferensiSaya(user: SessionUser, input: unknown): Promise<void> {
  await authorize(user, "notifikasi.diri");
  const pref = parseInput(preferensiSchema, input);
  const sebelum = await ambilPreferensi(user.id);
  await withTransaction(async (u) => {
    await simpanPreferensi(user.id, pref, u.db);
    await u.audit({ pelakuId: user.id, aksi: "preferensi_notifikasi_diubah", entitas: "preferensi_notifikasi", entitasId: user.id, sebelum, sesudah: pref });
  });
}
