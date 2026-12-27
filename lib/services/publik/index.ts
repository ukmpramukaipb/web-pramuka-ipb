/**
 * Pembacaan data untuk Portal_Publik (tugas 20, Req 28). Tanpa otorisasi karena hanya mengembalikan data
 * yang boleh dilihat siapa saja: struktur kepengurusan (nama dan jabatan, tanpa NIM atau kontak),
 * angka agregat, dan tautan resmi.
 */
import "server-only";
import { cache } from "react";
import { ROLE_LABELS, type Role } from "@/lib/authz/roles";
import { anggotaRepo } from "../anggota/repo";
import { getBeritaTerbit, getGaleri } from "../konten";
import { kegiatanRepo } from "../kegiatan/repo";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";

export interface OrangPublik {
  nama: string;
  jabatan: string;
}

export interface StrukturPublik {
  periode: string | null;
  pembina: OrangPublik[];
  inti: OrangPublik[];
  bidang: { nama: string; kepala: OrangPublik[] }[];
}

const URUTAN_INTI: readonly Role[] = ["Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara"];

/** Struktur organisasi Periode berjalan dari `peran_assignment` (Req 28.3). Hanya nama dan jabatan (Req 28.6). */
export const strukturPublik = cache(async (): Promise<StrukturPublik> => {
  const repo = organisasiRepo();
  const aktif = await repo.periodeAktif();
  const [peran, akun, bidang] = await Promise.all([repo.listPeran(), repo.listAkun(), aktif ? repo.listBidang(aktif.id) : Promise.resolve([])]);
  const nama = new Map(akun.filter((a) => a.status === "aktif").map((a) => [a.id, a.nama]));
  const today = hariIni();
  const berlaku = peran.filter((p) => peranBerlaku(p, today) && nama.has(p.userId));
  const orang = (role: Role) =>
    berlaku
      .filter((p) => p.role === role)
      .map((p) => ({ nama: nama.get(p.userId)!, jabatan: ROLE_LABELS[role] }))
      .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return {
    periode: aktif?.nama ?? null,
    pembina: orang("Pembina"),
    inti: URUTAN_INTI.flatMap((r) => orang(r)),
    bidang: bidang.map((b) => ({
      nama: b.nama,
      kepala: berlaku
        .filter((p) => p.role === "Kepala_Bidang" && p.bidangId === b.id)
        .map((p) => ({ nama: nama.get(p.userId)!, jabatan: `Kepala Bidang ${b.nama}` })),
    })),
  };
});

export interface InfoKontak {
  instagram: string;
  youtube: string;
  tiktok: string;
  facebook: string;
  emailPublik: string;
  pendaftaranDibuka: boolean;
}

/** Tautan resmi dan email publik yang diatur Admin_Sistem (Req 28.4). */
export const infoKontak = cache(async (): Promise<InfoKontak> => {
  const p = await organisasiRepo().pengaturan();
  return { ...p.mediaSosial, pendaftaranDibuka: p.pendaftaranDibuka };
});

export interface AngkaRingkas {
  anggotaAktif: number;
  kegiatanSetahun: number;
  berita: number;
  album: number;
}

/** Angka agregat untuk Beranda (jumlah saja, tanpa data pribadi). */
export const angkaRingkas = cache(async (): Promise<AngkaRingkas> => {
  const today = hariIni();
  const setahunLalu = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const [aktif, kegiatan, berita, galeri] = await Promise.all([
    anggotaRepo().listAll({ status: ["aktif"] }),
    kegiatanRepo().listKegiatan(),
    getBeritaTerbit(),
    getGaleri(),
  ]);
  return {
    anggotaAktif: aktif.length,
    kegiatanSetahun: kegiatan.filter((k) => k.mulai >= setahunLalu && k.mulai <= today).length,
    berita: berita.length,
    album: galeri.length,
  };
});
