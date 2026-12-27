/**
 * Langkah cron Modul_Inventaris (Req 27.4), dipanggil `lib/cron/jobs.ts` tanpa sesi pengguna.
 * Peminjaman yang tanggal kembalinya terlewati tanpa pengembalian ditandai Terlambat, lalu peminjam dan
 * pengelola (Sekretaris) diberi Notifikasi setiap hari sampai barang dikembalikan. Idempoten per hari
 * lewat kunci dedupe `pinjam-terlambat:<id>:<tanggal>`; pengingat terbit pada `tick` yang sama.
 */
import "server-only";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import { jadwalkanPengingat } from "@/lib/notif";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { petaAnggota } from "../rapat/konteks";
import { withTransaction } from "../tx";
import { inventarisRepo } from "./repo";

export interface HasilPeminjamanTerlambat {
  /** Peminjaman yang berstatus Terlambat setelah langkah ini. */
  terlambat: number;
  /** Di antaranya yang baru ditandai hari ini. */
  ditandai: number;
  notifikasi: number;
}

export async function peminjamanTerlambat(now: Date): Promise<HasilPeminjamanTerlambat> {
  const hari = kunciTanggalWIB(now);
  const lewat = (await inventarisRepo().listPeminjaman({ status: ["Dipinjam", "Terlambat"] })).filter((p) => p.tglKembali < hari);
  if (lewat.length === 0) return { terlambat: 0, ditandai: 0, notifikasi: 0 };

  const baru = lewat.filter((p) => p.status === "Dipinjam");
  if (baru.length > 0) {
    await withTransaction(async (u) => {
      for (const p of baru) {
        await inventarisRepo(u.db).updatePeminjaman(p.id, { status: "Terlambat" });
        await u.audit({ pelakuId: null, aksi: "peminjaman_ditandai_terlambat", entitas: "peminjaman", entitasId: p.id, sebelum: { status: "Dipinjam" }, sesudah: { status: "Terlambat" } });
      }
    });
  }

  const [barang, anggota, peran] = await Promise.all([inventarisRepo().listBarang(), petaAnggota(), organisasiRepo().listPeran()]);
  const namaBarang = new Map(barang.map((b) => [b.id, b.nama]));
  const tanggal = hariIni(now);
  const pengelola = [...new Set(peran.filter((p) => p.role === "Sekretaris" && peranBerlaku(p, tanggal)).map((p) => p.userId))];
  let notifikasi = 0;
  for (const p of lewat) {
    const peminjam = anggota.get(p.peminjamId);
    notifikasi += await jadwalkanPengingat({
      userIds: [...(peminjam?.userId ? [peminjam.userId] : []), ...pengelola],
      kategori: "inventaris",
      judul: `Peminjaman terlambat: ${namaBarang.get(p.barangId) ?? "barang"} ×${p.jumlah}`,
      isi: `${peminjam?.nama ?? "Peminjam"} seharusnya mengembalikan pada ${p.tglKembali}. Segera kembalikan ke sekretariat.`,
      tautan: "/pengurus/sekretariat/peminjaman",
      kirimPada: now,
      dedupeKey: `pinjam-terlambat:${p.id}:${hari}`,
    });
  }
  return { terlambat: lewat.length, ditandai: baru.length, notifikasi };
}
