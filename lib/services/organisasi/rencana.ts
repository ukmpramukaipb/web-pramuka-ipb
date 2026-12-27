/**
 * Rencana Ganti Kepengurusan: bentuk data, nilai bawaan, dan perhitungan "apa yang berubah".
 * Modul murni (tanpa I/O) agar dipakai service, Client Component wizard, dan pengujian.
 *
 * Rencana disimpan di `pengaturan_sistem` kunci `rencana_kepengurusan` (draf atau terjadwal).
 * Orang di susunan pengurus dirujuk dengan ID Anggota; Admin Sistem dirujuk dengan ID akun.
 */
import { ROLE_LABELS, type Role } from "@/lib/authz/roles";

export const JABATAN_INTI = ["Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara"] as const;
export type JabatanInti = (typeof JABATAN_INTI)[number];

/** Kode bidang yang stafnya mendapat Peran Staf Huminfo (hak kelola konten publik). */
export const KODE_HUMINFO = "huminfo";

export interface RencanaBidang {
  /** Kode sistem; kosong = dibuat dari nama saat diaktifkan. */
  kode: string;
  nama: string;
  /** ID Anggota kepala bidang. */
  kepala: string | null;
  /** ID Anggota staf bidang. */
  staf: string[];
}

export interface RencanaKepengurusan {
  versi: 1;
  status: "draf" | "terjadwal";
  periode: { nama: string; mulai: string; selesai: string };
  inti: Record<JabatanInti, string | null>;
  bidang: RencanaBidang[];
  /** Serah terima Admin Sistem (ID akun). */
  admin: { tambah: string[]; lepas: string[] };
  disusunOleh: string | null;
  /** ISO */
  diubahPada: string;
  dijadwalkanOleh: string | null;
  /** Aktivasi terjadwal yang gagal; rencana kembali menjadi draf. */
  galatAktivasi: { pada: string; pesan: string } | null;
}

/** Bagian rencana yang diisi lewat wizard. */
export type IsiRencana = Pick<RencanaKepengurusan, "periode" | "inti" | "bidang" | "admin">;

export const INTI_KOSONG: Record<JabatanInti, string | null> = { Ketua_DR: null, Pemangku_Adat: null, Sekretaris: null, Bendahara: null };

/** Saran nama dan tanggal Periode berikut: mulai sehari setelah Periode aktif berakhir, lama satu tahun. */
export function saranPeriode(akhirAktif: string | undefined, hariIni: string): RencanaKepengurusan["periode"] {
  const hari = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const mulai = akhirAktif && akhirAktif >= hariIni ? hari(akhirAktif, 1) : hariIni;
  const y = Number(mulai.slice(0, 4));
  return { nama: `${y}/${y + 1}`, mulai, selesai: hari(`${y + 1}${mulai.slice(4)}`, -1) };
}

/* ---------------- Perhitungan perubahan ---------------- */

export interface OrangSaatIni {
  anggotaId: string;
  userId: string | null;
  nama: string;
  /** Bidang Anggota (ID Bidang, periode mana pun). */
  bidangId: string | null;
}

export interface KeadaanSaatIni {
  hariIni: string;
  periodeAktif: { id: string; nama: string; mulai: string } | null;
  namaPeriode: readonly string[];
  /** Bidang Periode aktif. */
  bidangAktif: readonly { id: string; kode: string; nama: string }[];
  /** Peran yang berlaku hari ini. */
  peran: readonly { userId: string; role: Role; bidangId: string | null }[];
  akun: readonly { id: string; nama: string; status: "aktif" | "nonaktif" }[];
  /** Anggota aktif (calon pengurus). */
  anggota: readonly OrangSaatIni[];
  /** Nama untuk akun yang tertaut ke Anggota nonaktif/alumni (agar tetap tampil di daftar). */
  namaUser?: ReadonlyMap<string, string>;
}

export type KeadaanBaris = "baru" | "berganti" | "tetap" | "selesai";

export interface BarisPerubahan {
  kunci: string;
  nama: string;
  sebelum: string[];
  sesudah: string[];
  keadaan: KeadaanBaris;
}

export interface Masalah {
  tingkat: "blokir" | "peringatan";
  pesan: string;
  /** Langkah wizard tempat masalah diperbaiki. */
  langkah: 1 | 2;
}

export interface Perubahan {
  baris: BarisPerubahan[];
  tetap: { anggota: number; pembina: number };
  admin: { sebelum: string[]; sesudah: string[] };
  /** Peran Ketua Reka Kerja yang ikut berakhir. */
  rekaKerjaBerakhir: number;
  masalah: Masalah[];
  /** Orang terpilih yang belum punya akun (harus dibuatkan dulu). */
  tanpaAkun: { anggotaId: string; nama: string }[];
}

const LINTAS: readonly Role[] = ["Anggota", "Pembina", "Admin_Sistem"];
const TGL = /^\d{4}-\d{2}-\d{2}$/;

export function labelBidang(nama: string): string {
  return nama.replace(/^Bidang\s+/i, "");
}

const URUT_KEADAAN: Record<KeadaanBaris, number> = { baru: 0, berganti: 1, tetap: 2, selesai: 3 };

/** Bandingkan susunan sekarang dengan rencana. Tidak melempar; semua kendala masuk `masalah`. */
export function hitungPerubahan(r: IsiRencana, k: KeadaanSaatIni): Perubahan {
  const masalah: Masalah[] = [];
  const blokir = (pesan: string, langkah: 1 | 2) => masalah.push({ tingkat: "blokir", pesan, langkah });
  const ingat = (pesan: string, langkah: 1 | 2) => masalah.push({ tingkat: "peringatan", pesan, langkah });

  // Langkah 1: Periode.
  const p = r.periode;
  if (!p.nama.trim()) blokir("Isi nama periode, misalnya 2026/2027.", 1);
  else if (k.namaPeriode.some((n) => n.toLowerCase() === p.nama.trim().toLowerCase())) blokir(`Nama periode ${p.nama.trim()} sudah dipakai. Pilih nama lain.`, 1);
  if (!TGL.test(p.mulai) || !TGL.test(p.selesai)) blokir("Isi tanggal mulai dan tanggal selesai periode.", 1);
  else {
    if (p.selesai <= p.mulai) blokir("Tanggal selesai harus setelah tanggal mulai.", 1);
    if (k.periodeAktif && p.mulai <= k.periodeAktif.mulai) blokir(`Tanggal mulai harus setelah ${k.periodeAktif.mulai}, yaitu mulai periode ${k.periodeAktif.nama}.`, 1);
  }

  // Langkah 2: susunan.
  const anggota = new Map(k.anggota.map((a) => [a.anggotaId, a]));
  const namaOrang = (id: string) => anggota.get(id)?.nama ?? "Anggota tidak dikenal";
  const sesudah = new Map<string, Set<string>>();
  const tambah = (anggotaId: string, label: string) => {
    if (!sesudah.has(anggotaId)) sesudah.set(anggotaId, new Set());
    sesudah.get(anggotaId)!.add(label);
  };
  const dipakaiInti = new Map<string, string[]>();
  for (const j of JABATAN_INTI) {
    const id = r.inti[j];
    if (!id) {
      if (j === "Ketua_DR") blokir("Pilih Ketua Dewan Racana.", 2);
      else ingat(`${ROLE_LABELS[j]} belum dipilih. Bisa diisi nanti lewat Pengguna & Peran.`, 2);
      continue;
    }
    tambah(id, ROLE_LABELS[j]);
    dipakaiInti.set(id, [...(dipakaiInti.get(id) ?? []), ROLE_LABELS[j]]);
  }
  for (const [id, jab] of dipakaiInti) if (jab.length > 1) ingat(`${namaOrang(id)} memegang ${jab.length} jabatan inti sekaligus (${jab.join(", ")}).`, 2);

  const namaBidang = new Set<string>();
  const kepalaDi = new Map<string, string[]>();
  r.bidang.forEach((b, i) => {
    const nama = b.nama.trim();
    if (!nama) {
      blokir(`Bidang nomor ${i + 1} belum diberi nama.`, 2);
      return;
    }
    if (namaBidang.has(nama.toLowerCase())) blokir(`Ada dua bidang bernama ${nama}.`, 2);
    namaBidang.add(nama.toLowerCase());
    if (b.kepala) {
      tambah(b.kepala, `Kepala Bidang ${labelBidang(nama)}`);
      kepalaDi.set(b.kepala, [...(kepalaDi.get(b.kepala) ?? []), labelBidang(nama)]);
    } else ingat(`Kepala Bidang ${labelBidang(nama)} belum dipilih.`, 2);
    for (const s of b.staf) if (s !== b.kepala) tambah(s, `Staf ${labelBidang(nama)}`);
  });
  for (const [id, bid] of kepalaDi) if (bid.length > 1) ingat(`${namaOrang(id)} menjadi kepala ${bid.length} bidang (${bid.join(", ")}).`, 2);

  // Yang mendapat Peran (inti dan kepala bidang) wajib punya akun. Staf cukup dipindah bidangnya;
  // staf Huminfo tanpa akun belum mendapat hak kelola berita sampai akunnya dibuat.
  const butuhAkun = new Set<string>([...JABATAN_INTI.flatMap((j) => (r.inti[j] ? [r.inti[j]!] : [])), ...r.bidang.flatMap((b) => (b.kepala ? [b.kepala] : []))]);
  const tanpaAkun: Perubahan["tanpaAkun"] = [];
  const stafHuminfoTanpaAkun: string[] = [];
  for (const id of sesudah.keys()) {
    const a = anggota.get(id);
    if (!a) blokir("Ada orang di susunan yang tidak lagi tercatat sebagai Anggota aktif. Pilih ulang orangnya.", 2);
    else if (!a.userId && butuhAkun.has(id)) tanpaAkun.push({ anggotaId: id, nama: a.nama });
    else if (!a.userId && r.bidang.some((b) => b.kode === KODE_HUMINFO && b.staf.includes(id))) stafHuminfoTanpaAkun.push(a.nama);
  }
  if (tanpaAkun.length) {
    blokir(`${tanpaAkun.length} pengurus belum punya akun: ${tanpaAkun.map((t) => t.nama).join(", ")}. Buatkan akunnya dulu.`, 2);
  }
  if (stafHuminfoTanpaAkun.length) {
    ingat(`Staf Huminfo yang belum punya akun (${stafHuminfoTanpaAkun.join(", ")}) baru bisa mengelola berita setelah akunnya dibuat.`, 2);
  }

  // Susunan sekarang (Peran kepengurusan + keanggotaan bidang aktif).
  const akunAktif = new Map(k.akun.map((a) => [a.id, a]));
  const bidangAktif = new Map(k.bidangAktif.map((b) => [b.id, b]));
  const anggotaPerUser = new Map(k.anggota.filter((a) => a.userId).map((a) => [a.userId!, a.anggotaId]));
  const sebelum = new Map<string, Set<string>>();
  const namaKunci = new Map<string, string>();
  const tambahSebelum = (kunci: string, nama: string, label: string) => {
    if (!sebelum.has(kunci)) sebelum.set(kunci, new Set());
    sebelum.get(kunci)!.add(label);
    namaKunci.set(kunci, nama);
  };
  let rekaKerjaBerakhir = 0;
  for (const pr of k.peran) {
    if (LINTAS.includes(pr.role)) continue;
    const akun = akunAktif.get(pr.userId);
    const kunci = anggotaPerUser.get(pr.userId) ?? `akun:${pr.userId}`;
    const nama = akun?.nama ?? k.namaUser?.get(pr.userId) ?? "Pengguna";
    if (pr.role === "Kepala_Bidang") tambahSebelum(kunci, nama, `Kepala Bidang ${labelBidang(bidangAktif.get(pr.bidangId ?? "")?.nama ?? "lain")}`);
    else if (pr.role === "Staf_Huminfo") tambahSebelum(kunci, nama, "Staf Huminfo");
    else {
      if (pr.role === "Ketua_Reka_Kerja") rekaKerjaBerakhir++;
      tambahSebelum(kunci, nama, ROLE_LABELS[pr.role]);
    }
  }
  for (const a of k.anggota) {
    const b = a.bidangId ? bidangAktif.get(a.bidangId) : undefined;
    if (!b) continue;
    const label = `Staf ${labelBidang(b.nama)}`;
    const sudahKepala = sebelum.get(a.anggotaId)?.has(`Kepala Bidang ${labelBidang(b.nama)}`);
    if (!sudahKepala) tambahSebelum(a.anggotaId, a.nama, label);
  }
  if (rekaKerjaBerakhir) ingat(`${rekaKerjaBerakhir} Peran Ketua Reka Kerja ikut berakhir. Tetapkan ulang dari halaman Kegiatan bila kegiatannya masih berjalan.`, 2);

  const kunciSemua = new Set([...sebelum.keys(), ...sesudah.keys()]);
  const baris: BarisPerubahan[] = [...kunciSemua].map((kunci) => {
    const s = [...(sebelum.get(kunci) ?? [])].sort();
    const d = [...(sesudah.get(kunci) ?? [])].sort();
    const keadaan: KeadaanBaris = s.length === 0 ? "baru" : d.length === 0 ? "selesai" : s.join("|") === d.join("|") ? "tetap" : "berganti";
    return { kunci, nama: namaKunci.get(kunci) ?? namaOrang(kunci), sebelum: s, sesudah: d, keadaan };
  });
  baris.sort((x, y) => URUT_KEADAAN[x.keadaan] - URUT_KEADAAN[y.keadaan] || x.nama.localeCompare(y.nama, "id"));

  // Admin Sistem: tidak boleh habis.
  const adminSebelum = [...new Set(k.peran.filter((pr) => pr.role === "Admin_Sistem" && akunAktif.get(pr.userId)?.status === "aktif").map((pr) => pr.userId))];
  const adminSesudah = [...new Set([...adminSebelum.filter((id) => !r.admin.lepas.includes(id)), ...r.admin.tambah.filter((id) => akunAktif.get(id)?.status === "aktif")])];
  for (const id of r.admin.tambah) if (akunAktif.get(id)?.status !== "aktif") blokir("Admin Sistem baru harus akun yang aktif.", 2);
  if (adminSesudah.length === 0) blokir("Harus ada minimal satu Admin Sistem. Pilih penerus Admin Sistem sebelum melepas yang lama.", 2);
  const namaAkun = (id: string) => akunAktif.get(id)?.nama ?? "Pengguna";

  const tetapAnggota = new Set(k.peran.filter((pr) => pr.role === "Anggota").map((pr) => pr.userId)).size;
  const tetapPembina = new Set(k.peran.filter((pr) => pr.role === "Pembina").map((pr) => pr.userId)).size;

  return {
    baris,
    tetap: { anggota: tetapAnggota, pembina: tetapPembina },
    admin: { sebelum: adminSebelum.map(namaAkun).sort(), sesudah: adminSesudah.map(namaAkun).sort() },
    rekaKerjaBerakhir,
    masalah,
    tanpaAkun,
  };
}

export function adaBlokir(p: Pick<Perubahan, "masalah">): boolean {
  return p.masalah.some((m) => m.tingkat === "blokir");
}
