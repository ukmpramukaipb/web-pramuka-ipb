/** Langkah cron Modul Rapat: peringatan rapat wajib bulanan (Req 5.5). Dipanggil `lib/cron/jobs.ts` tanpa sesi pengguna. */
import "server-only";
import { LABEL_JENIS_RAPAT, type RapatRingkas, rapatBulananKurang, rentangBulan } from "@/lib/domain/rapat";
import { kunciBulanWIB } from "@/lib/domain/waktu";
import { jadwalkanPengingat } from "@/lib/notif";
import { organisasiRepo } from "../organisasi/repo";
import { penanggungJawabRapat } from "./konteks";
import { rapatRepo } from "./repo";

export interface HasilPeringatanBulanan {
  bulan: string;
  kurang: number;
  penerima: number;
}

/**
 * Mulai tanggal 20: bila bulan kalender berjalan belum punya Rapat BPH, Rapat Pimpinan, atau Rapat Bidang
 * (per Bidang), kirim peringatan ke penanggung jawabnya. Kunci idempoten per bulan+jenis+bidang+penerima,
 * jadi menjalankan cron berulang tidak menggandakan notifikasi.
 */
export async function peringatanRapatBulanan(now: Date): Promise<HasilPeringatanBulanan> {
  const bulan = kunciBulanWIB(now);
  const { awal, akhir } = rentangBulan(bulan)!;
  const org = organisasiRepo();
  const aktif = await org.periodeAktif();
  const bidang = aktif ? (await org.listBidang(aktif.id)).filter((b) => b.kode !== "bph") : [];
  const daftar = await rapatRepo().list({ dari: awal, sampai: akhir });
  const ringkas: RapatRingkas[] = daftar.map((r) => ({ jenis: r.jenisRapat, mulai: r.mulai, status: r.status, bidangId: r.bidangId }));
  const kurang = rapatBulananKurang(now, ringkas, bidang.map((b) => b.id));
  let penerima = 0;
  for (const k of kurang) {
    const userIds = await penanggungJawabRapat(k.jenis, k.bidangId);
    const namaBidang = k.bidangId ? ` ${bidang.find((b) => b.id === k.bidangId)?.nama ?? ""}` : "";
    penerima += await jadwalkanPengingat({
      userIds,
      kategori: "rapat",
      judul: `Belum ada ${LABEL_JENIS_RAPAT[k.jenis]}${namaBidang} bulan ini`,
      isi: "Adat Racana mensyaratkan minimal satu kali rapat tiap bulan. Jadwalkan sebelum akhir bulan.",
      tautan: "/pengurus/rapat",
      kirimPada: now,
      dedupeKey: `peringatan-rapat:${k.bulan}:${k.jenis}:${k.bidangId ?? "-"}`,
    });
  }
  return { bulan, kurang: kurang.length, penerima };
}
