/**
 * Data demo buku induk: 42 orang di Racana Surya Tirta Kencana (putra) dan Inggita Puspa Kirana
 * (putri), lengkap dengan riwayat jenjang, progres SKU/SKK, dan surat peringatan.
 * Delapan Anggota pertama tertaut ke akun demo (ID Anggota = ID akun, sesuai sesi demo).
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { BUTIR_SKK, BUTIR_SKU } from "@/lib/domain/jenjang";
import type {
  AnggotaRecord,
  PersetujuanRecord,
  ProgresSkuSkkRecord,
  RiwayatJenjangRecord,
  SuratPeringatanRecord,
  TindakLanjutRecord,
} from "@/lib/services/anggota/types";
import type { JenisKelamin, Jenjang, StatusAnggota } from "@/lib/validation/anggota";
import type { Agama, GolonganDarah } from "@/lib/validation/anggota-data-diri";
import { defineDemoCollection, demoId } from "../store";
import { DEMO_BIDANG, DEMO_PERIODE_AKTIF_ID } from "./organisasi";

const SEKRETARIS_ID = DEMO_USERS.find((u) => u.email.startsWith("sekretaris"))!.id;
const ADAT_ID = DEMO_USERS.find((u) => u.email.startsWith("adat"))!.id;
const KETUA_ID = DEMO_USERS.find((u) => u.email.startsWith("ketua"))!.id;
const PEMBINA_ID = DEMO_USERS.find((u) => u.email.startsWith("pembina"))!.id;

const FAKULTAS = [
  ["A", "Pertanian"],
  ["B", "Kedokteran Hewan"],
  ["C", "Perikanan dan Ilmu Kelautan"],
  ["D", "Peternakan"],
  ["E", "Kehutanan dan Lingkungan"],
  ["F", "Teknologi Pertanian"],
  ["G", "Matematika dan IPA"],
  ["H", "Ekonomi dan Manajemen"],
  ["I", "Ekologi Manusia"],
] as const;

type Bid = keyof typeof DEMO_BIDANG | null;

interface Profil {
  nama: string;
  jk: JenisKelamin;
  jenjang: Jenjang;
  angkatan: number;
  bidang: Bid;
  /** Tanggal masuk tiap jenjang yang sudah dilalui. */
  tamu?: string;
  calon?: string;
  pandega?: string;
  status?: StatusAnggota;
  alasan?: string;
  daftarUlang?: boolean;
}

/** Profil akun demo, urut sesuai DEMO_USERS yang memiliki Peran Anggota. */
const PROFIL_AKUN: Record<string, Omit<Profil, "nama">> = {
  "ketua@demo.racana-ipb.id": { jk: "L", jenjang: "pandega", angkatan: 2022, bidang: "bph", tamu: "2022-10-08", calon: "2023-03-18", pandega: "2024-11-23", daftarUlang: true },
  "adat@demo.racana-ipb.id": { jk: "P", jenjang: "pandega", angkatan: 2022, bidang: "bph", tamu: "2022-10-08", calon: "2023-03-18", pandega: "2024-05-11", daftarUlang: true },
  "sekretaris@demo.racana-ipb.id": { jk: "P", jenjang: "pandega", angkatan: 2023, bidang: "bph", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-08-16", daftarUlang: true },
  "bendahara@demo.racana-ipb.id": { jk: "L", jenjang: "pandega", angkatan: 2023, bidang: "bph", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-08-16", daftarUlang: true },
  "kabid.huminfo@demo.racana-ipb.id": { jk: "P", jenjang: "pandega", angkatan: 2023, bidang: "huminfo", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-11-01", daftarUlang: true },
  "huminfo@demo.racana-ipb.id": { jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "huminfo", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: true },
  "reka@demo.racana-ipb.id": { jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "ppm", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: false },
  "anggota@demo.racana-ipb.id": { jk: "P", jenjang: "calon_pandega", angkatan: 2024, bidang: "diklat", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: true },
};

const LAINNYA: Profil[] = [
  { nama: "Andika Saputra", jk: "L", jenjang: "pandega", angkatan: 2022, bidang: "ppm", tamu: "2022-10-08", calon: "2023-03-18", pandega: "2024-11-23", daftarUlang: true },
  { nama: "Putri Ayuningtyas", jk: "P", jenjang: "pandega", angkatan: 2022, bidang: "diklat", tamu: "2022-10-08", calon: "2023-03-18", pandega: "2024-11-23", daftarUlang: true },
  { nama: "Yoga Pratama Putra", jk: "L", jenjang: "pandega", angkatan: 2023, bidang: "rumah_tangga", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-08-16", daftarUlang: true },
  { nama: "Ayu Wulandari", jk: "P", jenjang: "pandega", angkatan: 2023, bidang: "huminfo", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-08-16", daftarUlang: true },
  { nama: "Rizky Firmansyah", jk: "L", jenjang: "pandega", angkatan: 2023, bidang: "diklat", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-11-01", daftarUlang: false },
  { nama: "Dewi Kartika Sari", jk: "P", jenjang: "pandega", angkatan: 2023, bidang: "ppm", tamu: "2023-10-07", calon: "2024-02-24", pandega: "2025-11-01", daftarUlang: true },
  { nama: "Galih Ramadhan", jk: "L", jenjang: "calon_pandega", angkatan: 2023, bidang: "rumah_tangga", tamu: "2023-10-07", calon: "2024-03-09", daftarUlang: true },
  { nama: "Intan Permatasari", jk: "P", jenjang: "calon_pandega", angkatan: 2023, bidang: "diklat", tamu: "2023-10-07", calon: "2024-03-09", daftarUlang: false },
  { nama: "Bayu Anggara", jk: "L", jenjang: "calon_pandega", angkatan: 2023, bidang: "ppm", tamu: "2023-10-07", calon: "2024-06-15", daftarUlang: true },
  { nama: "Nurul Hidayah", jk: "P", jenjang: "calon_pandega", angkatan: 2024, bidang: "rumah_tangga", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: true },
  { nama: "Arif Hidayatullah", jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "diklat", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: true },
  { nama: "Salsabila Rahmawati", jk: "P", jenjang: "calon_pandega", angkatan: 2024, bidang: "huminfo", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: true },
  { nama: "Fikri Maulana", jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "rumah_tangga", tamu: "2024-10-12", calon: "2025-02-22", daftarUlang: false },
  { nama: "Anisa Fitriani", jk: "P", jenjang: "calon_pandega", angkatan: 2024, bidang: "ppm", tamu: "2024-10-12", calon: "2025-05-17", daftarUlang: true },
  { nama: "Hendra Gunawan", jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "bph", tamu: "2024-10-12", calon: "2025-05-17", daftarUlang: true },
  { nama: "Melati Kusumawardani", jk: "P", jenjang: "calon_pandega", angkatan: 2024, bidang: "diklat", tamu: "2024-10-12", calon: "2025-05-17", status: "nonaktif", daftarUlang: false },
  { nama: "Taufik Hidayat", jk: "L", jenjang: "calon_pandega", angkatan: 2024, bidang: "ppm", tamu: "2024-10-12", calon: "2025-05-17", status: "nonaktif", daftarUlang: false },
  { nama: "Rahmat Wijaya", jk: "L", jenjang: "tamu", angkatan: 2025, bidang: null, tamu: "2026-04-18", daftarUlang: true },
  { nama: "Siti Aisyah", jk: "P", jenjang: "tamu", angkatan: 2025, bidang: null, tamu: "2026-04-18", daftarUlang: true },
  { nama: "Kevin Aditya", jk: "L", jenjang: "tamu", angkatan: 2025, bidang: null, tamu: "2026-04-18", daftarUlang: false },
  { nama: "Lutfiah Azzahra", jk: "P", jenjang: "tamu", angkatan: 2025, bidang: null, tamu: "2026-06-27", daftarUlang: true },
  { nama: "Dimas Prasetyo", jk: "L", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-10-03", daftarUlang: true },
  { nama: "Aulia Rahma", jk: "P", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-10-03", daftarUlang: true },
  { nama: "Farhan Alfarizi", jk: "L", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-10-03", daftarUlang: true },
  { nama: "Nabila Khairunnisa", jk: "P", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-10-03", daftarUlang: false },
  { nama: "Ilham Nurhakim", jk: "L", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-10-03", daftarUlang: true },
  { nama: "Zahra Amalia", jk: "P", jenjang: "tamu", angkatan: 2026, bidang: null, tamu: "2026-11-14", daftarUlang: true },
  { nama: "Reza Mahendra", jk: "L", jenjang: "pandega", angkatan: 2020, bidang: null, tamu: "2020-10-10", calon: "2021-03-20", pandega: "2022-11-26", status: "alumni", alasan: "Lulus dari IPB dan purna bakti" },
  { nama: "Maya Sekarwangi", jk: "P", jenjang: "pandega", angkatan: 2021, bidang: null, tamu: "2021-10-09", calon: "2022-03-19", pandega: "2023-11-25", status: "alumni", alasan: "Lulus dari IPB dan purna bakti" },
  { nama: "Bagus Setiawan", jk: "L", jenjang: "calon_pandega", angkatan: 2022, bidang: null, tamu: "2022-10-08", calon: "2023-03-18", status: "alumni", alasan: "Mengundurkan diri karena pindah studi ke luar kota" },
  { nama: "Tri Handayani", jk: "P", jenjang: "tamu", angkatan: 2026, bidang: null, status: "pendaftar" },
  { nama: "Yusuf Kurniawan", jk: "L", jenjang: "tamu", angkatan: 2026, bidang: null, status: "pendaftar" },
  { nama: "Clara Oktaviani", jk: "P", jenjang: "pandega", angkatan: 2022, bidang: "rumah_tangga", tamu: "2022-10-08", calon: "2023-03-18", pandega: "2024-11-23", daftarUlang: true },
  { nama: "Wahyu Nugraha", jk: "L", jenjang: "calon_pandega", angkatan: 2023, bidang: "huminfo", tamu: "2023-10-07", calon: "2024-03-09", daftarUlang: true },
];

/** Calon Pandega yang diusulkan dilantik Pandega di Persetujuan Pembina; SKU-nya sudah lengkap. */
const DIUSULKAN_PANDEGA = new Set(["Galih Ramadhan", "Bayu Anggara", "Anisa Fitriani"]);

const pad = (n: number, w: number) => String(n).padStart(w, "0");

function nimUntuk(i: number, angkatan: number, fak: (typeof FAKULTAS)[number]): string {
  return `${fak[0]}${pad(10 + ((i * 7) % 80), 2)}01${pad(angkatan % 100, 2)}1${pad(i + 1, 3)}`;
}

/* ---- Data diri demo ("Lengkapi data diri"): sebagian besar lengkap, beberapa sengaja belum. ---- */
const KOTA_LAHIR = ["Bogor", "Bandung", "Jakarta", "Surabaya", "Medan", "Padang", "Makassar", "Yogyakarta", "Semarang", "Palembang", "Malang", "Denpasar"] as const;
const AGAMA_DEMO: readonly Agama[] = ["Islam", "Islam", "Protestan", "Islam", "Katolik", "Islam", "Hindu", "Islam", "Islam", "Buddha", "Islam", "Konghucu"];
const GOLDAR_DEMO: readonly GolonganDarah[] = ["O", "A", "B", "AB", "O", "A", "tidak_tahu", "B", "O"];
const JALAN_DEMO = ["Jl. Babakan Raya", "Jl. Babakan Tengah", "Jl. Raya Dramaga", "Jl. Perwira", "Jl. Bara IV", "Jl. Cibanteng Proyek"] as const;
const WALI_DEMO = [
  ["Siti Rahmah", "Ibu"],
  ["Bambang Sutrisno", "Ayah"],
  ["Sri Wahyuni", "Ibu"],
  ["Agus Salim", "Ayah"],
  ["Dewi Lestari", "Kakak"],
  ["Hadi Purnomo", "Ayah"],
  ["Nur Aini", "Ibu"],
  ["Joko Santoso", "Wali"],
] as const;
const KESEHATAN_DEMO = [null, null, "Alergi udang dan kepiting.", null, null, null, "Asma ringan, selalu membawa inhaler.", null, null, null, "Maag; perlu makan tepat waktu.", null, null] as const;
/** Citra (akun anggota@demo) sengaja belum mengisi data diri agar pengingat di Beranda Anggota terlihat. */
const DATA_DIRI_KOSONG = new Set(["anggota@demo.racana-ipb.id"]);
/** Baru mengisi tempat dan tanggal lahir. */
const DATA_DIRI_SEBAGIAN = new Set(["Intan Permatasari", "Fikri Maulana", "Kevin Aditya", "Nabila Khairunnisa"]);

function dataDiriDemo(i: number, p: Profil & { email: string | null }): Partial<AnggotaRecord> {
  if ((p.email && DATA_DIRI_KOSONG.has(p.email)) || p.status === "pendaftar") return {};
  const dasar: Partial<AnggotaRecord> = {
    tempatLahir: KOTA_LAHIR[i % KOTA_LAHIR.length]!,
    tanggalLahir: `${p.angkatan - 18 - (i % 2)}-${pad((i % 12) + 1, 2)}-${pad(((i * 7) % 28) + 1, 2)}`,
    dataDiriDiperbaruiPada: new Date(`2026-${pad((i % 9) + 1, 2)}-15T10:00:00+07:00`),
  };
  if (DATA_DIRI_SEBAGIAN.has(p.nama)) return dasar;
  const [wali, hubungan] = WALI_DEMO[i % WALI_DEMO.length]!;
  return {
    ...dasar,
    agama: AGAMA_DEMO[i % AGAMA_DEMO.length]!,
    alamatDomisili: `${JALAN_DEMO[i % JALAN_DEMO.length]} No. ${((i * 3) % 90) + 1}, Babakan, Dramaga, Kabupaten Bogor`,
    golonganDarah: GOLDAR_DEMO[i % GOLDAR_DEMO.length]!,
    kontakDaruratNama: wali,
    kontakDaruratHubungan: hubungan,
    kontakDaruratTelepon: `08${pad(1300000000 + i * 6151337, 10).slice(0, 10)}`,
    catatanKesehatan: KESEHATAN_DEMO[i % KESEHATAN_DEMO.length] ?? null,
  };
}

export interface DemoAnggota {
  anggota: AnggotaRecord[];
  riwayatJenjang: RiwayatJenjangRecord[];
  progres: ProgresSkuSkkRecord[];
  suratPeringatan: SuratPeringatanRecord[];
  persetujuan: PersetujuanRecord[];
  tindakLanjut: TindakLanjutRecord[];
}

export const demoAnggota = defineDemoCollection<DemoAnggota>("anggota", () => {
  const anggota: AnggotaRecord[] = [];
  const riwayatJenjang: RiwayatJenjangRecord[] = [];
  const progres: ProgresSkuSkkRecord[] = [];
  let rj = 0;
  let pg = 0;

  const akunAnggota = DEMO_USERS.filter((u) => u.roles.some((r) => r.role === "Anggota") && PROFIL_AKUN[u.email]);
  // Akun demo lain (mis. Hendra Gunawan, tidak aktif) menautkan akunnya ke profil bernama sama di LAINNYA.
  const akunLain = new Map(DEMO_USERS.filter((u) => u.roles.some((r) => r.role === "Anggota") && !PROFIL_AKUN[u.email]).map((u) => [u.nama, u]));
  const semua: (Profil & { id: string; userId: string | null; email: string | null })[] = [
    ...akunAnggota.map((u) => ({ ...PROFIL_AKUN[u.email]!, nama: u.nama, id: u.id, userId: u.id, email: u.email })),
    ...LAINNYA.map((p, i) => {
      const akun = akunLain.get(p.nama);
      return { ...p, id: akun?.id ?? demoId(0x100, i + 1), userId: akun?.id ?? null, email: akun?.email ?? null };
    }),
  ];

  semua.forEach((p, i) => {
    const fak = FAKULTAS[i % FAKULTAS.length]!;
    const status = p.status ?? "aktif";
    const slug = p.nama.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "");
    anggota.push({
      id: p.id,
      userId: p.userId,
      nama: p.nama,
      nim: nimUntuk(i, p.angkatan, fak),
      jenisKelamin: p.jk,
      racana: p.jk === "L" ? "stk" : "ipk",
      fakultas: fak[1],
      angkatan: p.angkatan,
      kontak: `08${pad(1100000000 + i * 7919137, 10).slice(0, 10)}`,
      email: p.email ?? `${slug}@apps.ipb.ac.id`,
      jenjang: p.jenjang,
      tglPelantikanTamu: p.tamu ?? null,
      tglPelantikanCalon: p.calon ?? null,
      tglPelantikanPandega: p.pandega ?? null,
      bidangId: status === "aktif" || status === "nonaktif" ? (p.bidang ? DEMO_BIDANG[p.bidang] : null) : null,
      status,
      alasanBerakhir: p.alasan ?? null,
      daftarUlangPeriodeId: p.daftarUlang ? DEMO_PERIODE_AKTIF_ID : null,
      ...dataDiriDemo(i, p),
      createdAt: new Date(`${p.tamu ?? "2026-11-20"}T08:00:00+07:00`),
    });

    const tahap: [Jenjang | null, Jenjang, string | undefined][] = [
      [null, "tamu", p.tamu],
      ["tamu", "calon_pandega", p.calon],
      ["calon_pandega", "pandega", p.pandega],
    ];
    for (const [lama, baru, tanggal] of tahap) {
      if (!tanggal) continue;
      riwayatJenjang.push({ id: demoId(0x101, ++rj), anggotaId: p.id, jenjangLama: lama, jenjangBaru: baru, tanggal, diubahOleh: SEKRETARIS_ID, createdAt: new Date(`${tanggal}T10:00:00+07:00`) });
    }

    // Progres SKU: Pandega (dan Calon yang diusulkan dilantik) lengkap; Calon lain sebagian; Tamu baru mulai.
    // Jarak 14 hari per butir: 24 butir selesai sebelum tanggal pelantikan Pandega tiap profil.
    const tanggalDasar = p.calon ?? p.tamu;
    if (status === "pendaftar" || !tanggalDasar) return;
    const skuLengkap = p.jenjang === "pandega" || DIUSULKAN_PANDEGA.has(p.nama);
    const jumlahSku = skuLengkap ? BUTIR_SKU.length : p.jenjang === "calon_pandega" ? 3 + ((i * 5) % 9) : i % 3;
    for (let b = 0; b < jumlahSku; b++) {
      const sah = new Date(`${tanggalDasar}T00:00:00Z`);
      sah.setUTCDate(sah.getUTCDate() + 14 * (b + 1));
      progres.push({ id: demoId(0x102, ++pg), anggotaId: p.id, jenis: "sku", butir: BUTIR_SKU[b]!, tanggalSah: sah.toISOString().slice(0, 10), disahkanOleh: ADAT_ID });
    }
    const jumlahSkk = p.jenjang === "pandega" ? 2 + (i % 3) : p.jenjang === "calon_pandega" ? i % 3 : 0;
    for (let b = 0; b < jumlahSkk; b++) {
      const k = (i + b * 3) % BUTIR_SKK.length;
      if (progres.some((x) => x.anggotaId === p.id && x.jenis === "skk" && x.butir === BUTIR_SKK[k])) continue;
      const sah = new Date(`${tanggalDasar}T00:00:00Z`);
      sah.setUTCDate(sah.getUTCDate() + 60 * (b + 1));
      progres.push({ id: demoId(0x102, ++pg), anggotaId: p.id, jenis: "skk", butir: BUTIR_SKK[k]!, tanggalSah: sah.toISOString().slice(0, 10), disahkanOleh: ADAT_ID });
    }
  });

  const nama = (n: string) => anggota.find((a) => a.nama === n)!.id;
  const suratPeringatan: SuratPeringatanRecord[] = [
    { id: demoId(0x103, 1), anggotaId: nama("Taufik Hidayat"), nomorUrut: 1, olehId: ADAT_ID, tanggal: "2026-08-22", alasan: "Tidak hadir tanpa keterangan pada 4 latihan rutin berturut-turut." },
    { id: demoId(0x103, 2), anggotaId: nama("Taufik Hidayat"), nomorUrut: 2, olehId: ADAT_ID, tanggal: "2026-10-24", alasan: "Belum ada perubahan kehadiran setelah surat peringatan pertama dan pembinaan." },
    { id: demoId(0x103, 3), anggotaId: nama("Melati Kusumawardani"), nomorUrut: 1, olehId: ADAT_ID, tanggal: "2026-11-07", alasan: "Iuran tertunggak 4 bulan dan tidak hadir Musyawarah Racana." },
  ];

  // ---- Persetujuan Pembina (Req 15.6): pengajuan Dewan Racana, sebagian sudah diputuskan ----
  const sekarang = Date.now();
  const lalu = (hari: number) => new Date(sekarang - hari * 86_400_000);
  const ps = (
    n: number,
    v: { anggota: string; jenis: PersetujuanRecord["jenis"]; alasan: string; oleh: string; hariLalu: number; putusan?: { status: "Disetujui" | "Ditolak"; catatan: string; hariLalu: number } },
  ): PersetujuanRecord => ({
    id: demoId(0x104, n),
    anggotaId: nama(v.anggota),
    jenis: v.jenis,
    alasanPengajuan: v.alasan,
    diajukanOleh: v.oleh,
    status: v.putusan?.status ?? "Menunggu",
    diputuskanOleh: v.putusan ? PEMBINA_ID : null,
    catatanKeputusan: v.putusan?.catatan ?? null,
    diputuskanPada: v.putusan ? lalu(v.putusan.hariLalu) : null,
    createdAt: lalu(v.hariLalu),
  });
  const persetujuan: PersetujuanRecord[] = [
    ps(1, { anggota: "Galih Ramadhan", jenis: "pelantikan_pandega", alasan: `Telah menuntaskan ${BUTIR_SKU.length} butir SKU dan 2 SKK, aktif di Rumah Tangga, kehadiran latihan di atas 85%. Diusulkan dilantik pada Musyawarah Racana akhir periode.`, oleh: KETUA_ID, hariLalu: 4 }),
    ps(2, { anggota: "Bayu Anggara", jenis: "pelantikan_pandega", alasan: "SKU lengkap, menjadi delegasi Racana ke Jambore Nasional, dan memimpin Sie Logistik Bakti Desa dengan baik.", oleh: KETUA_ID, hariLalu: 4 }),
    ps(3, { anggota: "Anisa Fitriani", jenis: "pelantikan_pandega", alasan: "Seluruh butir SKU disahkan Pemangku Adat; aktif sebagai Sie Dokumentasi tiga kegiatan berturut-turut.", oleh: KETUA_ID, hariLalu: 3 }),
    ps(4, { anggota: "Taufik Hidayat", jenis: "pemberhentian", alasan: "Telah menerima dua surat peringatan (22 Agustus dan 24 Oktober), tidak menjawab pesan dan telepon pengurus selama dua bulan. Pemangku Adat dan Dewan Racana mengusulkan pemberhentian.", oleh: ADAT_ID, hariLalu: 2 }),
    ps(5, { anggota: "Melati Kusumawardani", jenis: "rehabilitasi", alasan: "Sudah melunasi tunggakan iuran, bersedia mengikuti pendampingan Diklat, dan hadir kembali pada dua latihan terakhir. Dewan Racana mengusulkan pemulihan status aktif.", oleh: KETUA_ID, hariLalu: 1 }),
    ps(6, { anggota: "Andika Saputra", jenis: "penghargaan", alasan: "Memimpin Dies Natalis Racana dan menjadi penggerak Bakti Desa Cibanteng. Diusulkan menerima Penghargaan Anggota Teladan.", oleh: KETUA_ID, hariLalu: 1 }),
    ps(7, { anggota: "Putri Ayuningtyas", jenis: "penghargaan", alasan: "Memimpin Pelatihan Dasar Calon Pandega: 26 dari 28 peserta tuntas seluruh materi.", oleh: KETUA_ID, hariLalu: 12, putusan: { status: "Disetujui", catatan: "Setuju. Penghargaan diserahkan pada Musyawarah Racana akhir periode.", hariLalu: 10 } }),
    ps(8, { anggota: "Rizky Firmansyah", jenis: "pemberhentian", alasan: "Tidak pernah hadir latihan sejak bergabung dan tidak menyelesaikan tugas yang diberikan.", oleh: ADAT_ID, hariLalu: 20, putusan: { status: "Ditolak", catatan: "Belum memenuhi syarat satu tahun tidak aktif. Dampingi dahulu dan evaluasi kembali bulan depan.", hariLalu: 18 } }),
  ];

  // ---- Tindak_Lanjut_Pembinaan (Req 16.4) ----
  const tanggal = (hari: number) => new Date(sekarang - hari * 86_400_000 + 7 * 3_600_000).toISOString().slice(0, 10);
  const tl = (n: number, v: Omit<TindakLanjutRecord, "id" | "createdAt" | "anggotaId" | "tanggal"> & { anggota: string; hariLalu: number }): TindakLanjutRecord => ({
    id: demoId(0x105, n),
    anggotaId: nama(v.anggota),
    olehId: v.olehId,
    tanggal: tanggal(v.hariLalu),
    bentuk: v.bentuk,
    ringkasan: v.ringkasan,
    hasil: v.hasil,
    createdAt: lalu(v.hariLalu),
  });
  const tindakLanjut: TindakLanjutRecord[] = [
    tl(1, { anggota: "Hendra Gunawan", olehId: PEMBINA_ID, bentuk: "pesan", ringkasan: "Pesan perhatian dikirim lewat Kotak Pesan; belum ada balasan sampai hari ini.", hasil: "tidak_merespons", hariLalu: 21 }),
    tl(2, { anggota: "Hendra Gunawan", olehId: KETUA_ID, bentuk: "telepon", ringkasan: "Ditelepon Ketua DR. Hendra mengaku sedang padat praktikum dan skripsi, bersedia hadir latihan jika jadwal tidak bentrok.", hasil: "berkomitmen", hariLalu: 9 }),
    tl(3, { anggota: "Rizky Firmansyah", olehId: PEMBINA_ID, bentuk: "pertemuan", ringkasan: "Bertemu di sekretariat. Rizky merasa canggung karena tertinggal materi; disepakati didampingi satu Pandega selama sebulan.", hasil: "lainnya", hariLalu: 14 }),
    tl(4, { anggota: "Intan Permatasari", olehId: KETUA_ID, bentuk: "pesan", ringkasan: "Pesan dikirim lewat grup dan pesan pribadi, belum dibalas.", hasil: "tidak_merespons", hariLalu: 6 }),
  ];

  return { anggota, riwayatJenjang, progres, suratPeringatan, persetujuan, tindakLanjut };
});
