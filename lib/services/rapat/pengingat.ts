/**
 * Syarat pengingat rapat saat jatuh tempo (Req 5.4): rapat masih terjadwal pada waktu yang sama
 * dan penerima belum mengajukan Izin. Modul ini sengaja tidak mengimpor `lib/notif` (dipanggil dari sana).
 */
import { anggotaRepo } from "../anggota/repo";
import type { SyaratPengingat } from "@/lib/notif/types";
import { rapatRepo } from "./repo";

export async function syaratPengingatTerpenuhi(syarat: SyaratPengingat, userId: string): Promise<boolean> {
  if (syarat.jenis !== "rapat") return true;
  const repo = rapatRepo();
  const r = await repo.get(syarat.rapatId);
  if (!r || r.status !== "terjadwal" || r.mulai.getTime() !== new Date(syarat.mulai).getTime()) return false;
  const a = await anggotaRepo().findByUserId(userId);
  if (!a) return true;
  const izin = await repo.getIzinAnggota(r.id, a.id);
  return !izin || izin.status === "Ditolak";
}
