/**
 * Akun masuk untuk Anggota buku induk: satu per satu (detail Anggota), massal (setelah impor CSV),
 * dan dari "Tambah pengguna" di Admin. Akun baru otomatis mendapat Peran Anggota dan tertaut ke
 * data Anggota, sehingga presensi, iuran, dan keaktifan langsung berjalan.
 *
 * Boleh dilakukan Admin Sistem (`akun.kelola`) atau Sekretaris (`anggota.tulis` penuh), sama
 * dengan pelantikan Tamu Racana yang juga membuat akun.
 */
import "server-only";
import { z } from "zod";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import type { JenisKelamin, Jenjang } from "@/lib/validation/anggota";
import { buatAkunAnggotaSchema, buatAkunMassalSchema } from "@/lib/validation/akun";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { BatasKirimError, type JalurEmail, undangAkunBaru } from "../organisasi/undangan";
import { withTransaction } from "../tx";
import { anggotaRepo } from "./repo";
import type { AnggotaBaru, AnggotaRecord } from "./types";

type Actor = SessionUser;

/** Admin Sistem atau Sekretaris. */
export function bolehBuatAkunAnggota(user: Actor): boolean {
  return can(user, "akun.kelola") || can(user, "anggota.tulis", { anggotaId: null });
}

async function izinkan(user: Actor) {
  if (!can(user, "akun.kelola")) await authorize(user, "anggota.tulis", { anggotaId: null });
}

const emailValid = z.string().email();

export type KeadaanCalon = "siap" | "tautkan" | "tanpa-email" | "email-terpakai" | "email-ganda";

export interface CalonAkun {
  id: string;
  nama: string;
  nim: string | null;
  email: string | null;
  status: AnggotaRecord["status"];
  keadaan: KeadaanCalon;
  /** Penjelasan singkat untuk keadaan selain "siap". */
  catatan: string | null;
}

/**
 * Anggota aktif/nonaktif yang belum punya akun, beserta apa yang akan terjadi bila dibuatkan akun.
 * Tidak menyimpan apa pun.
 */
export async function pratinjauAkunMassal(user: Actor): Promise<{ calon: CalonAkun[]; sudahPunya: number }> {
  await izinkan(user);
  const [semua, akun] = await Promise.all([anggotaRepo().listAll({ status: ["aktif", "nonaktif"] }), organisasiRepo().listAkun()]);
  const akunPerEmail = new Map(akun.map((a) => [a.email.toLowerCase(), a]));
  const tertaut = new Map(semua.filter((a) => a.userId).map((a) => [a.userId!, a]));
  const dilihat = new Set<string>();
  const calon: CalonAkun[] = [];
  for (const a of semua) {
    if (a.userId) continue;
    const email = a.email?.trim().toLowerCase() || null;
    let keadaan: KeadaanCalon = "siap";
    let catatan: string | null = null;
    if (!email || !emailValid.safeParse(email).success) {
      keadaan = "tanpa-email";
      catatan = email ? "Email di buku induk tidak valid. Ketik email yang benar." : "Belum ada email. Ketik email untuk mengirim undangan.";
    } else if (dilihat.has(email)) {
      keadaan = "email-ganda";
      catatan = "Email ini juga dipakai anggota lain di daftar. Perbaiki salah satunya di buku induk.";
    } else {
      const ada = akunPerEmail.get(email);
      if (ada) {
        const pemilik = tertaut.get(ada.id);
        if (pemilik) {
          keadaan = "email-terpakai";
          catatan = `Email ini sudah dipakai akun ${pemilik.nama}.`;
        } else {
          keadaan = "tautkan";
          catatan = "Akun dengan email ini sudah ada. Akun itu akan ditautkan tanpa mengirim undangan.";
        }
      }
    }
    if (email) dilihat.add(email);
    calon.push({ id: a.id, nama: a.nama, nim: a.nim, email: a.email, status: a.status, keadaan, catatan });
  }
  return { calon, sudahPunya: semua.length - calon.length };
}

export interface HasilAkunAnggota {
  anggotaId: string;
  nama: string;
  email: string;
  userId: string;
  jenis: "dibuat" | "ditautkan";
  terkirim: boolean;
  /** Email gagal (akun tetap dibuat). */
  galat: string | null;
  jalur: JalurEmail | null;
}

async function pastikanPeranAnggota(db: Parameters<typeof organisasiRepo>[0], userId: string) {
  const o = organisasiRepo(db);
  const today = hariIni();
  const ada = (await o.listPeran(userId)).some((p) => p.role === "Anggota" && peranBerlaku(p, today));
  if (!ada) await o.insertPeran({ userId, role: "Anggota", bidangId: null, periodeId: null, mulai: today, selesai: null });
}

/** Inti pembuatan akun untuk satu Anggota (tanpa cek izin; pemanggil sudah memeriksa). */
async function buatAkunInti(user: Actor, a: AnggotaRecord, emailMasukan: string | null): Promise<HasilAkunAnggota> {
  if (a.userId) throw new AksiDitolakError(`${a.nama} sudah punya akun.`);
  if (a.status === "pendaftar") throw new AksiDitolakError(`${a.nama} masih Pendaftar. Buat akunnya lewat tombol Catat pelantikan di halaman Pendaftar.`);
  if (a.status === "alumni") throw new AksiDitolakError(`${a.nama} sudah alumni, jadi tidak dibuatkan akun.`);
  const email = (emailMasukan ?? a.email ?? "").trim().toLowerCase();
  if (!email) throw new AksiDitolakError(`Ketik email ${a.nama} terlebih dahulu.`, "email");
  if (!emailValid.safeParse(email).success) throw new AksiDitolakError(`Email ${a.nama} tidak valid.`, "email");

  const org = organisasiRepo();
  const ada = await org.findAkunByEmail(email);
  if (ada) {
    const pemilik = await anggotaRepo().findByUserId(ada.id);
    if (pemilik) throw new AksiDitolakError(`Email ${email} sudah dipakai akun ${pemilik.nama}.`, "email");
    await withTransaction(async (u) => {
      await anggotaRepo(u.db).update(a.id, { userId: ada.id, email });
      await pastikanPeranAnggota(u.db, ada.id);
      await u.audit({ pelakuId: user.id, aksi: "akun_ditautkan_anggota", entitas: "anggota", entitasId: a.id, sebelum: { userId: null, email: a.email }, sesudah: { userId: ada.id, email } });
    });
    return { anggotaId: a.id, nama: a.nama, email, userId: ada.id, jenis: "ditautkan", terkirim: false, galat: null, jalur: null };
  }

  const undang = await undangAkunBaru({ email, nama: a.nama });
  await withTransaction(async (u) => {
    await organisasiRepo(u.db).insertAkun({ id: undang.userId, email, nama: a.nama, status: "aktif" });
    await pastikanPeranAnggota(u.db, undang.userId);
    await anggotaRepo(u.db).update(a.id, { userId: undang.userId, email });
    await u.audit({
      pelakuId: user.id,
      aksi: "akun_anggota_dibuat",
      entitas: "anggota",
      entitasId: a.id,
      sebelum: { userId: null, email: a.email },
      sesudah: { userId: undang.userId, email, undangan: undang.terkirim ? "terkirim" : undang.jalur === "demo" ? "mode demo" : "gagal" },
    });
  });
  return { anggotaId: a.id, nama: a.nama, email, userId: undang.userId, jenis: "dibuat", terkirim: undang.terkirim, galat: undang.galat, jalur: undang.jalur };
}

/** "Buat akun & kirim undangan" di detail Anggota. Email kosong = pakai email buku induk. */
export async function buatAkunAnggota(user: Actor, input: unknown): Promise<HasilAkunAnggota> {
  await izinkan(user);
  const v = parseInput(buatAkunAnggotaSchema, input);
  const a = await anggotaRepo().get(v.anggotaId);
  if (!a) throw new TidakDitemukanError("Anggota tidak ditemukan.");
  return buatAkunInti(user, a, v.email);
}

export interface HasilMassal {
  dibuat: HasilAkunAnggota[];
  ditautkan: HasilAkunAnggota[];
  /** Akun dibuat tetapi email undangan gagal; kirim ulang dari Pengguna & Peran. */
  emailGagal: HasilAkunAnggota[];
  dilewati: { nama: string; alasan: string }[];
  /** Belum diproses karena batas kirim email tercapai. */
  belumDiproses: string[];
}

/**
 * Buat akun untuk banyak Anggota sekaligus. Anggota yang sudah punya akun dilewati. Setiap orang
 * diproses dalam transaksinya sendiri; bila batas kirim email tercapai, sisanya dihentikan.
 * `email_<anggotaId>` mengisi email bagi Anggota yang belum punya email di buku induk.
 */
export async function buatAkunMassal(user: Actor, input: Record<string, string>): Promise<HasilMassal> {
  await izinkan(user);
  const { pilih } = parseInput(buatAkunMassalSchema, input);
  const hasil: HasilMassal = { dibuat: [], ditautkan: [], emailGagal: [], dilewati: [], belumDiproses: [] };
  const ids = [...new Set(pilih)];
  for (let i = 0; i < ids.length; i++) {
    const a = await anggotaRepo().get(ids[i]!);
    if (!a) continue;
    if (a.userId) {
      hasil.dilewati.push({ nama: a.nama, alasan: "Sudah punya akun" });
      continue;
    }
    const emailBaru = input[`email_${a.id}`]?.trim() || null;
    try {
      const r = await buatAkunInti(user, a, emailBaru);
      if (r.jenis === "ditautkan") hasil.ditautkan.push(r);
      else if (r.galat) hasil.emailGagal.push(r);
      else hasil.dibuat.push(r);
    } catch (error) {
      if (error instanceof BatasKirimError) {
        hasil.dilewati.push({ nama: a.nama, alasan: error.message });
        for (const sisa of ids.slice(i + 1)) {
          const s = await anggotaRepo().get(sisa);
          if (s && !s.userId) hasil.belumDiproses.push(s.nama);
        }
        break;
      }
      if (error instanceof AksiDitolakError || error instanceof TidakDitemukanError) {
        hasil.dilewati.push({ nama: a.nama, alasan: error.message });
        continue;
      }
      throw error;
    }
  }
  return hasil;
}

/**
 * Catat orang baru di buku induk sekaligus membuat akunnya ("Tambah pengguna" → Anggota baru).
 * Racana mengikuti jenis kelamin seperti formulir pendaftaran. NIM opsional (sudah huruf besar dari
 * skema); NIM yang sudah terdaftar ditolak sebelum apa pun disimpan, sama seperti formulir buku induk.
 */
export async function catatAnggotaDanBuatAkun(
  user: Actor,
  v: { nama: string; nim: string | null; email: string; jenisKelamin: JenisKelamin; jenjang: Jenjang },
): Promise<HasilAkunAnggota> {
  await izinkan(user);
  if (await organisasiRepo().findAkunByEmail(v.email)) throw new AksiDitolakError("Email ini sudah dipakai akun lain. Cari namanya di daftar pengguna.", "email");
  if (v.nim && (await anggotaRepo().findByNims([v.nim])).length > 0) throw new AksiDitolakError("NIM sudah terdaftar — gunakan NIM lain atau buka data anggota tersebut.", "nim");
  const baru: AnggotaBaru = {
    userId: null,
    nama: v.nama,
    nim: v.nim,
    jenisKelamin: v.jenisKelamin,
    racana: v.jenisKelamin === "L" ? "stk" : "ipk",
    fakultas: null,
    angkatan: null,
    kontak: null,
    email: v.email,
    jenjang: v.jenjang,
    tglPelantikanTamu: null,
    tglPelantikanCalon: null,
    tglPelantikanPandega: null,
    bidangId: null,
    status: "aktif",
    alasanBerakhir: null,
    daftarUlangPeriodeId: null,
  };
  const rec = await withTransaction(async (u) => {
    const r = await anggotaRepo(u.db).insert(baru);
    await u.audit({ pelakuId: user.id, aksi: "anggota_dibuat", entitas: "anggota", entitasId: r.id, sesudah: r });
    return r;
  });
  try {
    return await buatAkunInti(user, rec, v.email);
  } catch (error) {
    // Undangan gagal: data Anggota tetap tersimpan agar bisa dicoba lagi dari detail Anggota.
    if (error instanceof AksiDitolakError) {
      throw new AksiDitolakError(`${v.nama} sudah dicatat di buku induk, tetapi akunnya belum dibuat. ${error.message}`, error.field);
    }
    throw error;
  }
}

/** Ringkasan untuk tombol di daftar Anggota: berapa yang belum punya akun. */
export async function jumlahTanpaAkun(): Promise<number> {
  return (await anggotaRepo().listAll({ status: ["aktif", "nonaktif"] })).filter((a) => !a.userId).length;
}
