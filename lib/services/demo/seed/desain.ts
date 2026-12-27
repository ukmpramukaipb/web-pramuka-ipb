/**
 * Data demo Modul Request Desain dan Konten Publik (tugas 18).
 *
 * Request_Desain tersebar di semua Status_Request. Setiap request memiliki `riwayat_request` yang konsisten dengan
 * state machine (`TRANSISI_LEGAL`), versi desain bernomor untuk setiap unggahan, dan versi final bila sudah
 * Disetujui/Selesai. Waktu relatif terhadap saat server mulai.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { type AksiRequest, statusTujuan, type StatusRequest, terapkanTransisi, requestBaru } from "@/lib/domain/request-desain";
import { nomorTiketBerikut } from "@/lib/domain/penomoran";
import { HARI_MS, kunciTanggalWIB, tahunWIB } from "@/lib/domain/waktu";
import type { KontenRecord, RequestRecord, RiwayatRecord, VersiRecord } from "@/lib/services/desain/types";
import type { JenisMateri } from "@/lib/validation/desain";
import { demoDokumen } from "./dokumen";
import { DEMO_KEGIATAN } from "./kegiatan";
import { DEMO_BIDANG, DEMO_PERIODE_AKTIF_ID } from "./organisasi";
import { defineDemoCollection, demoId } from "../store";

export interface DemoDesain {
  request: RequestRecord[];
  versi: VersiRecord[];
  riwayat: RiwayatRecord[];
  konten: KontenRecord[];
}

const idUser = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

type Untuk = { bidang: keyof typeof DEMO_BIDANG } | { kegiatan: keyof typeof DEMO_KEGIATAN };

interface Spec {
  judul: string;
  jenis: JenisMateri;
  pemohon: "kabid.ppm" | "reka" | "kabid.huminfo";
  untuk: Untuk;
  isi: string;
  ukuran: string;
  /** Berapa hari lalu diajukan. */
  lalu: number;
  /** Tenggat relatif terhadap sekarang (hari; negatif = sudah lewat). */
  tenggat: number;
  status: StatusRequest;
  pengerja?: "huminfo" | "kabid.huminfo";
  /** Jumlah permintaan revisi yang sudah terjadi (termasuk yang sedang berstatus Revisi). */
  revisi?: number;
  mendesak?: string;
  alasanTolak?: string;
  catatanRevisi?: string[];
  /** Hari antara pengajuan dan persetujuan; default mengikuti jarak antar-peristiwa. */
  terlambat?: boolean;
}

const SPEC: Spec[] = [
  { judul: "Banner Dies Natalis Racana ke-28", jenis: "banner", pemohon: "kabid.huminfo", untuk: { kegiatan: "dies" }, isi: "Dies Natalis Racana ke-28. Upacara dan Api Unggun. Lapangan Rektorat IPB.", ukuran: "Banner 3x1 m, cetak", lalu: 70, tenggat: -55, status: "Selesai", pengerja: "huminfo", revisi: 2, catatanRevisi: ["Logo gudep diperbesar dan teks tanggal diganti.", "Warna latar diganti anggrek yang lebih tua."] },
  { judul: "Sertifikat Peserta Pelatihan Dasar", jenis: "sertifikat", pemohon: "kabid.ppm", untuk: { kegiatan: "pelatihanDasar" }, isi: "Sertifikat peserta Pelatihan Dasar Calon Pandega, 28 nama terlampir di formulir.", ukuran: "A4 landscape, PDF", lalu: 48, tenggat: -36, status: "Selesai", pengerja: "huminfo", revisi: 0 },
  { judul: "Poster Bakti Desa Cibanteng", jenis: "poster", pemohon: "reka", untuk: { kegiatan: "baktiDesa" }, isi: "Bakti Desa Cibanteng. Renovasi taman baca, penyuluhan sanitasi. Hubungi panitia untuk donasi.", ukuran: "A3 dan Instagram 4:5", lalu: 40, tenggat: -30, status: "Selesai", pengerja: "huminfo", revisi: 1, catatanRevisi: ["Tambahkan nomor kontak panitia di bagian bawah."] },
  { judul: "Video pendek profil Racana", jenis: "video_pendek", pemohon: "kabid.ppm", untuk: { bidang: "ppm" }, isi: "Video profil 60 detik untuk pembukaan Bakti Desa.", ukuran: "Reels 9:16, 60 detik", lalu: 34, tenggat: -28, status: "Ditolak", alasanTolak: "Kapasitas tim bulan ini penuh. Ajukan ulang dengan tenggat minimal dua pekan dan naskah final." },
  { judul: "Feed Instagram Hasil Bakti Desa", jenis: "feed_instagram", pemohon: "reka", untuk: { kegiatan: "baktiDesa" }, isi: "Carousel 6 slide: dokumentasi, angka dampak, ucapan terima kasih kepada warga.", ukuran: "Instagram 4:5, 6 slide", lalu: 21, tenggat: -9, status: "Selesai", pengerja: "huminfo", revisi: 0 },
  { judul: "Poster Pendakian Gunung Salak", jenis: "poster", pemohon: "kabid.ppm", untuk: { kegiatan: "pendakian" }, isi: "Pendakian Gunung Salak via Cidahu. Kuota 20 orang. Daftar lewat sekretariat.", ukuran: "A3, PDF dan JPG", lalu: 18, tenggat: -6, status: "Disetujui", pengerja: "kabid.huminfo", revisi: 2, terlambat: true, catatanRevisi: ["Ganti foto latar dengan foto tim.", "Perbaiki ejaan nama lokasi."] },
  { judul: "Banner Penerimaan Tamu Racana", jenis: "banner", pemohon: "kabid.huminfo", untuk: { bidang: "huminfo" }, isi: "Open recruitment Tamu Racana. Pendaftaran dibuka sampai akhir bulan.", ukuran: "Banner web 1200x400", lalu: 14, tenggat: -1, status: "Dikerjakan", pengerja: "huminfo" },
  { judul: "Feed Instagram Kemah Bakti Konservasi", jenis: "feed_instagram", pemohon: "kabid.ppm", untuk: { kegiatan: "kemah" }, isi: "Kemah Bakti Konservasi di Cibodas. Info pendaftaran dan kontak panitia.", ukuran: "Instagram 4:5", lalu: 12, tenggat: 4, status: "Disetujui", pengerja: "huminfo", revisi: 1, catatanRevisi: ["Tambahkan logo mitra Taman Nasional."] },
  { judul: "Poster Latihan Gabungan se-Bogor", jenis: "poster", pemohon: "kabid.ppm", untuk: { kegiatan: "latihanGabungan" }, isi: "Latihan Gabungan Racana se-Bogor. Lapangan Rektorat IPB. Seragam lengkap.", ukuran: "A3 dan Instagram 4:5", lalu: 9, tenggat: 3, status: "Revisi", pengerja: "huminfo", revisi: 3, catatanRevisi: ["Susunan acara diperbarui.", "Teks terlalu padat, ringkas.", "Ganti tipografi judul agar terbaca dari jauh."] },
  { judul: "Story Open Recruitment Tamu Racana", jenis: "story", pemohon: "kabid.huminfo", untuk: { bidang: "huminfo" }, isi: "Tiga story berurutan: ajakan, syarat, cara daftar.", ukuran: "Story 9:16, 3 slide", lalu: 6, tenggat: 2, status: "Menunggu_Review", pengerja: "huminfo", revisi: 0 },
  { judul: "Banner Kemah Bakti Konservasi", jenis: "banner", pemohon: "reka", untuk: { kegiatan: "baktiDesa" }, isi: "Spanduk lokasi kegiatan Bakti Desa. Nama kegiatan, tanggal, logo gudep dan sponsor.", ukuran: "Spanduk 4x1 m", lalu: 5, tenggat: 6, status: "Dikerjakan", pengerja: "kabid.huminfo" },
  { judul: "Story Countdown Hari Pramuka", jenis: "story", pemohon: "kabid.huminfo", untuk: { bidang: "huminfo" }, isi: "Tiga story hitung mundur Hari Pramuka: H-3, H-2, H-1.", ukuran: "Story 9:16, 3 slide", lalu: 3, tenggat: 1, status: "Dikerjakan", pengerja: "huminfo", mendesak: "Rangkaian story harus tayang bersamaan dengan kampanye media sosial nasional." },
  { judul: "Feed Instagram Penataan Sekretariat", jenis: "feed_instagram", pemohon: "kabid.ppm", untuk: { bidang: "ppm" }, isi: "Dokumentasi sebelum dan sesudah penataan sekretariat dan inventaris.", ukuran: "Instagram 1:1, 4 slide", lalu: 4, tenggat: 9, status: "Dalam_Antrean", pengerja: "kabid.huminfo" },
  { judul: "Sertifikat Relawan Bakti Desa", jenis: "sertifikat", pemohon: "reka", untuk: { kegiatan: "baktiDesa" }, isi: "Sertifikat untuk 34 relawan dan 5 warga pendamping. Daftar nama menyusul.", ukuran: "A4 landscape, PDF", lalu: 2, tenggat: 10, status: "Dalam_Antrean", pengerja: "huminfo" },
  { judul: "Poster Penggalangan Donasi Buku", jenis: "poster", pemohon: "kabid.ppm", untuk: { bidang: "ppm" }, isi: "Donasi buku bacaan untuk taman baca Cibanteng. Titik kumpul: sekretariat Racana.", ukuran: "A3 dan Instagram 4:5", lalu: 1, tenggat: 12, status: "Diajukan" },
  { judul: "Story Ucapan Hari Pramuka", jenis: "story", pemohon: "reka", untuk: { kegiatan: "baktiDesa" }, isi: "Satu story ucapan selamat Hari Pramuka dari Reka Kerja Bakti Desa.", ukuran: "Story 9:16", lalu: 0, tenggat: 2, status: "Diajukan", mendesak: "Ucapan harus tayang bersamaan dengan upacara Hari Pramuka." },
];

const BERITA: { judul: string; slug: string; isi: string; lalu: number }[] = [
  { judul: "Bakti Desa Cibanteng: Taman Baca Baru untuk 60 Siswa", slug: "bakti-desa-cibanteng-taman-baca-baru", lalu: 4, isi: "Selama tiga hari, Racana Surya Tirta Kencana dan Inggita Puspa Kirana merenovasi taman baca dan mengecat dua ruang kelas di Desa Cibanteng.\n\nSelain kerja bakti, tim menyelenggarakan penyuluhan sanitasi untuk 60 siswa. Warga ikut membantu sejak pagi dan menyediakan konsumsi bagi relawan." },
  { judul: "Pelatihan Dasar Calon Pandega Rampung, 26 Peserta Lulus", slug: "pelatihan-dasar-calon-pandega-rampung", lalu: 11, isi: "Dari 28 peserta, 26 orang menuntaskan seluruh materi dan uji simpul. Pelatihan berlangsung tiga hari di bumi perkemahan dengan pendampingan Pandega dan Pembina.\n\nKe-26 peserta akan dilantik pada upacara berikutnya." },
  { judul: "Open Recruitment Tamu Racana Periode 2025/2026 Dibuka", slug: "open-recruitment-tamu-racana-2025-2026", lalu: 15, isi: "Pendaftaran Tamu Racana dibuka untuk mahasiswa IPB. Calon anggota mengikuti masa Tamu Racana selama tiga bulan sebelum dilantik menjadi Calon Pandega.\n\nDaftar lewat formulir pada laman ini." },
  { judul: "Pendakian Gunung Salak: Latihan Daya Tahan dan Navigasi", slug: "pendakian-gunung-salak-latihan-navigasi", lalu: 25, isi: "Dua puluh anggota mendaki Gunung Salak via Cidahu. Rute dipakai untuk latihan navigasi, pertolongan pertama, dan manajemen perbekalan." },
  { judul: "Dies Natalis Racana: Upacara dan Api Unggun", slug: "dies-natalis-racana-upacara-api-unggun", lalu: 62, isi: "Racana merayakan hari jadi dengan upacara di Lapangan Rektorat dan api unggun bersama alumni. Pembina menyampaikan pesan tentang pengabdian dan kebersamaan." },
];

const GALERI: { judul: string; slug: string; isi: string; lalu: number }[] = [
  { judul: "Dokumentasi Bakti Desa Cibanteng", slug: "dokumentasi-bakti-desa-cibanteng", lalu: 3, isi: "Foto kegiatan renovasi taman baca dan penyuluhan sanitasi." },
  { judul: "Pelatihan Dasar Calon Pandega", slug: "dokumentasi-pelatihan-dasar", lalu: 10, isi: "Latihan simpul, tali-temali, dan upacara penutupan." },
  { judul: "Api Unggun Dies Natalis", slug: "dokumentasi-api-unggun-dies-natalis", lalu: 61, isi: "Malam api unggun bersama alumni." },
];

export const demoDesain = defineDemoCollection<DemoDesain>("desain", () => {
  const sekarang = new Date();
  const request: RequestRecord[] = [];
  const versi: VersiRecord[] = [];
  const riwayat: RiwayatRecord[] = [];
  let r = 0;
  let v = 0;
  let h = 0;

  // Nomor tiket menaik menurut waktu pengajuan.
  const urut = [...SPEC].sort((a, b) => b.lalu - a.lalu);
  const urutTahun = new Map<number, number>();
  for (const s of urut) {
    const dibuat = new Date(sekarang.getTime() - s.lalu * HARI_MS - 3 * 3_600_000);
    const th = tahunWIB(dibuat);
    const berikut = nomorTiketBerikut(th, urutTahun.get(th) ?? 0);
    urutTahun.set(th, berikut.urut);

    const pemohonId = idUser(s.pemohon);
    const pengerjaId = s.pengerja ? idUser(s.pengerja === "huminfo" ? "huminfo@" : "kabid.huminfo") : null;
    const kegiatanId = "kegiatan" in s.untuk ? DEMO_KEGIATAN[s.untuk.kegiatan] : null;
    const bidangId = "bidang" in s.untuk ? DEMO_BIDANG[s.untuk.bidang] : null;
    const tenggat = new Date(`${kunciTanggalWIB(new Date(sekarang.getTime() + s.tenggat * HARI_MS))}T23:59:00+07:00`);
    const id = demoId(0x600, ++r);

    // Susun aksi dari status akhir; peristiwa k terjadi (k+1)*0.4 hari setelah pengajuan.
    const aksi: AksiRequest[] = [];
    if (s.status === "Ditolak") aksi.push({ jenis: "tolak", alasan: s.alasanTolak ?? "Ditolak." });
    else if (s.status !== "Diajukan") {
      aksi.push({ jenis: "terima", pengerjaId: pengerjaId! });
      if (s.status !== "Dalam_Antrean") {
        aksi.push({ jenis: "mulai" });
        if (s.status !== "Dikerjakan") {
          const putaran = s.revisi ?? 0;
          for (let i = 0; i < putaran; i++) aksi.push({ jenis: "unggah" }, { jenis: "minta_revisi", catatan: s.catatanRevisi?.[i] ?? "Mohon perbaiki sesuai catatan." });
          if (s.status === "Revisi") {
            // Revisi terakhir sudah masuk loop; tidak ada unggahan baru.
          } else {
            aksi.push({ jenis: "unggah" });
            if (s.status === "Disetujui" || s.status === "Selesai") aksi.push({ jenis: "setujui" });
            if (s.status === "Selesai") aksi.push({ jenis: "selesaikan" });
          }
        }
      }
    }

    let state = requestBaru();
    let waktuTerakhir = dibuat;
    riwayat.push({ id: demoId(0x602, ++h), requestId: id, dariStatus: null, keStatus: "Diajukan", pelakuId: pemohonId, catatan: "Request diajukan.", waktu: dibuat });
    let nomorVersi = 0;
    aksi.forEach((a, k) => {
      const dari = state.status;
      state = terapkanTransisi(state, a);
      const waktu = new Date(Math.min(dibuat.getTime() + (k + 1) * 0.4 * HARI_MS, sekarang.getTime() - 5 * 60_000));
      // Persetujuan terlambat: setelah tenggat, untuk contoh persen tepat waktu.
      const w = a.jenis === "setujui" && s.terlambat ? new Date(Math.min(Math.max(tenggat.getTime() + 0.5 * HARI_MS, waktu.getTime()), sekarang.getTime() - 5 * 60_000)) : waktu;
      waktuTerakhir = w;
      const pelaku = a.jenis === "terima" || a.jenis === "tolak" ? idUser("kabid.huminfo") : a.jenis === "minta_revisi" || a.jenis === "setujui" ? pemohonId : pengerjaId;
      const catatan = a.jenis === "tolak" ? a.alasan : a.jenis === "minta_revisi" ? a.catatan : a.jenis === "terima" ? "Ditugaskan kepada pengerja." : a.jenis === "unggah" ? `Versi ${nomorVersi + 1} diunggah.` : null;
      riwayat.push({ id: demoId(0x602, ++h), requestId: id, dariStatus: dari, keStatus: statusTujuan(a), pelakuId: pelaku, catatan, waktu: w });
      if (a.jenis === "unggah") {
        nomorVersi++;
        versi.push({ id: demoId(0x601, ++v), requestId: id, nomorVersi, berkasPath: `demo/desain/seed/${berikut.nomor.toLowerCase()}-v${nomorVersi}.png`, isFinal: false, diunggahOleh: pengerjaId, createdAt: w });
      }
    });

    if (s.status === "Disetujui" || s.status === "Selesai") {
      const terakhir = versi.filter((x) => x.requestId === id).at(-1);
      if (terakhir) terakhir.isFinal = true;
    }

    request.push({
      id,
      nomorTiket: berikut.nomor,
      tahun: th,
      nomorUrut: berikut.urut,
      jenisMateri: s.jenis,
      judul: s.judul,
      pemohonId,
      bidangId,
      kegiatanId,
      isiTeks: s.isi,
      ukuranPlatform: s.ukuran,
      lampiran: [],
      tenggat,
      mendesak: Boolean(s.mendesak),
      alasanMendesak: s.mendesak ?? null,
      status: state.status,
      pengerjaId: state.pengerjaId,
      jumlahRevisi: state.jumlahRevisi,
      createdAt: dibuat,
    });

    if (s.status === "Selesai") {
      const final = versi.find((x) => x.requestId === id && x.isFinal);
      if (final) {
        demoDokumen().dokumen.push({
          id: demoId(0x604, r),
          judul: `${berikut.nomor} ${s.judul} (versi final)`,
          jenis: "Lainnya",
          periodeId: DEMO_PERIODE_AKTIF_ID,
          bidangId,
          kegiatanId,
          tingkatAkses: "Pengurus",
          berkasPath: final.berkasPath,
          berkasBucket: "desain",
          berkasNama: null,
          keterangan: null,
          nomorSurat: null,
          nomorUrut: null,
          tahunSurat: null,
          tugasId: null,
          diunggahOleh: pengerjaId,
          sumber: `request_desain:${id}`,
          createdAt: waktuTerakhir,
        });
      }
    }
  }

  const penulisId = idUser("huminfo@");
  let k = 0;
  const konten: KontenRecord[] = [
    ...BERITA.map((b) => ({ jenis: "berita" as const, ...b })),
    ...GALERI.map((g) => ({ jenis: "galeri" as const, ...g })),
  ].map((b) => {
    const pada = new Date(sekarang.getTime() - b.lalu * HARI_MS);
    return { id: demoId(0x603, ++k), jenis: b.jenis, judul: b.judul, slug: b.slug, isi: b.isi, formatIsi: "teks" as const, mediaPaths: [], terbit: true, terbitPada: pada, pertamaTerbitPada: pada, slugLama: [], penulisId, createdAt: pada, diperbaruiPada: pada };
  });
  const kemarin = new Date(sekarang.getTime() - HARI_MS);
  const lusaLalu = new Date(sekarang.getTime() - 2 * HARI_MS);
  konten.push(
    { id: demoId(0x603, ++k), jenis: "berita", judul: "Rencana Kemah Bakti Konservasi Cibodas", slug: "rencana-kemah-bakti-konservasi-cibodas", isi: "Draf: rincian kegiatan, jadwal, dan biaya masih menunggu persetujuan Pembina.", formatIsi: "teks", mediaPaths: [], terbit: false, terbitPada: null, pertamaTerbitPada: null, slugLama: [], penulisId, createdAt: kemarin, diperbaruiPada: kemarin },
    { id: demoId(0x603, ++k), jenis: "galeri", judul: "Latihan Gabungan se-Bogor (draf)", slug: "latihan-gabungan-se-bogor-draf", isi: "Draf galeri, foto belum dipilih.", formatIsi: "teks", mediaPaths: [], terbit: false, terbitPada: null, pertamaTerbitPada: null, slugLama: [], penulisId, createdAt: lusaLalu, diperbaruiPada: lusaLalu },
  );

  return { request, versi, riwayat, konten };
});
