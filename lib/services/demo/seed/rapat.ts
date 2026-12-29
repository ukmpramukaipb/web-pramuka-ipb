/**
 * Data demo Rapat & Presensi: rapat lampau (presensi lengkap + Risalah_Rapat terbit dengan riwayat versi),
 * rapat mendatang, satu rapat dibatalkan, dan beberapa Izin. Waktu dihitung relatif terhadap saat server
 * mulai agar kalender selalu terisi. ID Anggota akun demo = ID akun (lihat seed anggota).
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { StatusPresensi } from "@/lib/domain/presensi";
import { type JenisRapat, mensyaratkanKuorum, tentukanPesertaWajib } from "@/lib/domain/rapat";
import type { IzinRecord, PresensiRecord, RapatRecord, RisalahRecord, RisalahVersiRecord } from "@/lib/services/rapat/types";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";
import { DEMO_KEGIATAN, demoKegiatan } from "./kegiatan";
import { demoOrganisasi, DEMO_BIDANG } from "./organisasi";
import { demoTugas } from "./tugas";

export interface DemoRapat {
  rapat: RapatRecord[];
  peserta: { rapatId: string; anggotaId: string }[];
  presensi: PresensiRecord[];
  izin: IzinRecord[];
  risalah: RisalahRecord[];
  risalahVersi: RisalahVersiRecord[];
}

const SEKRETARIS_ID = DEMO_USERS.find((u) => u.email.startsWith("sekretaris"))!.id;
const KETUA_ID = DEMO_USERS.find((u) => u.email.startsWith("ketua"))!.id;
const KABID_ID = DEMO_USERS.find((u) => u.email.startsWith("kabid"))!.id;
const userIdReka = () => DEMO_USERS.find((u) => u.email.startsWith("reka@"))!.id;

const MENIT = 60_000;
const HARI = 24 * 60 * MENIT;

/** Hari ke-`offset` dari hari ini (WIB) pada jam dinding tertentu, sebagai instan UTC. */
function pada(sekarang: Date, offsetHari: number, jam: number, menit = 0): Date {
  const wib = new Date(sekarang.getTime() + 7 * 60 * MENIT);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() + offsetHari, jam - 7, menit));
}

export const demoRapat = defineDemoCollection<DemoRapat>("rapat", () => {
  const sekarang = new Date();
  const { anggota } = demoAnggota();
  const org = demoOrganisasi();
  const kepalaBidangAnggotaIds = org.peran.filter((p) => p.role === "Kepala_Bidang").map((p) => p.userId);
  const kontek = (bidangId: string | null) => ({ anggota, bphBidangId: DEMO_BIDANG.bph, kepalaBidangAnggotaIds, bidangId });

  const rapat: RapatRecord[] = [];
  const peserta: DemoRapat["peserta"] = [];
  const presensi: PresensiRecord[] = [];
  const izin: IzinRecord[] = [];
  const risalah: RisalahRecord[] = [];
  const risalahVersi: RisalahVersiRecord[] = [];
  let n = 0;
  let np = 0;

  const buat = (v: {
    jenis: JenisRapat;
    judul: string;
    mulai: Date;
    durasiMenit: number;
    lokasi?: string;
    tautan?: string;
    agenda: string;
    bidangId?: string | null;
    status?: RapatRecord["status"];
    oleh?: string;
  }): RapatRecord => {
    const r: RapatRecord = {
      id: demoId(0x400, ++n),
      jenisRapat: v.jenis,
      judul: v.judul,
      mulai: v.mulai,
      selesai: new Date(v.mulai.getTime() + v.durasiMenit * MENIT),
      lokasi: v.lokasi ?? null,
      tautan: v.tautan ?? null,
      agenda: v.agenda,
      bidangId: v.bidangId ?? null,
      kegiatanId: null,
      wajibKuorum: mensyaratkanKuorum(v.jenis),
      dibuatOleh: v.oleh ?? SEKRETARIS_ID,
      status: v.status ?? "terjadwal",
      sesiPresensiBuka: false,
      createdAt: new Date(v.mulai.getTime() - 7 * HARI),
    };
    rapat.push(r);
    for (const id of tentukanPesertaWajib(v.jenis, kontek(r.bidangId))) peserta.push({ rapatId: r.id, anggotaId: id });
    return r;
  };

  /**
   * Anggota yang sengaja selalu Alpa agar modul Keaktifan punya contoh Anggota_Tidak_Aktif:
   * Hendra Gunawan (3 Alpa berturut-turut), Rizky Firmansyah (tidak pernah hadir sejak bergabung),
   * dan Intan Permatasari (Alpa pada setiap rapat yang mewajibkannya).
   */
  const selaluAlpa = new Set(["Hendra Gunawan", "Rizky Firmansyah", "Intan Permatasari"].map((nama) => anggota.find((a) => a.nama === nama)!.id));

  /** Presensi deterministik untuk rapat yang sudah ditutup (setiap Peserta_Wajib punya satu status). */
  const isiPresensi = (r: RapatRecord, pola: "bawaan" | "riwayat" = "bawaan", k = 0) => {
    const ids = peserta.filter((p) => p.rapatId === r.id).map((p) => p.anggotaId);
    ids.forEach((anggotaId, i) => {
      const v = (i * 5 + k * 3) % 13;
      const riwayat: StatusPresensi = v === 0 ? "Alpa" : v === 1 ? "Izin" : v === 2 ? "Terlambat" : v === 3 ? "Sakit" : "Hadir";
      const bawaan: StatusPresensi = i % 9 === 4 ? "Alpa" : i % 7 === 3 ? "Izin" : i % 11 === 5 ? "Sakit" : i % 6 === 2 ? "Terlambat" : "Hadir";
      const status: StatusPresensi = selaluAlpa.has(anggotaId) ? "Alpa" : pola === "riwayat" ? riwayat : bawaan;
      const hadir = status === "Hadir" || status === "Terlambat";
      presensi.push({
        id: demoId(0x401, ++np),
        rapatId: r.id,
        anggotaId,
        status,
        waktuPresensi: hadir ? new Date(r.mulai.getTime() + (status === "Hadir" ? (i % 9) * MENIT : (16 + (i % 12)) * MENIT)) : null,
        dikoreksiOleh: null,
        alasanKoreksi: null,
        createdAt: r.mulai,
      });
    });
  };

  // ---- Lampau (sesi ditutup) ----
  const bph = buat({
    jenis: "Rapat_BPH",
    judul: "Rapat BPH bulanan: evaluasi program Oktober",
    mulai: pada(sekarang, -21, 19, 30),
    durasiMenit: 120,
    lokasi: "Sekretariat Pramuka IPB, Gedung Student Center",
    agenda: "1. Evaluasi program kerja bulan lalu\n2. Rencana kegiatan akhir tahun\n3. Pembagian tugas persiapan Musyawarah Racana",
    oleh: KETUA_ID,
    status: "selesai",
  });
  isiPresensi(bph);

  const pimpinan = buat({
    jenis: "Rapat_Pimpinan",
    judul: "Rapat Pimpinan: sinkronisasi program bidang",
    mulai: pada(sekarang, -10, 19, 0),
    durasiMenit: 90,
    tautan: "https://meet.google.com/pram-uka-ipb",
    agenda: "1. Laporan perkembangan tiap bidang\n2. Kendala anggaran dan sumber daya\n3. Tindak lanjut keaktifan anggota",
    status: "selesai",
  });
  isiPresensi(pimpinan);

  const latihan = buat({
    jenis: "Latihan",
    judul: "Latihan rutin: navigasi darat dan peta kompas",
    mulai: pada(sekarang, -3, 16, 0),
    durasiMenit: 150,
    lokasi: "Lapangan Rektorat IPB",
    agenda: "Pemanasan, teori peta dan kompas, praktik azimuth, evaluasi.",
    bidangId: null,
    oleh: KETUA_ID,
    status: "selesai",
  });
  isiPresensi(latihan);

  // Riwayat Latihan pekanan sebelumnya (dasar perhitungan kehadiran Skor_Keaktifan dalam Jendela_Penilaian).
  [28, 35, 42, 49, 56, 63].forEach((hariLalu, k) => {
    const lat = buat({
      jenis: "Latihan",
      judul: `Latihan rutin pekan ke-${k + 1} sebelumnya`,
      mulai: pada(sekarang, -hariLalu, 16, 0),
      durasiMenit: 150,
      lokasi: "Lapangan Rektorat IPB",
      agenda: "Latihan rutin Racana: baris-berbaris, kepramukaan, dan evaluasi pekanan.",
      oleh: KETUA_ID,
      status: "selesai",
    });
    isiPresensi(lat, "riwayat", k + 1);
  });

  // Riwayat 3–5 bulan lalu agar tren kehadiran 6 bulan di dasbor Pembina (Req 15.1) punya data.
  [96, 104, 112, 126, 134, 142, 157, 165, 173].forEach((hariLalu, k) => {
    const lat = buat({
      jenis: "Latihan",
      judul: `Latihan rutin arsip ke-${k + 1}`,
      mulai: pada(sekarang, -hariLalu, 16, 0),
      durasiMenit: 150,
      lokasi: "Lapangan Rektorat IPB",
      agenda: "Latihan rutin Racana: kepramukaan dan evaluasi pekanan.",
      oleh: KETUA_ID,
      status: "selesai",
    });
    isiPresensi(lat, "riwayat", k + 11);
  });

  // Rapat Reka Kerja Bakti Desa (kegiatan berlangsung): peserta = susunan Reka Kerja, bukan seluruh Anggota.
  const kg = demoKegiatan();
  const rekaBakti = kg.reka.find((r) => r.kegiatanId === DEMO_KEGIATAN.baktiDesa)!;
  const rapatReka = buat({
    jenis: "Rapat_Reka_Kerja",
    judul: "Rapat Reka Kerja Bakti Desa: evaluasi hari kedua",
    mulai: pada(sekarang, -1, 20, 0),
    durasiMenit: 45,
    tautan: "https://meet.google.com/bak-ti-des",
    agenda: "Evaluasi renovasi taman baca, kebutuhan cat tambahan, dan jadwal penyuluhan sanitasi.",
    status: "selesai",
    oleh: userIdReka(),
  });
  rapatReka.kegiatanId = DEMO_KEGIATAN.baktiDesa;
  for (let i = peserta.length - 1; i >= 0; i--) if (peserta[i]!.rapatId === rapatReka.id) peserta.splice(i, 1);
  kg.rekaAnggota
    .filter((x) => x.rekaKerjaId === rekaBakti.id)
    .forEach((x, i) => {
      peserta.push({ rapatId: rapatReka.id, anggotaId: x.anggotaId });
      const status: StatusPresensi = i === 4 ? "Izin" : i === 2 ? "Terlambat" : "Hadir";
      const hadir = status !== "Izin";
      presensi.push({
        id: demoId(0x401, ++np),
        rapatId: rapatReka.id,
        anggotaId: x.anggotaId,
        status,
        waktuPresensi: hadir ? new Date(rapatReka.mulai.getTime() + (status === "Hadir" ? 2 : 14) * MENIT) : null,
        dikoreksiOleh: null,
        alasanKoreksi: null,
        createdAt: rapatReka.mulai,
      });
    });

  buat({
    jenis: "Rapat_Bidang",
    judul: "Rapat Bidang PPM: rencana bakti desa",
    mulai: pada(sekarang, -6, 20, 0),
    durasiMenit: 60,
    lokasi: "Selasar Fakultas Pertanian",
    agenda: "Penentuan lokasi dan jadwal bakti desa.",
    bidangId: DEMO_BIDANG.ppm,
    status: "dibatalkan",
  });

  // ---- Risalah terbit (2 versi) pada Rapat BPH, dengan tindak lanjut → Tugas ----
  const rbph: RisalahRecord = {
    id: demoId(0x402, 1),
    rapatId: bph.id,
    isi: [
      "Rapat dibuka pukul 19.40 WIB oleh Ketua Dewan Racana. Kuorum tercapai.",
      "",
      "Keputusan:",
      "1. Evaluasi program Oktober: kegiatan Pelatihan Dasar berjalan baik, kehadiran peserta 86%.",
      "2. Rencana akhir tahun: Bakti Desa dijadwalkan Desember, anggaran diajukan ke Bendahara.",
      "3. Persiapan Musyawarah Racana dibagi ke Sekretaris dan Pemangku Adat.",
      "",
      "Rapat ditutup pukul 21.20 WIB.",
    ].join("\n"),
    versi: 2,
    diterbitkan: true,
    diterbitkanPada: new Date(bph.mulai.getTime() + 2 * HARI),
    diubahOleh: SEKRETARIS_ID,
    diubahPada: new Date(bph.mulai.getTime() + 3 * HARI),
    lampiranPath: null,
    lampiranNama: null,
    lampiranUkuran: null,
  };
  risalah.push(rbph);
  risalahVersi.push(
    { id: demoId(0x403, 1), risalahId: rbph.id, versi: 1, isi: "Rapat dibuka pukul 19.40 WIB. Keputusan: evaluasi Oktober, rencana akhir tahun, persiapan Musyawarah Racana.", dibuatOleh: SEKRETARIS_ID, createdAt: new Date(bph.mulai.getTime() + 2 * HARI) },
    { id: demoId(0x403, 2), risalahId: rbph.id, versi: 2, isi: rbph.isi, dibuatOleh: SEKRETARIS_ID, createdAt: rbph.diubahPada },
  );
  const tugas = demoTugas().tugas;
  tugas.push(
    {
      id: demoId(0x404, 1),
      judul: "Susun proposal anggaran Bakti Desa",
      deskripsi: `Tindak lanjut ${bph.judul}.`,
      penerimaId: KABID_ID,
      pemberiId: SEKRETARIS_ID,
      tenggat: pada(sekarang, 5, 17),
      kegiatanId: null,
      bidangId: null,
      rapatId: bph.id,
      status: "Baru",
      waktuSelesai: null,
      nilaiKualitas: null,
      catatan: null,
      createdAt: rbph.diterbitkanPada!,
    },
    {
      id: demoId(0x404, 2),
      judul: "Siapkan draf agenda Musyawarah Racana",
      deskripsi: `Tindak lanjut ${bph.judul}.`,
      penerimaId: SEKRETARIS_ID,
      pemberiId: SEKRETARIS_ID,
      tenggat: pada(sekarang, 12, 17),
      kegiatanId: null,
      bidangId: null,
      rapatId: bph.id,
      status: "Baru",
      waktuSelesai: null,
      nilaiKualitas: null,
      catatan: null,
      createdAt: rbph.diterbitkanPada!,
    },
  );

  // Risalah draf (belum terbit) pada Rapat Pimpinan.
  risalah.push({
    id: demoId(0x402, 2),
    rapatId: pimpinan.id,
    isi: "Draf: Laporan tiap bidang disampaikan. Kendala anggaran Huminfo dibahas; usulan penambahan dana konten diteruskan ke Bendahara.",
    versi: 1,
    diterbitkan: false,
    diterbitkanPada: null,
    diubahOleh: SEKRETARIS_ID,
    diubahPada: new Date(pimpinan.mulai.getTime() + 3 * 60 * MENIT),
    lampiranPath: null,
    lampiranNama: null,
    lampiranUkuran: null,
  });

  // ---- Mendatang ----
  const bidangHuminfo = buat({
    jenis: "Rapat_Bidang",
    judul: "Rapat Bidang Huminfo: kalender konten Desember",
    mulai: pada(sekarang, 1, 19, 30),
    durasiMenit: 90,
    tautan: "https://meet.google.com/hum-inf-ipb",
    agenda: "Kalender konten, pembagian desain poster, evaluasi insight media sosial.",
    bidangId: DEMO_BIDANG.huminfo,
    oleh: KABID_ID,
  });
  const latihanDepan = buat({
    jenis: "Latihan",
    judul: "Latihan rutin: tali-temali dan pioneering",
    mulai: pada(sekarang, 3, 16, 0),
    durasiMenit: 150,
    lokasi: "Lapangan Rektorat IPB",
    agenda: "Simpul dasar, tandu darurat, menara pandang mini.",
    oleh: KETUA_ID,
  });
  buat({
    jenis: "Rapat_Pimpinan",
    judul: "Rapat Pimpinan: persiapan Musyawarah Racana",
    mulai: pada(sekarang, 6, 19, 30),
    durasiMenit: 90,
    lokasi: "Sekretariat Pramuka IPB",
    agenda: "Susunan acara, tata tertib, pembagian panitia.",
  });
  buat({
    jenis: "Musyawarah_Racana",
    judul: "Musyawarah Racana akhir periode",
    mulai: pada(sekarang, 18, 9, 0),
    durasiMenit: 360,
    lokasi: "Aula Gedung Andi Hakim Nasoetion",
    agenda: "Laporan pertanggungjawaban Dewan Racana, pemilihan Ketua DR baru, penetapan program kerja.",
    oleh: KETUA_ID,
  });

  // ---- Izin contoh ----
  const citra = DEMO_USERS.find((u) => u.email.startsWith("anggota@"))!.id;
  const bayu = anggota.find((a) => a.nama === "Bayu Anggara")!.id;
  const dewi = anggota.find((a) => a.nama === "Ayu Wulandari")!.id;
  izin.push(
    { id: demoId(0x405, 1), rapatId: latihanDepan.id, anggotaId: citra, jenis: "Izin", alasan: "Mengikuti praktikum lapang yang bertabrakan dengan jadwal latihan.", buktiPath: null, status: "Menunggu", alasanTolak: null, diputuskanOleh: null, createdAt: new Date(sekarang.getTime() - 2 * 60 * MENIT) },
    { id: demoId(0x405, 2), rapatId: latihanDepan.id, anggotaId: bayu, jenis: "Sakit", alasan: "Demam dan dianjurkan istirahat oleh dokter.", buktiPath: null, status: "Disetujui", alasanTolak: null, diputuskanOleh: SEKRETARIS_ID, createdAt: new Date(sekarang.getTime() - 20 * 60 * MENIT) },
    { id: demoId(0x405, 3), rapatId: bidangHuminfo.id, anggotaId: dewi, jenis: "Izin", alasan: "Keperluan keluarga di luar kota.", buktiPath: null, status: "Ditolak", alasanTolak: "Pembahasan kalender konten membutuhkan seluruh anggota bidang; mohon hadir daring.", diputuskanOleh: KABID_ID, createdAt: new Date(sekarang.getTime() - 30 * 60 * MENIT) },
  );

  // Izin disetujui sudah tercermin sebagai Status_Presensi (Req 7.3).
  presensi.push({ id: demoId(0x401, ++np), rapatId: latihanDepan.id, anggotaId: bayu, status: "Sakit", waktuPresensi: null, dikoreksiOleh: null, alasanKoreksi: null, createdAt: new Date(sekarang.getTime() - 20 * 60 * MENIT) });

  return { rapat, peserta, presensi, izin, risalah, risalahVersi };
});
