/**
 * Pendaftaran Tamu Racana (tugas 20.2, Req 29).
 *
 * - `daftarTamu`: dipanggil pengunjung tanpa sesi. Honeypot + pembatas laju + validasi Zod, NIM unik,
 *   simpan status Pendaftar dan kirim email konfirmasi.
 * - `daftarPendaftar`, `catatPelantikanTamu`, `aturPendaftaran`: dipakai Sekretaris/Admin_Sistem di Portal_Pengurus.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { siteUrl } from "@/lib/env";
import { kirimEmailLangsung } from "@/lib/notif/email";
import { batasiLaju } from "@/lib/rate-limit";
import { jadwalPendaftaranSchema } from "@/lib/validation/akun";
import { aturPendaftaranSchema, pelantikanTamuSchema, pendaftaranSchema } from "@/lib/validation/pendaftaran";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { adaJadwal, bacaJadwal, JADWAL_KOSONG, type JadwalPendaftaran } from "../organisasi/jadwal-pendaftaran";
import { KUNCI_TAMBAHAN, organisasiRepo } from "../organisasi/repo";
import { hariIni } from "../organisasi/types";
import { undangAkunBaru } from "../organisasi/undangan";
import { withTransaction } from "../tx";
import { cakupanBaca } from "./index";
import { anggotaRepo } from "./repo";
import type { AnggotaBaru } from "./types";

/** Maksimal 5 pendaftaran per alamat IP dalam 10 menit. */
export const BATAS_PENDAFTARAN = { maks: 5, jendelaMs: 10 * 60_000 } as const;

const PESAN_NIM = "NIM ini sudah terdaftar sebagai Anggota atau Pendaftar. Jika itu NIM Anda, hubungi sekretariat.";

export interface HasilPendaftaran {
  nama: string;
  email: string;
  emailTerkirim: boolean;
}

/** Status masa pendaftaran dan data kontak untuk halaman Daftar (publik). */
export async function statusPendaftaranPublik() {
  const p = await organisasiRepo().pengaturan();
  return { dibuka: p.pendaftaranDibuka, emailSekretariat: p.mediaSosial.emailPublik };
}

export async function daftarTamu(input: unknown, konteks: { ip: string }): Promise<HasilPendaftaran> {
  const mentah = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const namaMentah = typeof mentah.nama === "string" ? mentah.nama.trim() : "";
  const emailMentah = typeof mentah.email === "string" ? mentah.email.trim() : "";

  // Honeypot: bot mengisi kolom tersembunyi. Balas seolah berhasil tanpa menyimpan apa pun.
  if (typeof mentah.situs === "string" && mentah.situs.trim() !== "") {
    return { nama: namaMentah, email: emailMentah, emailTerkirim: false };
  }

  const laju = batasiLaju(`daftar:${konteks.ip}`, BATAS_PENDAFTARAN);
  if (!laju.diizinkan) {
    throw new AksiDitolakError(`Terlalu banyak percobaan dari jaringan Anda. Coba lagi dalam ${Math.ceil(laju.tungguDetik / 60)} menit.`);
  }

  const repoOrg = organisasiRepo();
  if (!(await repoOrg.pengaturan()).pendaftaranDibuka) {
    throw new AksiDitolakError("Pendaftaran sedang ditutup. Hubungi sekretariat untuk informasi gelombang berikutnya.");
  }

  const v = parseInput(pendaftaranSchema, input);
  const repo = anggotaRepo();
  if ((await repo.findByNims([v.nim])).length > 0) throw new AksiDitolakError(PESAN_NIM, "nim");

  const baru: AnggotaBaru = {
    userId: null,
    nama: v.nama,
    nim: v.nim,
    jenisKelamin: v.jenisKelamin,
    // Racana mengikuti jenis kelamin: Surya Tirta Kencana (putra), Inggita Puspa Kirana (putri).
    racana: v.jenisKelamin === "L" ? "stk" : "ipk",
    fakultas: v.fakultas,
    angkatan: v.angkatan,
    kontak: v.kontak,
    email: v.email,
    motivasi: v.motivasi,
    jenjang: "tamu",
    tglPelantikanTamu: null,
    tglPelantikanCalon: null,
    tglPelantikanPandega: null,
    bidangId: null,
    status: "pendaftar",
    alasanBerakhir: null,
    daftarUlangPeriodeId: null,
  };

  await withTransaction(async (u) => {
    const rec = await anggotaRepo(u.db).insert(baru);
    await u.audit({
      pelakuId: null,
      aksi: "pendaftar_masuk",
      entitas: "anggota",
      entitasId: rec.id,
      sesudah: { nama: rec.nama, nim: rec.nim, fakultas: rec.fakultas, angkatan: rec.angkatan, status: rec.status },
    });
  });

  const kirim = await kirimEmailLangsung(v.email, {
    judul: "Pendaftaran Tamu Racana kami terima",
    isi: `Halo ${v.nama},\n\nPendaftaran Anda sebagai calon Tamu Racana Pramuka IPB sudah kami terima dengan NIM ${v.nim}. Sekretariat akan menghubungi Anda lewat WhatsApp atau email untuk jadwal pelantikan Tamu Racana.\n\nBila Anda tidak merasa mendaftar, abaikan email ini.`,
    tautan: siteUrl(),
  });
  if (!kirim.ok) console.error("[pendaftaran] email konfirmasi gagal", kirim.error);
  return { nama: v.nama, email: v.email, emailTerkirim: kirim.ok };
}

/* ---------------- Portal_Pengurus ---------------- */

/**
 * Daftar Pendaftar. Admin Sistem boleh membuka halaman ini (mengatur pendaftaran dan melihat siapa
 * yang mendaftar) walau tidak punya izin buku induk; Peran lain mengikuti `anggota.baca`.
 */
export async function daftarPendaftar(user: SessionUser) {
  const admin = can(user, "akun.kelola");
  if (!admin) await authorize(user, "anggota.baca");
  const [rows, pengaturan, jadwal] = await Promise.all([
    anggotaRepo().listAll({ status: ["pendaftar"], cakupan: admin ? null : cakupanBaca(user) }),
    organisasiRepo().pengaturan(),
    ambilJadwalPendaftaran(),
  ]);
  return {
    pendaftar: [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    dibuka: pengaturan.pendaftaranDibuka,
    jadwal,
    bolehLantik: can(user, "anggota.tulis", { anggotaId: null }),
    bolehAtur: can(user, "anggota.tulis", { anggotaId: null }) || admin,
  };
}

async function izinAturPendaftaran(user: SessionUser) {
  if (!can(user, "akun.kelola")) await authorize(user, "anggota.tulis", { anggotaId: null });
}

export async function ambilJadwalPendaftaran(): Promise<JadwalPendaftaran> {
  return bacaJadwal(await organisasiRepo().ambilNilai(KUNCI_TAMBAHAN.jadwalPendaftaran));
}

/** Buka atau tutup sekarang. Tombol manual menghapus jadwal otomatis agar tidak saling bertentangan. */
export async function aturPendaftaran(user: SessionUser, input: unknown) {
  const v = parseInput(aturPendaftaranSchema, input);
  await izinAturPendaftaran(user);
  const [sebelum, jadwal] = await Promise.all([organisasiRepo().pengaturan(), ambilJadwalPendaftaran()]);
  await withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    await o.simpanPengaturan({ pendaftaranDibuka: v.buka }, user.id);
    if (adaJadwal(jadwal)) await o.hapusNilai(KUNCI_TAMBAHAN.jadwalPendaftaran);
    await u.audit({
      pelakuId: user.id,
      aksi: v.buka ? "pendaftaran_dibuka" : "pendaftaran_ditutup",
      entitas: "pengaturan_sistem",
      entitasId: "pendaftaran_dibuka",
      sebelum: { dibuka: sebelum.pendaftaranDibuka, jadwal },
      sesudah: { dibuka: v.buka, jadwal: JADWAL_KOSONG },
    });
  });
  return { dibuka: v.buka, jadwalDihapus: adaJadwal(jadwal) };
}

/** Jadwal buka/tutup otomatis. Kedua tanggal kosong = hapus jadwal. */
export async function aturJadwalPendaftaran(user: SessionUser, input: unknown) {
  await izinAturPendaftaran(user);
  const v = parseInput(jadwalPendaftaranSchema, input);
  const today = hariIni();
  if (v.tutup && v.tutup < today) throw new AksiDitolakError("Tanggal terakhir sudah lewat. Pilih hari ini atau tanggal setelahnya.", "tutup");
  const sebelum = await ambilJadwalPendaftaran();
  const jadwal: JadwalPendaftaran = { buka: v.buka, tutup: v.tutup };
  await withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    if (adaJadwal(jadwal)) await o.simpanNilai(KUNCI_TAMBAHAN.jadwalPendaftaran, jadwal, user.id);
    else await o.hapusNilai(KUNCI_TAMBAHAN.jadwalPendaftaran);
    await u.audit({ pelakuId: user.id, aksi: "jadwal_pendaftaran_diubah", entitas: "pengaturan_sistem", entitasId: KUNCI_TAMBAHAN.jadwalPendaftaran, sebelum, sesudah: jadwal });
  });
  return { jadwal, dibukaSekarang: (await organisasiRepo().pengaturan()).pendaftaranDibuka };
}

/**
 * Catat pelantikan Tamu Racana (Req 29.4): Pendaftar menjadi Anggota aktif berjenjang Tamu_Racana,
 * akun dibuat (mode db: undangan Supabase; mode demo: akun demo + email undangan di log) dan diberi Peran Anggota.
 */
export async function catatPelantikanTamu(user: SessionUser, input: unknown) {
  await authorize(user, "anggota.tulis", { anggotaId: null });
  const v = parseInput(pelantikanTamuSchema, input);
  if (v.tanggal > hariIni()) throw new AksiDitolakError("Tanggal pelantikan tidak boleh di masa depan.", "tanggal");
  const repo = anggotaRepo();
  const a = await repo.get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Pendaftar tidak ditemukan.");
  if (a.status !== "pendaftar") throw new AksiDitolakError(`${a.nama} bukan lagi Pendaftar.`);
  if (!a.email) throw new AksiDitolakError("Pendaftar belum punya email. Lengkapi email di buku induk sebelum pelantikan.");
  const org = organisasiRepo();
  if (await org.findAkunByEmail(a.email)) throw new AksiDitolakError("Email pendaftar sudah dipakai akun lain.");

  // Mode db: undangan dikirim lewat email aplikasi atau Supabase; mode demo: isi email dicatat di log.
  const undang = await undangAkunBaru({ email: a.email, nama: a.nama });
  const userId = undang.userId;

  const today = hariIni();
  await withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    await o.insertAkun({ id: userId, email: a.email!, nama: a.nama, status: "aktif" });
    await o.insertPeran({ userId, role: "Anggota", bidangId: null, periodeId: null, mulai: today, selesai: null });
    const r = anggotaRepo(u.db);
    await r.update(a.id, { userId, status: "aktif", jenjang: "tamu", tglPelantikanTamu: v.tanggal });
    await r.insertRiwayat({ anggotaId: a.id, jenjangLama: null, jenjangBaru: "tamu", tanggal: v.tanggal, diubahOleh: user.id });
    await u.audit({
      pelakuId: user.id,
      aksi: "tamu_dilantik",
      entitas: "anggota",
      entitasId: a.id,
      sebelum: { status: a.status },
      sesudah: { status: "aktif", jenjang: "tamu", tanggalPelantikan: v.tanggal, akunId: userId },
    });
  });

  return { id: a.id, nama: a.nama, email: a.email, undanganTerkirim: undang.terkirim, demo: undang.jalur === "demo", galatUndangan: undang.galat };
}
