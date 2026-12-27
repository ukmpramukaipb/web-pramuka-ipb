/** Bantuan lintas fungsi Modul Rapat: konteks Peserta_Wajib, nama, dan penerima notifikasi penyelenggara. */
import { type JenisRapat, type KonteksPeserta, tentukanPesertaWajib } from "@/lib/domain/rapat";
import { anggotaRepo } from "../anggota/repo";
import type { AnggotaRecord } from "../anggota/types";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import type { RapatRecord } from "./types";

/** Seluruh Anggota (semua status) dipetakan per ID. */
export async function petaAnggota(): Promise<Map<string, AnggotaRecord>> {
  return new Map((await anggotaRepo().listAll({})).map((a) => [a.id, a]));
}

/** Peran kepengurusan yang berlaku hari ini. */
async function peranAktif() {
  const tanggal = hariIni();
  return (await organisasiRepo().listPeran()).filter((p) => peranBerlaku(p, tanggal));
}

export async function bidangBphId(): Promise<string | null> {
  const aktif = await organisasiRepo().periodeAktif();
  if (!aktif) return null;
  return (await organisasiRepo().listBidang(aktif.id)).find((b) => b.kode === "bph")?.id ?? null;
}

/** Peserta_Wajib otomatis untuk jenis dan bidang tertentu (Req 5.2). */
export async function hitungPesertaWajib(jenis: JenisRapat, bidangId: string | null): Promise<string[]> {
  const [semua, bph, peran] = await Promise.all([anggotaRepo().listAll({ status: ["aktif"] }), bidangBphId(), peranAktif()]);
  const tautan = await petaAnggota();
  const userKeAnggota = new Map([...tautan.values()].filter((a) => a.userId).map((a) => [a.userId!, a.id]));
  const kepalaBidangAnggotaIds = peran
    .filter((p) => p.role === "Kepala_Bidang")
    .map((p) => userKeAnggota.get(p.userId))
    .filter((id): id is string => Boolean(id));
  const ctx: KonteksPeserta = {
    anggota: semua.map((a) => ({ id: a.id, bidangId: a.bidangId, status: a.status })),
    bphBidangId: bph,
    kepalaBidangAnggotaIds,
    bidangId,
  };
  return tentukanPesertaWajib(jenis, ctx);
}

/** Akun (user ID) dari daftar Anggota; Anggota tanpa akun dilewati. */
export async function userIdsDariAnggota(anggotaIds: readonly string[]): Promise<string[]> {
  const peta = await petaAnggota();
  return anggotaIds.map((id) => peta.get(id)?.userId).filter((u): u is string => Boolean(u));
}

/**
 * Penyelenggara yang diberi tahu (Izin masuk, dll.): pembuat rapat, seluruh Sekretaris, dan
 * Kepala_Bidang untuk Bidang rapat bila ada.
 */
export async function penyelenggaraUserIds(r: Pick<RapatRecord, "dibuatOleh" | "bidangId">): Promise<string[]> {
  const peran = await peranAktif();
  const ids = new Set<string>([r.dibuatOleh]);
  for (const p of peran) {
    if (p.role === "Sekretaris") ids.add(p.userId);
    if (p.role === "Kepala_Bidang" && r.bidangId && p.bidangId === r.bidangId) ids.add(p.userId);
  }
  return [...ids];
}

/** Penerima peringatan rapat bulanan menurut jenis (Req 5.5). */
export async function penanggungJawabRapat(jenis: "Rapat_BPH" | "Rapat_Pimpinan" | "Rapat_Bidang", bidangId: string | null): Promise<string[]> {
  const peran = await peranAktif();
  const ids = new Set<string>();
  for (const p of peran) {
    if (p.role === "Sekretaris") ids.add(p.userId);
    if (jenis !== "Rapat_Bidang" && p.role === "Ketua_DR") ids.add(p.userId);
    if (jenis === "Rapat_Bidang" && p.role === "Kepala_Bidang" && p.bidangId === bidangId) ids.add(p.userId);
  }
  return [...ids];
}
