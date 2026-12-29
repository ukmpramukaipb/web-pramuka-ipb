/**
 * Status Sistem (PURE): bentuk catatan yang disimpan di `pengaturan_sistem` kunci `status_sistem`
 * dan aturan penilaian "lampu" (baik / perhatian / masalah / info) dalam bahasa awam.
 * Tidak ada akses data di sini sehingga aturan dapat diuji langsung.
 */
import { NAMA_PENYEDIA_EMAIL, type PenyediaEmail } from "@/lib/notif/types";

/** Kunci baris `pengaturan_sistem` tempat seluruh catatan Status Sistem disimpan (tanpa migrasi). */
export const KUNCI_STATUS_SISTEM = "status_sistem";

export type NamaJob = "harian" | "tick";

export type HasilJob = "berhasil" | "sebagian_gagal" | "gagal";

/** Catatan satu kali jalannya job terjadwal (hanya yang terakhir yang disimpan). */
export interface CatatanJob {
  mulai: string;
  selesai: string;
  durasiMs: number;
  hasil: HasilJob;
  /** Ringkasan singkat untuk manusia, mis. "3 email terkirim, 1 pengingat diterbitkan". */
  ringkasan: string;
  /** Galat pertama (dipotong), bila ada. */
  galat: string | null;
  /** Pemicu: Vercel Cron, GitHub Actions, cron-job.org, atau lainnya. */
  sumber: string | null;
  /** Waktu terakhir job selesai tanpa galat. */
  terakhirBerhasil: string | null;
}

export interface CatatanCadangan {
  waktu: string;
  olehNama: string;
  jumlahTabel: number;
  jumlahBaris: number;
  ukuranByte: number;
}

export interface CatatanEmailUji {
  waktu: string;
  ke: string;
  ok: boolean;
  pesan: string;
  /** Layanan yang mengirim email uji (catatan lama tidak punya). */
  penyedia?: PenyediaEmail;
  /** Terisi bila Brevo gagal sehingga email uji dikirim lewat Resend (cadangan): galat Brevo, dipotong. */
  galatUtama?: string;
}

/**
 * Isi `status_sistem`. Kunci tingkat atas sengaja datar agar pembaruan memakai penggabungan jsonb
 * (`nilai || patch`) yang atomik: dua job yang selesai bersamaan tidak saling menimpa.
 */
export interface StatusSistemTersimpan {
  job_harian?: CatatanJob;
  job_tick?: CatatanJob;
  cadangan?: CatatanCadangan;
  email_uji?: CatatanEmailUji;
}

export const KUNCI_JOB: Record<NamaJob, "job_harian" | "job_tick"> = { harian: "job_harian", tick: "job_tick" };

/* ---------------- Ambang ---------------- */

/** Job harian dianggap terlambat bila tidak berjalan lebih dari 26 jam (jadwal 06.00 WIB + kelonggaran). */
export const BATAS_HARIAN_MS = 26 * 3_600_000;
/** Pemicu 15 menit dianggap berhenti bila tidak berjalan lebih dari 1 jam. */
export const BATAS_TICK_MS = 3_600_000;
/** Pengingat unduh cadangan setelah 30 hari. */
export const BATAS_CADANGAN_MS = 30 * 86_400_000;
/** Email yang menunggu lebih dari 2 jam berarti antrean tidak diproses. */
export const BATAS_ANTREAN_MS = 2 * 3_600_000;
/** Kuota Storage Supabase Free: 1 GB. */
export const KUOTA_STORAGE_BYTE = 1024 ** 3;

/* ---------------- Tautan panduan ---------------- */

/** Jangkar bagian di docs/PANDUAN-PENGELOLA.md (slug judul gaya GitHub). */
export const PANDUAN = {
  modeDemo: "situs-masih-mode-demo",
  situsMati: "situs-tidak-bisa-dibuka",
  supabaseDijeda: "proyek-supabase-dijeda",
  email: "email-tidak-sampai",
  layananEmail: "layanan-email-brevo-dan-resend",
  storage: "penyimpanan-berkas-penuh",
  cronTidakJalan: "tugas-terjadwal-tidak-berjalan",
  pemicu: "pemicu-15-menit-untuk-pengingat-dan-email",
  cadangan: "mengunduh-cadangan-data",
  cadanganOtomatis: "cadangan-otomatis-mingguan",
  variabel: "variabel-lingkungan",
  pembaruan: "memperbarui-situs-dengan-aman",
  bulanan: "daftar-periksa-bulanan",
} as const;

export type BagianPanduan = (typeof PANDUAN)[keyof typeof PANDUAN];

export const URL_PANDUAN = "/pengurus/admin/status/panduan";

export function tautanPanduan(bagian: BagianPanduan): string {
  return `${URL_PANDUAN}#${bagian}`;
}

/* ---------------- Penilaian ---------------- */

export type Tingkat = "baik" | "perhatian" | "masalah" | "info";

export interface Penilaian {
  tingkat: Tingkat;
  /** Label lampu singkat, mis. "Berjalan", "Terlambat". */
  label: string;
  /** Satu-dua kalimat keadaan sekarang. */
  ringkasan: string;
  /** Apa yang harus dilakukan, bila ada. */
  tindakan?: string;
  panduan?: BagianPanduan;
}

const p = (tingkat: Tingkat, label: string, ringkasan: string, tindakan?: string, panduan?: BagianPanduan): Penilaian => ({ tingkat, label, ringkasan, tindakan, panduan });

/** "3 menit", "5 jam", "2 hari" (pembulatan ke bawah). */
export function lamaWaktu(ms: number): string {
  const menit = Math.max(0, Math.floor(ms / 60_000));
  if (menit < 1) return "kurang dari 1 menit";
  if (menit < 60) return `${menit} menit`;
  const jam = Math.floor(menit / 60);
  if (jam < 48) return `${jam} jam`;
  return `${Math.floor(jam / 24)} hari`;
}

export interface KonteksMode {
  /** Mode data aplikasi. */
  dataMode: "db" | "demo";
  /** Mode autentikasi (`supabase` tanpa DATABASE_URL = konfigurasi setengah jadi). */
  authMode: "supabase" | "demo" | "unconfigured";
  /** Situs demo yang dibuka untuk umum (ALLOW_DEMO_MODE=true / produksi). */
  demoPublik: boolean;
}

export function nilaiMode(k: KonteksMode): Penilaian {
  if (k.dataMode === "db") return p("baik", "Sungguhan", "Data tersimpan di basis data Supabase dan tidak hilang saat situs dimulai ulang.");
  if (k.authMode === "supabase") {
    return p(
      "masalah",
      "Belum lengkap",
      "Login memakai Supabase, tetapi alamat basis data (DATABASE_URL) belum diisi, sehingga data masih disimpan sementara.",
      "Isi DATABASE_URL di Vercel, lalu deploy ulang.",
      PANDUAN.variabel,
    );
  }
  if (k.demoPublik) {
    return p(
      "masalah",
      "Mode demo",
      "Situs ini terbuka untuk umum dalam mode demo. Akun demo bisa dipakai siapa saja, dan data hilang setiap kali server dimulai ulang.",
      "Jangan pakai untuk data anggota sungguhan. Sambungkan Supabase dan hapus ALLOW_DEMO_MODE di Vercel sebelum dipakai organisasi.",
      PANDUAN.modeDemo,
    );
  }
  return p("info", "Mode demo", "Situs berjalan dalam mode demo di komputer pengembang. Data contoh disimpan di memori.");
}

export type HasilPing = { ok: true; ms: number } | { ok: false; galat: string } | null;

export function nilaiDatabase(dataMode: "db" | "demo", ping: HasilPing): Penilaian {
  if (dataMode === "demo" || !ping) return p("info", "Tidak dipakai", "Mode demo tidak memakai basis data.");
  if (ping.ok) return p("baik", "Tersambung", `Basis data menjawab dalam ${ping.ms} ms.`);
  return p(
    "masalah",
    "Tidak tersambung",
    `Basis data tidak dapat dihubungi (${ping.galat}).`,
    "Buka dasbor Supabase. Bila proyek berstatus Paused, tekan Restore project lalu tunggu beberapa menit.",
    PANDUAN.supabaseDijeda,
  );
}

export interface KonteksEmail {
  kunciTerisi: boolean;
  /** Layanan yang kuncinya terisi, urut prioritas (Brevo utama, Resend cadangan). */
  penyedia: readonly PenyediaEmail[];
  pengirim: string;
  pengirimBawaan: boolean;
  pengirimValid: boolean;
  dataMode: "db" | "demo";
}

/** Layanan email yang terpasang dalam bahasa awam, mis. "Brevo (utama), Resend (cadangan)". */
export function uraianPenyedia(penyedia: readonly PenyediaEmail[]): string {
  if (penyedia.length === 0) return "belum diatur";
  if (penyedia.length === 1) return penyedia[0] === "brevo" ? "Brevo (tanpa cadangan)" : NAMA_PENYEDIA_EMAIL[penyedia[0]!];
  return penyedia.map((x, i) => `${NAMA_PENYEDIA_EMAIL[x]} (${i === 0 ? "utama" : "cadangan"})`).join(", ");
}

/** Hasil email uji dalam satu frasa, mis. "terkirim lewat Resend (cadangan)". */
export function uraianEmailUji(uji: CatatanEmailUji): string {
  if (!uji.ok) return uji.pesan;
  if (!uji.penyedia) return "terkirim";
  return `terkirim lewat ${NAMA_PENYEDIA_EMAIL[uji.penyedia]}${uji.galatUtama ? " (cadangan, karena Brevo gagal)" : ""}`;
}

export function nilaiEmail(k: KonteksEmail, uji: CatatanEmailUji | undefined): Penilaian {
  if (!k.kunciTerisi) {
    return p(
      k.dataMode === "db" ? "masalah" : "info",
      "Belum diatur",
      "Email tidak dikirim karena BREVO_API_KEY dan RESEND_API_KEY kosong. Notifikasi di dalam aplikasi tetap berjalan; email yang tertunda ditandai \"tidak dikirim\".",
      k.dataMode === "db" ? "Buat kunci API di Brevo (utama) dan Resend (cadangan), isi BREVO_API_KEY, RESEND_API_KEY, dan EMAIL_FROM di Vercel, kemudian deploy ulang." : undefined,
      PANDUAN.email,
    );
  }
  if (!k.pengirimValid) {
    return p("masalah", "Pengirim salah", `Format EMAIL_FROM tidak valid: "${k.pengirim}". Contoh yang benar: Pramuka IPB <notifikasi@domain-anda.id>.`, "Perbaiki EMAIL_FROM di Vercel lalu deploy ulang.", PANDUAN.email);
  }
  if (uji && !uji.ok) {
    return p("masalah", "Uji gagal", `Email uji terakhir ke ${uji.ke} gagal: ${uji.pesan}`, "Periksa kunci API dan domain pengirim di Brevo dan Resend (domain harus terautentikasi atau Verified).", PANDUAN.email);
  }
  if (uji?.ok && uji.galatUtama) {
    return p(
      "perhatian",
      "Memakai cadangan",
      `Email uji terakhir ke ${uji.ke} terkirim lewat Resend (cadangan, 100 email per hari) karena Brevo gagal: ${uji.galatUtama.replace(/^Brevo:\s*/, "")}`,
      "Periksa Brevo: kunci API, kuota harian, pembatasan IP, dan domain pengirim. Setelah diperbaiki, kirim email uji lagi.",
      PANDUAN.layananEmail,
    );
  }
  if (k.pengirimBawaan) {
    return p(
      "perhatian",
      "Pengirim bawaan",
      `EMAIL_FROM kosong, jadi email dikirim dari ${k.pengirim}. Alamat ini hanya diterima bila domainnya sudah diverifikasi di akun Brevo atau Resend organisasi.`,
      "Isi EMAIL_FROM dengan alamat di domain yang sudah diverifikasi di Brevo dan Resend, lalu kirim email uji.",
      PANDUAN.email,
    );
  }
  return p("baik", "Aktif", `Email dikirim lewat ${uraianPenyedia(k.penyedia)} dari ${k.pengirim}.${uji ? "" : " Kirim email uji untuk memastikan email sampai."}`);
}

export interface KonteksJob {
  dataMode: "db" | "demo";
  /** CRON_SECRET terisi. */
  rahasiaTerisi: boolean;
}

export function nilaiJobHarian(k: KonteksJob, c: CatatanJob | undefined, now: Date): Penilaian {
  if (!k.rahasiaTerisi && k.dataMode === "db") {
    return p(
      "masalah",
      "Tidak berjalan",
      "CRON_SECRET belum diisi, sehingga Vercel tidak bisa menjalankan tugas harian (tagihan iuran, skor keaktifan, pengingat).",
      "Isi CRON_SECRET di Vercel (teks acak minimal 32 karakter), lalu deploy ulang.",
      PANDUAN.cronTidakJalan,
    );
  }
  if (!c) {
    return k.dataMode === "db"
      ? p("perhatian", "Belum pernah", "Tugas harian belum pernah tercatat berjalan. Jadwalnya setiap hari pukul 06.00 WIB.", "Tunggu sampai besok pagi. Bila tetap kosong, buka Vercel > Settings > Cron Jobs.", PANDUAN.cronTidakJalan)
      : p("info", "Belum pernah", "Tugas harian belum berjalan sejak server demo dimulai.");
  }
  const umur = now.getTime() - new Date(c.mulai).getTime();
  if (umur > BATAS_HARIAN_MS) {
    return p(
      k.dataMode === "db" ? "masalah" : "info",
      "Terlambat",
      `Tugas harian terakhir berjalan ${lamaWaktu(umur)} lalu. Seharusnya berjalan setiap hari pukul 06.00 WIB.`,
      "Buka Vercel > Settings > Cron Jobs dan periksa log /api/cron/harian.",
      PANDUAN.cronTidakJalan,
    );
  }
  return nilaiHasilJob(c, umur, "Tugas harian");
}

export function nilaiJobTick(k: KonteksJob, c: CatatanJob | undefined, now: Date): Penilaian {
  if (!c) {
    return p(
      k.dataMode === "db" ? "perhatian" : "info",
      "Belum dipasang",
      "Pemicu 15 menit belum pernah berjalan. Tanpa pemicu ini, pengingat rapat dan email hanya diproses sekali sehari pukul 06.00 WIB.",
      k.dataMode === "db" ? "Pasang pemicu di cron-job.org (tanpa kode) atau aktifkan GitHub Actions." : undefined,
      PANDUAN.pemicu,
    );
  }
  const umur = now.getTime() - new Date(c.mulai).getTime();
  if (umur > BATAS_TICK_MS) {
    return p(
      k.dataMode === "db" ? "masalah" : "info",
      "Berhenti",
      `Pemicu 15 menit terakhir berjalan ${lamaWaktu(umur)} lalu${c.sumber ? ` (dari ${c.sumber})` : ""}. Pengingat dan email tertunda sampai tugas harian berikutnya.`,
      "Periksa cron-job.org atau tab Actions di GitHub: apakah jadwalnya dimatikan atau gagal?",
      PANDUAN.pemicu,
    );
  }
  return nilaiHasilJob(c, umur, "Pemicu 15 menit");
}

function nilaiHasilJob(c: CatatanJob, umur: number, nama: string): Penilaian {
  const kapan = `${nama} berjalan ${lamaWaktu(umur)} lalu${c.sumber ? ` (${c.sumber})` : ""}.`;
  if (c.hasil === "gagal") return p("masalah", "Gagal", `${kapan} Hasilnya gagal: ${c.galat ?? "tanpa keterangan"}.`, "Coba lagi nanti. Bila terus gagal, catat pesan ini dan hubungi pengembang.", PANDUAN.cronTidakJalan);
  if (c.hasil === "sebagian_gagal") return p("perhatian", "Sebagian gagal", `${kapan} ${c.ringkasan}. Langkah yang gagal: ${c.galat ?? "tanpa keterangan"}.`, "Bila terulang dua hari berturut-turut, hubungi pengembang.", PANDUAN.cronTidakJalan);
  return p("baik", "Berjalan", `${kapan} ${c.ringkasan}.`);
}

export interface KonteksOutbox {
  gagal: number;
  tidakDikirim: number;
  menunggu: number;
  menungguTertua: Date | null;
  emailSiap: boolean;
}

export function nilaiOutbox(k: KonteksOutbox, now: Date): Penilaian {
  if (k.gagal > 0) {
    return p("masalah", `${k.gagal} gagal`, `${k.gagal} email gagal terkirim setelah 4 kali mencoba.`, "Periksa alamat penerima dan pengaturan layanan email (Brevo dan Resend), lalu tekan Coba kirim ulang.", PANDUAN.email);
  }
  if (k.menungguTertua && now.getTime() - k.menungguTertua.getTime() > BATAS_ANTREAN_MS) {
    return p(
      "perhatian",
      "Tertahan",
      `${k.menunggu} email menunggu, yang tertua sejak ${lamaWaktu(now.getTime() - k.menungguTertua.getTime())} lalu. Antrean hanya diproses saat tugas terjadwal berjalan.`,
      "Pasang atau periksa pemicu 15 menit.",
      PANDUAN.pemicu,
    );
  }
  if (k.tidakDikirim > 0) {
    return p(
      k.emailSiap ? "perhatian" : "info",
      `${k.tidakDikirim} tidak dikirim`,
      `${k.tidakDikirim} email tidak dikirim karena email belum diatur saat itu.${k.emailSiap ? " Email sekarang sudah aktif; kirim ulang bila masih diperlukan." : ""}`,
      k.emailSiap ? "Tekan Coba kirim ulang pada email yang masih penting." : undefined,
      PANDUAN.email,
    );
  }
  return p("baik", "Lancar", k.menunggu > 0 ? `${k.menunggu} email menunggu giliran dikirim.` : "Tidak ada email yang gagal atau tertahan.");
}

export interface PemakaianBucket {
  bucket: string;
  jumlah: number;
  byte: number;
}

export type HasilStorage = { ok: true; bucket: PemakaianBucket[] } | { ok: false; galat: string } | null;

export function totalByte(bucket: readonly PemakaianBucket[]): number {
  return bucket.reduce((n, b) => n + b.byte, 0);
}

/** "512 KB", "12,4 MB", "1,02 GB" (format Indonesia). */
export function formatUkuran(byte: number): string {
  const f = (n: number, d: number) => n.toLocaleString("id-ID", { maximumFractionDigits: d, minimumFractionDigits: 0 });
  if (byte < 1024) return `${byte} B`;
  if (byte < 1024 ** 2) return `${f(byte / 1024, 0)} KB`;
  if (byte < 1024 ** 3) return `${f(byte / 1024 ** 2, 1)} MB`;
  return `${f(byte / 1024 ** 3, 2)} GB`;
}

export function nilaiStorage(dataMode: "db" | "demo", s: HasilStorage): Penilaian {
  if (dataMode === "demo" || !s) return p("info", "Mode demo", "Berkas mode demo disimpan di memori server dan tidak memakai kuota Supabase.");
  if (!s.ok) return p("perhatian", "Tidak terbaca", `Pemakaian Storage tidak dapat dihitung (${s.galat}).`, "Lihat pemakaian di dasbor Supabase > Storage.", PANDUAN.storage);
  const total = totalByte(s.bucket);
  const persen = Math.round((total / KUOTA_STORAGE_BYTE) * 100);
  const isi = `${formatUkuran(total)} dari 1 GB terpakai (${persen}%).`;
  if (persen >= 90) return p("masalah", "Hampir penuh", `${isi} Unggahan baru akan gagal bila penuh.`, "Hapus berkas lama yang tidak diperlukan atau naikkan paket Supabase.", PANDUAN.storage);
  if (persen >= 70) return p("perhatian", "Mulai penuh", isi, "Rencanakan pembersihan berkas lama dalam bulan ini.", PANDUAN.storage);
  return p("baik", "Lega", isi);
}

export function nilaiJeda(dataMode: "db" | "demo", tick: CatatanJob | undefined, harian: CatatanJob | undefined, now: Date): Penilaian {
  if (dataMode === "demo") return p("info", "Tidak berlaku", "Mode demo tidak memakai proyek Supabase.");
  const terakhir = [tick, harian].filter((c): c is CatatanJob => Boolean(c)).map((c) => new Date(c.mulai).getTime());
  const segar = terakhir.length > 0 ? now.getTime() - Math.max(...terakhir) : null;
  if (segar !== null && segar <= BATAS_HARIAN_MS) {
    return p("baik", "Tetap aktif", "Tugas terjadwal menyentuh basis data setiap hari, jadi Supabase Free tidak akan menjeda proyek karena sepi.");
  }
  return p(
    "perhatian",
    "Bisa dijeda",
    "Supabase Free menjeda proyek setelah 7 hari tanpa aktivitas (mis. libur semester). Saat dijeda, login dan halaman berisi data tidak bisa dibuka.",
    "Pastikan tugas harian atau pemicu 15 menit berjalan. Bila sudah terlanjur dijeda, tekan Restore di dasbor Supabase.",
    PANDUAN.supabaseDijeda,
  );
}

export function nilaiCadangan(dataMode: "db" | "demo", c: CatatanCadangan | undefined, now: Date): Penilaian {
  if (!c) {
    return p(
      dataMode === "db" ? "perhatian" : "info",
      "Belum pernah",
      "Cadangan lengkap belum pernah diunduh dari halaman Cadangan Data.",
      dataMode === "db" ? "Unduh cadangan sekarang dan simpan di Google Drive organisasi." : undefined,
      PANDUAN.cadangan,
    );
  }
  const umur = now.getTime() - new Date(c.waktu).getTime();
  const isi = `Cadangan terakhir diunduh ${lamaWaktu(umur)} lalu oleh ${c.olehNama}.`;
  if (umur > BATAS_CADANGAN_MS) {
    return p(dataMode === "db" ? "perhatian" : "info", "Sudah lama", `${isi} Sebaiknya diunduh setiap bulan.`, "Unduh cadangan baru dan simpan di Google Drive organisasi.", PANDUAN.cadangan);
  }
  return p("baik", "Terbaru", isi);
}

/** Urutan keparahan untuk ringkasan di atas halaman. */
export const BOBOT_TINGKAT: Record<Tingkat, number> = { masalah: 3, perhatian: 2, info: 1, baik: 0 };

export function ringkasTingkat(daftar: readonly Penilaian[]): { tingkat: Tingkat; masalah: number; perhatian: number } {
  const masalah = daftar.filter((x) => x.tingkat === "masalah").length;
  const perhatian = daftar.filter((x) => x.tingkat === "perhatian").length;
  return { tingkat: masalah ? "masalah" : perhatian ? "perhatian" : "baik", masalah, perhatian };
}

/** Kenali pemicu dari User-Agent agar Admin tahu jadwal mana yang berjalan. */
export function sumberPemicu(userAgent: string | null | undefined): string | null {
  const ua = (userAgent ?? "").toLowerCase();
  if (!ua) return null;
  if (ua.includes("vercel-cron")) return "Vercel Cron";
  if (ua.includes("cron-job.org")) return "cron-job.org";
  if (ua.includes("github") || ua.includes("pramuka-ipb-cron")) return "GitHub Actions";
  if (ua.startsWith("curl/")) return "curl";
  return "pemicu lain";
}
