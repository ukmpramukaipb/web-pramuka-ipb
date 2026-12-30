"use server";

/** Server Action tiket unggah langsung (lihat `lib/unggah/tiket.ts`). Badan permintaannya hanya metadata berkas. */
import { getSessionUser } from "@/lib/authz/session";
import { terbitkanTiketUnggah } from "@/lib/services/unggah";
import type { HasilTiketUnggah } from "@/lib/unggah/tiket";

export async function mintaTiketUnggah(input: { kategori: string; nama: string; ukuran: number }): Promise<HasilTiketUnggah> {
  const user = await getSessionUser();
  if (!user) return { ok: false, pesan: "Sesi Anda berakhir. Masuk kembali untuk melanjutkan." };
  try {
    return await terbitkanTiketUnggah(user, input);
  } catch (error) {
    console.error("[unggah] tiket gagal dibuat", error);
    return { ok: false, pesan: "Terjadi kendala di server. Coba lagi beberapa saat lagi." };
  }
}
