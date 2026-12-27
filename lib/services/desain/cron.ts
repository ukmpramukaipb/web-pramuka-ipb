/**
 * Langkah cron Request_Desain (Req 23.6): pengingat H-1 tenggat untuk request yang belum Disetujui.
 * Idempoten lewat kunci dedupe `desain-h1:<id>:<tanggal tenggat>`; cron harian 06.00 WIB menjalankannya sebelum `tick`
 * sehingga pengingat terbit pada proses outbox yang sama.
 */
import "server-only";
import { perluPengingatH1 } from "@/lib/domain/antrean-desain";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import { jadwalkanPengingat } from "@/lib/notif";
import { anggotaRepo } from "../anggota/repo";
import { desainRepo } from "./repo";
import { userIdsKepalaHuminfo } from "./index";

export interface HasilPengingatDesain {
  request: number;
  penerima: number;
}

/** Pengingat kepada Staf_Huminfo pengerja dan Kepala_Bidang Huminfo bagi request yang tenggatnya besok. */
export async function pengingatTenggatDesain(now: Date): Promise<HasilPengingatDesain> {
  const target = perluPengingatH1(await desainRepo().listRequest(), now);
  if (target.length === 0) return { request: 0, penerima: 0 };
  const kepala = await userIdsKepalaHuminfo();
  let penerima = 0;
  for (const r of target) {
    const pengerja = r.pengerjaId ? (await anggotaRepo().get(r.pengerjaId))?.userId : null;
    const tanggal = kunciTanggalWIB(r.tenggat);
    penerima += await jadwalkanPengingat({
      userIds: [...kepala, ...(pengerja ? [pengerja] : [])],
      kategori: "request_desain",
      judul: `Tenggat besok: ${r.nomorTiket}`,
      isi: `${r.judul} belum disetujui pemohon. Tenggat ${tanggal}.`,
      tautan: `/pengurus/huminfo/request/${r.id}`,
      kirimPada: now,
      dedupeKey: `desain-h1:${r.id}:${tanggal}`,
    });
  }
  return { request: target.length, penerima };
}
