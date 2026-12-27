/**
 * Data demo Tugas: penugasan pengurus, Tugas otomatis pasca-kegiatan (Req 10.5), Tugas LPJ Delegasi (Req 10.7),
 * dan tindak lanjut Risalah_Rapat (ditambahkan seed rapat). Waktu relatif terhadap saat server mulai.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import { tugasDelegasi, tugasPascaKegiatan, tenggatSetelah, tanggalWIB } from "@/lib/domain/kegiatan";
import type { StatusTugas, TugasRecord } from "@/lib/services/tugas/types";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";
import { DEMO_KEGIATAN, demoKegiatan } from "./kegiatan";
import { DEMO_BIDANG } from "./organisasi";

export interface DemoTugas {
  tugas: TugasRecord[];
}

const HARI = 86_400_000;
const JAM = 3_600_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

export const demoTugas = defineDemoCollection<DemoTugas>("tugas", () => {
  const now = new Date();
  const { anggota } = demoAnggota();
  const A = (nama: string) => anggota.find((a) => a.nama === nama)!.id;
  const ketua = userId("ketua@");
  const sekretaris = userId("sekretaris@");
  const kabid = userId("kabid.huminfo@");
  const adat = userId("adat@");
  const reka = userId("reka@");
  const citra = userId("anggota@");

  const tugas: TugasRecord[] = [];
  let n = 0;

  /** Waktu dalam hari relatif (negatif = lampau), pukul 23.59 WIB untuk tenggat. */
  const tenggatHari = (h: number) => tenggatSetelah(tanggalWIB(new Date(now.getTime() + h * HARI)), 0);

  const tambah = (v: {
    judul: string;
    penerima: string;
    pemberi: string | null;
    tenggatHari?: number;
    tenggat?: Date;
    status: StatusTugas;
    /** Jam relatif terhadap tenggat saat penerima menandai selesai (negatif = lebih awal). */
    selesaiJam?: number;
    kegiatanId?: string | null;
    bidangId?: string | null;
    nilai?: number;
    catatan?: string;
    deskripsi?: string;
  }) => {
    const tenggat = v.tenggat ?? tenggatHari(v.tenggatHari ?? 0);
    const selesai = v.selesaiJam !== undefined ? new Date(tenggat.getTime() + v.selesaiJam * JAM) : null;
    tugas.push({
      id: demoId(0x510, ++n),
      judul: v.judul,
      deskripsi: v.deskripsi ?? null,
      penerimaId: v.penerima,
      pemberiId: v.pemberi,
      tenggat,
      kegiatanId: v.kegiatanId ?? null,
      bidangId: v.bidangId ?? null,
      rapatId: null,
      status: v.status,
      waktuSelesai: selesai,
      nilaiKualitas: v.nilai ?? null,
      catatan: v.catatan ?? null,
      createdAt: new Date(tenggat.getTime() - 14 * HARI),
    });
  };

  // ---- Citra (akun demo Anggota) ----
  tambah({ judul: "Kumpulkan formulir daftar ulang bidang Diklat", penerima: citra, pemberi: sekretaris, tenggatHari: 4, status: "Baru", bidangId: DEMO_BIDANG.diklat, deskripsi: "Kumpulkan formulir dari lima anggota bidang dan serahkan ke Sekretaris." });
  tambah({ judul: "Siapkan materi simpul dan tali-temali", penerima: citra, pemberi: ketua, tenggatHari: -20, status: "Diverifikasi", selesaiJam: -30, kegiatanId: DEMO_KEGIATAN.pelatihanDasar, nilai: 4, catatan: "Materi runtut dan mudah diikuti peserta." });
  tambah({ judul: "Dokumentasi foto Pelatihan Dasar", penerima: citra, pemberi: ketua, tenggatHari: -10, status: "Diverifikasi", selesaiJam: -6, kegiatanId: DEMO_KEGIATAN.pelatihanDasar, nilai: 5 });
  tambah({ judul: "Susun daftar perlengkapan Kemah Bakti Konservasi", penerima: citra, pemberi: ketua, tenggatHari: 6, status: "Selesai_menunggu_verifikasi", selesaiJam: -90, kegiatanId: DEMO_KEGIATAN.kemah });
  tambah({ judul: "Rekap kehadiran peserta latihan bulan lalu", penerima: citra, pemberi: ketua, tenggatHari: -5, status: "Terlambat", bidangId: DEMO_BIDANG.diklat });

  // ---- Ketua Reka Kerja Bakti Desa ----
  tambah({ judul: "Konfirmasi lokasi dan jadwal dengan Kepala Desa Cibanteng", penerima: reka, pemberi: ketua, tenggatHari: -4, status: "Diverifikasi", selesaiJam: -20, kegiatanId: DEMO_KEGIATAN.baktiDesa, nilai: 5 });
  tambah({ judul: "Ajukan tambahan dana cat dan perlengkapan", penerima: reka, pemberi: ketua, tenggatHari: 1, status: "Baru", kegiatanId: DEMO_KEGIATAN.baktiDesa });

  // ---- Bidang Huminfo ----
  tambah({ judul: "Kalender konten bulan ini", penerima: kabid, pemberi: ketua, tenggatHari: -8, status: "Diverifikasi", selesaiJam: -12, bidangId: DEMO_BIDANG.huminfo, nilai: 4 });
  tambah({ judul: "Laporan insight media sosial", penerima: kabid, pemberi: ketua, tenggatHari: 3, status: "Baru", bidangId: DEMO_BIDANG.huminfo });
  tambah({ judul: "Desain poster Bakti Desa Cibanteng", penerima: A("Bima Satria"), pemberi: kabid, tenggatHari: 2, status: "Baru", bidangId: DEMO_BIDANG.huminfo, kegiatanId: DEMO_KEGIATAN.baktiDesa });
  tambah({ judul: "Desain banner Hari Pramuka", penerima: A("Bima Satria"), pemberi: kabid, tenggatHari: -3, status: "Terlambat", bidangId: DEMO_BIDANG.huminfo });
  tambah({ judul: "Edit video dokumentasi Pelatihan Dasar", penerima: A("Bima Satria"), pemberi: kabid, tenggatHari: -7, status: "Diverifikasi", selesaiJam: -4, bidangId: DEMO_BIDANG.huminfo, kegiatanId: DEMO_KEGIATAN.pelatihanDasar, nilai: 4 });
  tambah({ judul: "Unggah reels dokumentasi latihan", penerima: A("Ayu Wulandari"), pemberi: kabid, tenggatHari: -12, status: "Diverifikasi", selesaiJam: -48, bidangId: DEMO_BIDANG.huminfo, nilai: 5 });
  tambah({ judul: "Balas komentar dan pesan masuk akun resmi", penerima: A("Salsabila Rahmawati"), pemberi: kabid, tenggatHari: -6, status: "Diverifikasi", selesaiJam: -2, bidangId: DEMO_BIDANG.huminfo, nilai: 3 });
  tambah({ judul: "Rancang template sampul cerita Instagram", penerima: A("Wahyu Nugraha"), pemberi: kabid, tenggatHari: -9, status: "Terlambat", bidangId: DEMO_BIDANG.huminfo });

  // ---- Bidang PPM, Diklat, Rumah Tangga ----
  tambah({ judul: "Survei kebutuhan warga Desa Cibanteng", penerima: A("Dewi Kartika Sari"), pemberi: ketua, tenggatHari: -18, status: "Diverifikasi", selesaiJam: -72, bidangId: DEMO_BIDANG.ppm, kegiatanId: DEMO_KEGIATAN.baktiDesa, nilai: 5 });
  tambah({ judul: "Belanja perlengkapan renovasi taman baca", penerima: A("Bayu Anggara"), pemberi: reka, tenggatHari: -5, status: "Diverifikasi", selesaiJam: 20, kegiatanId: DEMO_KEGIATAN.baktiDesa, nilai: 3, catatan: "Selesai sehari setelah tenggat, belanja sudah lengkap." });
  tambah({ judul: "Koordinasi transportasi tim Bakti Desa", penerima: A("Anisa Fitriani"), pemberi: reka, tenggatHari: -2, status: "Selesai_menunggu_verifikasi", selesaiJam: -10, kegiatanId: DEMO_KEGIATAN.baktiDesa });
  tambah({ judul: "Susun modul navigasi darat", penerima: A("Arif Hidayatullah"), pemberi: ketua, tenggatHari: -15, status: "Diverifikasi", selesaiJam: -26, bidangId: DEMO_BIDANG.diklat, nilai: 4 });
  tambah({ judul: "Cetak sertifikat peserta Pelatihan Dasar", penerima: A("Galih Ramadhan"), pemberi: ketua, tenggatHari: -11, status: "Diverifikasi", selesaiJam: -3, kegiatanId: DEMO_KEGIATAN.pelatihanDasar, nilai: 4 });
  tambah({ judul: "Data ulang inventaris tenda dan tali", penerima: A("Yoga Pratama Putra"), pemberi: sekretaris, tenggatHari: -14, status: "Diverifikasi", selesaiJam: -8, bidangId: DEMO_BIDANG.rumah_tangga, nilai: 4 });
  tambah({ judul: "Perbaiki rak peralatan sekretariat", penerima: A("Clara Oktaviani"), pemberi: sekretaris, tenggatHari: -4, status: "Terlambat", bidangId: DEMO_BIDANG.rumah_tangga });
  tambah({ judul: "Siapkan bendera dan tiang upacara", penerima: A("Hendra Gunawan"), pemberi: adat, tenggatHari: -13, status: "Terlambat", bidangId: DEMO_BIDANG.bph });
  tambah({ judul: "Catat kebutuhan konsumsi latihan", penerima: A("Hendra Gunawan"), pemberi: adat, tenggatHari: -8, status: "Terlambat", bidangId: DEMO_BIDANG.bph });

  // ---- Tugas otomatis pasca-kegiatan (Req 10.5) dan LPJ Delegasi (Req 10.7) ----
  const { kegiatan, delegasi } = demoKegiatan().awal;
  for (const k of kegiatan.filter((x) => x.status === "Selesai" && x.ketuaRekaId)) {
    const lampau = k.id === DEMO_KEGIATAN.dies;
    for (const t of tugasPascaKegiatan(k.selesai)) {
      const lewat = t.tenggat.getTime() < now.getTime();
      // Kegiatan lama: evaluasi dan LPJ sudah selesai dan terverifikasi; kegiatan baru: evaluasi lewat tenggat.
      tugas.push({
        id: demoId(0x510, ++n),
        judul: `${t.judul}: ${k.nama}`,
        deskripsi: "Dibuat otomatis saat Kegiatan berstatus Selesai.",
        penerimaId: k.ketuaRekaId!,
        pemberiId: ketua,
        tenggat: t.tenggat,
        kegiatanId: k.id,
        bidangId: k.bidangId,
        rapatId: null,
        status: lampau ? "Diverifikasi" : lewat ? "Terlambat" : "Baru",
        waktuSelesai: lampau ? new Date(t.tenggat.getTime() - 2 * HARI) : null,
        nilaiKualitas: lampau ? 4 : null,
        catatan: null,
        createdAt: new Date(`${k.selesai}T10:00:00+07:00`),
      });
    }
  }
  for (const d of delegasi) {
    const t = tugasDelegasi(d.tanggalSelesai);
    const lewat = t.tenggat.getTime() < now.getTime();
    tugas.push({
      id: demoId(0x510, ++n),
      judul: `${t.judul}: ${d.namaKegiatanLuar}`,
      deskripsi: "Dibuat otomatis saat Anggota ditunjuk sebagai Delegasi Racana.",
      penerimaId: d.anggotaId,
      pemberiId: ketua,
      tenggat: t.tenggat,
      kegiatanId: d.kegiatanId,
      bidangId: anggota.find((a) => a.id === d.anggotaId)?.bidangId ?? null,
      rapatId: null,
      status: lewat ? "Terlambat" : "Baru",
      waktuSelesai: null,
      nilaiKualitas: null,
      catatan: null,
      createdAt: d.createdAt,
    });
  }

  return { tugas };
});
