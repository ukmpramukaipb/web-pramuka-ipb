/**
 * Ganti Kepengurusan (serah terima tahunan). Menggantikan "Buat Periode" sekali klik:
 *  1. nama dan tanggal Periode baru,
 *  2. susunan pengurus baru dalam satu tabel (inti, kepala dan staf bidang, Admin Sistem),
 *  3. tinjau perubahan,
 *  4. aktifkan sekarang atau jadwalkan pada tanggal mulai (dijalankan cron harian).
 * Rencana disimpan di `pengaturan_sistem` (`rencana_kepengurusan`) sehingga bisa dilanjutkan dan dibatalkan.
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import { ROLE_LABELS, type Role } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import { kirimNotifikasi } from "@/lib/notif";
import { rencanaFormSchema } from "@/lib/validation/kepengurusan";
import { anggotaRepo } from "../anggota/repo";
import { AksiDitolakError, parseInput } from "../errors";
import { type DbExecutor, withTransaction } from "../tx";
import { hitungAdminAktif, kodeDariNama } from "./index";
import {
  adaBlokir,
  INTI_KOSONG,
  type IsiRencana,
  JABATAN_INTI,
  type KeadaanSaatIni,
  KODE_HUMINFO,
  type Perubahan,
  type RencanaBidang,
  type RencanaKepengurusan,
  hitungPerubahan,
  saranPeriode,
} from "./rencana";
import { KUNCI_TAMBAHAN, organisasiRepo } from "./repo";
import { hariIni, PERAN_LINTAS_PERIODE, peranBerlaku } from "./types";

type Actor = SessionUser;

function bacaRencana(nilai: unknown): RencanaKepengurusan | null {
  if (!nilai || typeof nilai !== "object") return null;
  const r = nilai as Partial<RencanaKepengurusan>;
  if (r.versi !== 1 || !r.periode || !r.inti || !Array.isArray(r.bidang) || !r.admin) return null;
  return {
    versi: 1,
    status: r.status === "terjadwal" ? "terjadwal" : "draf",
    periode: r.periode,
    inti: { ...INTI_KOSONG, ...r.inti },
    bidang: r.bidang,
    admin: { tambah: r.admin.tambah ?? [], lepas: r.admin.lepas ?? [] },
    disusunOleh: r.disusunOleh ?? null,
    diubahPada: r.diubahPada ?? new Date(0).toISOString(),
    dijadwalkanOleh: r.dijadwalkanOleh ?? null,
    galatAktivasi: r.galatAktivasi ?? null,
  };
}

export async function ambilRencana(): Promise<RencanaKepengurusan | null> {
  return bacaRencana(await organisasiRepo().ambilNilai(KUNCI_TAMBAHAN.rencanaKepengurusan));
}

/** Data keadaan sekarang untuk perhitungan perubahan. */
async function muatKeadaan(now = new Date()): Promise<KeadaanSaatIni> {
  const repo = organisasiRepo();
  const tanggal = hariIni(now);
  const [aktif, periode, peran, akun, anggota] = await Promise.all([
    repo.periodeAktif(),
    repo.listPeriode(),
    repo.listPeran(),
    repo.listAkun(),
    anggotaRepo().listAll({ status: ["aktif"] }),
  ]);
  const bidangAktif = aktif ? await repo.listBidang(aktif.id) : [];
  return {
    hariIni: tanggal,
    periodeAktif: aktif ? { id: aktif.id, nama: aktif.nama, mulai: aktif.mulai } : null,
    namaPeriode: periode.map((p) => p.nama),
    bidangAktif: bidangAktif.map((b) => ({ id: b.id, kode: b.kode, nama: b.nama })),
    peran: peran.filter((p) => peranBerlaku(p, tanggal)).map((p) => ({ userId: p.userId, role: p.role, bidangId: p.bidangId })),
    akun: akun.map((a) => ({ id: a.id, nama: a.nama, status: a.status })),
    anggota: anggota.map((a) => ({ anggotaId: a.id, userId: a.userId, nama: a.nama, bidangId: a.bidangId })),
  };
}

export interface DataWizard {
  rencana: RencanaKepengurusan | null;
  /** Isi awal untuk rencana baru. */
  saran: IsiRencana;
  /** Bidang dan staf Periode aktif untuk tombol "Salin dari periode lalu". */
  salinan: RencanaBidang[];
  kandidat: { id: string; nama: string; nim: string | null; punyaAkun: boolean; bidangNama: string | null; jenjang: string }[];
  akun: { id: string; nama: string; email: string; admin: boolean }[];
  periodeAktif: { nama: string; mulai: string; selesai: string } | null;
  hariIni: string;
  saya: string;
}

export async function muatGantiKepengurusan(user: Actor): Promise<DataWizard> {
  await authorize(user, "akun.kelola");
  const repo = organisasiRepo();
  const tanggal = hariIni();
  const [rencana, aktif, akun, peran, anggota] = await Promise.all([ambilRencana(), repo.periodeAktif(), repo.listAkun(), repo.listPeran(), anggotaRepo().listAll({ status: ["aktif"] })]);
  const bidangAktif = aktif ? await repo.listBidang(aktif.id) : [];
  const namaBidang = new Map<string, string>();
  for (const p of await repo.listPeriode()) for (const b of await repo.listBidang(p.id)) namaBidang.set(b.id, b.nama);
  const admin = new Set(hitungAdminAktif(peran, akun, tanggal));
  const salinan: RencanaBidang[] = bidangAktif.map((b) => ({
    kode: b.kode,
    nama: b.nama,
    kepala: null,
    staf: anggota.filter((a) => a.bidangId === b.id && a.id !== b.kepalaAnggotaId).map((a) => a.id),
  }));
  return {
    rencana,
    saran: {
      periode: saranPeriode(aktif?.selesai, tanggal),
      inti: { ...INTI_KOSONG },
      bidang: salinan.map((b) => ({ ...b, staf: [] })),
      admin: { tambah: [], lepas: [] },
    },
    salinan,
    kandidat: anggota.map((a) => ({
      id: a.id,
      nama: a.nama,
      nim: a.nim,
      punyaAkun: a.userId !== null,
      bidangNama: a.bidangId ? (namaBidang.get(a.bidangId) ?? null) : null,
      jenjang: a.jenjang,
    })),
    akun: akun
      .filter((a) => a.status === "aktif")
      .map((a) => ({ id: a.id, nama: a.nama, email: a.email, admin: admin.has(a.id) }))
      .sort((x, y) => x.nama.localeCompare(y.nama, "id")),
    periodeAktif: aktif ? { nama: aktif.nama, mulai: aktif.mulai, selesai: aktif.selesai } : null,
    hariIni: tanggal,
    saya: user.id,
  };
}

function bacaMasukan(input: unknown): IsiRencana {
  const { rencana } = parseInput(rencanaFormSchema, input);
  return rencana;
}

async function simpan(db: DbExecutor | null, r: RencanaKepengurusan, olehId: string | null) {
  await organisasiRepo(db).simpanNilai(KUNCI_TAMBAHAN.rencanaKepengurusan, r, olehId);
}

/** Simpan sebagai draf (boleh belum lengkap). */
export async function simpanDrafKepengurusan(user: Actor, input: unknown): Promise<RencanaKepengurusan> {
  await authorize(user, "akun.kelola");
  const isi = bacaMasukan(input);
  const lama = await ambilRencana();
  if (lama?.status === "terjadwal") throw new AksiDitolakError("Rencana ini sudah dijadwalkan. Batalkan jadwal dulu untuk mengubahnya.");
  const r: RencanaKepengurusan = { versi: 1, status: "draf", ...isi, disusunOleh: user.id, diubahPada: new Date().toISOString(), dijadwalkanOleh: null, galatAktivasi: null };
  await withTransaction(async (u) => {
    await simpan(u.db, r, user.id);
    await u.audit({ pelakuId: user.id, aksi: "rencana_kepengurusan_disimpan", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.rencanaKepengurusan, sesudah: { periode: r.periode } });
  });
  return r;
}

/** Hitung perubahan tanpa menyimpan (langkah 3). */
export async function tinjauKepengurusan(user: Actor, input: unknown): Promise<Perubahan> {
  await authorize(user, "akun.kelola");
  return hitungPerubahan(bacaMasukan(input), await muatKeadaan());
}

function pesanBlokir(p: Perubahan): string {
  const m = p.masalah.filter((x) => x.tingkat === "blokir");
  return m.length === 1 ? m[0]!.pesan : `Masih ada ${m.length} hal yang harus diperbaiki: ${m.map((x) => x.pesan).join(" ")}`;
}

/** Jadwalkan aktivasi pada tanggal mulai (langkah 4). */
export async function jadwalkanKepengurusan(user: Actor, input: unknown): Promise<RencanaKepengurusan> {
  await authorize(user, "akun.kelola");
  const isi = bacaMasukan(input);
  const p = hitungPerubahan(isi, await muatKeadaan());
  if (adaBlokir(p)) throw new AksiDitolakError(pesanBlokir(p));
  if (isi.periode.mulai <= hariIni()) throw new AksiDitolakError("Tanggal mulai sudah tiba. Pilih Aktifkan sekarang, atau ubah tanggal mulai ke hari setelah hari ini.");
  const r: RencanaKepengurusan = {
    versi: 1,
    status: "terjadwal",
    ...isi,
    disusunOleh: user.id,
    diubahPada: new Date().toISOString(),
    dijadwalkanOleh: user.id,
    galatAktivasi: null,
  };
  await withTransaction(async (u) => {
    await simpan(u.db, r, user.id);
    await u.audit({ pelakuId: user.id, aksi: "kepengurusan_dijadwalkan", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.rencanaKepengurusan, sesudah: { periode: r.periode } });
  });
  return r;
}

/** Batalkan jadwal: rencana kembali menjadi draf dan tidak akan dijalankan cron. */
export async function batalkanJadwalKepengurusan(user: Actor) {
  await authorize(user, "akun.kelola");
  const r = await ambilRencana();
  if (!r || r.status !== "terjadwal") throw new AksiDitolakError("Tidak ada pergantian kepengurusan yang terjadwal.");
  await withTransaction(async (u) => {
    await simpan(u.db, { ...r, status: "draf", dijadwalkanOleh: null, diubahPada: new Date().toISOString() }, user.id);
    await u.audit({ pelakuId: user.id, aksi: "jadwal_kepengurusan_dibatalkan", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.rencanaKepengurusan, sebelum: { periode: r.periode, status: "terjadwal" }, sesudah: { status: "draf" } });
  });
  return r;
}

/** Buang draf sepenuhnya. */
export async function hapusRencanaKepengurusan(user: Actor) {
  await authorize(user, "akun.kelola");
  const r = await ambilRencana();
  if (!r) return;
  if (r.status === "terjadwal") throw new AksiDitolakError("Batalkan jadwal dulu sebelum membuang rencana.");
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).hapusNilai(KUNCI_TAMBAHAN.rencanaKepengurusan);
    await u.audit({ pelakuId: user.id, aksi: "rencana_kepengurusan_dibuang", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.rencanaKepengurusan, sebelum: { periode: r.periode } });
  });
}

export interface HasilAktivasi {
  periode: { id: string; nama: string };
  peranDiakhiri: number;
  peranDiberikan: number;
  bidang: number;
}

/**
 * Terapkan rencana dalam satu transaksi: Periode baru aktif, Bidang dibuat dengan kepala, Peran lama
 * diakhiri, Peran baru diberikan, staf dipindah ke bidang baru, serah terima Admin Sistem.
 * Bila setelahnya tidak ada Admin Sistem, seluruh perubahan dibatalkan.
 */
async function terapkanRencana(isi: IsiRencana, pelakuId: string | null, now: Date): Promise<HasilAktivasi> {
  const keadaan = await muatKeadaan(now);
  const cek = hitungPerubahan(isi, keadaan);
  if (adaBlokir(cek)) throw new AksiDitolakError(pesanBlokir(cek));
  const tanggal = hariIni(now);
  const userDari = new Map(keadaan.anggota.map((a) => [a.anggotaId, a.userId]));

  return withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    const ar = anggotaRepo(u.db);
    const lama = keadaan.periodeAktif;
    const baru = await o.insertPeriode({ nama: isi.periode.nama.trim(), mulai: isi.periode.mulai, selesai: isi.periode.selesai, aktif: false });
    await o.aktifkanPeriode(baru.id);

    const diakhiri = await o.akhiriPeranKecuali(PERAN_LINTAS_PERIODE, tanggal);
    for (const p of diakhiri) {
      await u.audit({ pelakuId, aksi: "peran_diakhiri_periode", entitas: "peran_assignment", entitasId: p.id, sebelum: { ...p, selesai: null }, sesudah: p });
    }

    const diberikan: { userId: string; role: Role; label: string }[] = [];
    const beri = async (userId: string, role: Role, bidangId: string | null, label: string) => {
      const rec = await o.insertPeran({ userId, role, bidangId, periodeId: PERAN_LINTAS_PERIODE.includes(role) ? null : baru.id, mulai: tanggal, selesai: null });
      await u.audit({ pelakuId, aksi: "peran_diberikan", entitas: "peran_assignment", entitasId: rec.id, sesudah: rec });
      diberikan.push({ userId, role, label });
    };

    for (const j of JABATAN_INTI) {
      const userId = isi.inti[j] ? userDari.get(isi.inti[j]!) : null;
      if (userId) await beri(userId, j, null, ROLE_LABELS[j]);
    }

    const kodeTerpakai: string[] = [];
    for (const rb of isi.bidang) {
      const kode = rb.kode && !kodeTerpakai.includes(rb.kode) ? rb.kode : kodeDariNama(rb.nama, kodeTerpakai);
      kodeTerpakai.push(kode);
      const b = await o.insertBidang({ periodeId: baru.id, kode, nama: rb.nama.trim(), kepalaAnggotaId: rb.kepala });
      await u.audit({ pelakuId, aksi: "bidang_dibuat", entitas: "bidang", entitasId: b.id, sesudah: b });
      const kepalaUser = rb.kepala ? userDari.get(rb.kepala) : null;
      if (kepalaUser) await beri(kepalaUser, "Kepala_Bidang", b.id, `Kepala Bidang ${b.nama}`);
      for (const anggotaId of [rb.kepala, ...rb.staf].filter((x): x is string => Boolean(x))) {
        await ar.update(anggotaId, { bidangId: b.id });
      }
      if (kode === KODE_HUMINFO) {
        for (const s of rb.staf.filter((x) => x !== rb.kepala)) {
          const su = userDari.get(s);
          if (su) await beri(su, "Staf_Huminfo", null, "Staf Huminfo");
        }
      }
    }

    // Serah terima Admin Sistem.
    for (const userId of isi.admin.tambah) {
      const sudah = (await o.listPeran(userId)).some((p) => p.role === "Admin_Sistem" && peranBerlaku(p, tanggal));
      if (!sudah) await beri(userId, "Admin_Sistem", null, ROLE_LABELS.Admin_Sistem);
    }
    const adminDilepas: string[] = [];
    for (const userId of isi.admin.lepas) {
      for (const p of (await o.listPeran(userId)).filter((p) => p.role === "Admin_Sistem" && peranBerlaku(p, tanggal))) {
        await o.akhiriPeran(p.id, tanggal);
        await u.audit({ pelakuId, aksi: "peran_dicabut", entitas: "peran_assignment", entitasId: p.id, sebelum: p, sesudah: { ...p, selesai: tanggal } });
        adminDilepas.push(userId);
      }
    }
    const sisaAdmin = hitungAdminAktif(await o.listPeran(), await o.listAkun(), tanggal);
    if (sisaAdmin.length === 0) throw new AksiDitolakError("Pergantian dibatalkan karena tidak akan ada Admin Sistem. Pilih penerus Admin Sistem.");

    await u.audit({
      pelakuId,
      aksi: "kepengurusan_diganti",
      entitas: "periode",
      entitasId: baru.id,
      sebelum: lama ? { periodeAktif: lama } : null,
      sesudah: { periode: { ...baru, aktif: true }, bidang: isi.bidang.length, peranDiakhiri: diakhiri.length, peranDiberikan: diberikan.length, adminDilepas },
    });
    await o.hapusNilai(KUNCI_TAMBAHAN.rencanaKepengurusan);

    const penerima = new Map<string, string[]>();
    for (const d of diberikan) penerima.set(d.userId, [...(penerima.get(d.userId) ?? []), d.label]);
    for (const [userId, label] of penerima) {
      await kirimNotifikasi(
        { userIds: [userId], kategori: "sistem", judul: `Selamat! Anda menjadi ${label.join(" dan ")} periode ${baru.nama}`, isi: "Hak akses baru berlaku mulai halaman berikutnya yang Anda buka.", tautan: "/pengurus" },
        { db: u.db },
      );
    }
    const selesai = [...new Set([...diakhiri.map((p) => p.userId), ...adminDilepas])].filter((id) => !penerima.has(id));
    if (selesai.length) {
      await kirimNotifikasi(
        { userIds: selesai, kategori: "sistem", judul: `Periode ${baru.nama} dimulai`, isi: "Masa jabatan Anda di periode sebelumnya telah selesai. Terima kasih atas pengabdiannya. Peran Anggota Anda tetap berlaku.", tautan: null },
        { db: u.db },
      );
    }
    return { periode: { id: baru.id, nama: baru.nama }, peranDiakhiri: diakhiri.length, peranDiberikan: diberikan.length, bidang: isi.bidang.length };
  });
}

/** Aktifkan sekarang (langkah 4). */
export async function aktifkanKepengurusan(user: Actor, input: unknown): Promise<HasilAktivasi> {
  await authorize(user, "akun.kelola");
  const isi = bacaMasukan(input);
  const lama = await ambilRencana();
  if (lama?.status === "terjadwal") throw new AksiDitolakError("Ada pergantian yang sudah dijadwalkan. Batalkan jadwal dulu.");
  return terapkanRencana(isi, user.id, new Date());
}

export interface HasilCronKepengurusan {
  status: "tanpa-jadwal" | "menunggu" | "diaktifkan" | "gagal";
  tanggal?: string;
  periode?: string;
  pesan?: string;
}

/**
 * Langkah cron harian: jalankan rencana terjadwal bila tanggal mulainya sudah tiba (WIB).
 * Bila gagal, rencana kembali menjadi draf dengan catatan galat dan Admin Sistem diberi tahu.
 */
export async function jalankanAktivasiKepengurusan(now: Date = new Date()): Promise<HasilCronKepengurusan> {
  const r = await ambilRencana();
  if (!r || r.status !== "terjadwal") return { status: "tanpa-jadwal" };
  if (r.periode.mulai > hariIni(now)) return { status: "menunggu", tanggal: r.periode.mulai };
  try {
    const hasil = await terapkanRencana(r, r.dijadwalkanOleh, now);
    return { status: "diaktifkan", periode: hasil.periode.nama };
  } catch (error) {
    const pesan = error instanceof Error ? error.message : String(error);
    const repo = organisasiRepo();
    await withTransaction(async (u) => {
      await organisasiRepo(u.db).simpanNilai(
        KUNCI_TAMBAHAN.rencanaKepengurusan,
        { ...r, status: "draf", dijadwalkanOleh: null, galatAktivasi: { pada: now.toISOString(), pesan } } satisfies RencanaKepengurusan,
        null,
      );
      await u.audit({ pelakuId: r.dijadwalkanOleh, aksi: "aktivasi_kepengurusan_gagal", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.rencanaKepengurusan, sesudah: { pesan } });
      const admin = hitungAdminAktif(await repo.listPeran(), await repo.listAkun(), hariIni(now));
      await kirimNotifikasi(
        { userIds: admin, kategori: "sistem", judul: `Pergantian kepengurusan ${r.periode.nama} gagal dijalankan`, isi: `${pesan} Buka Ganti Kepengurusan untuk memperbaikinya.`, tautan: "/pengurus/admin/ganti-kepengurusan" },
        { db: u.db },
      );
    });
    return { status: "gagal", pesan };
  }
}
