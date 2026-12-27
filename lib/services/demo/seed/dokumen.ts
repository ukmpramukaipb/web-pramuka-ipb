/**
 * Data demo Modul_Dokumen (Req 26): LPJ, SK, risalah, proposal, surat masuk/keluar bernomor, dan arsip Periode lama
 * pada beragam tingkat akses. Berkas contoh tidak punya isi sungguhan; unduhan menampilkan gambar contoh
 * (lihat `app/api/dokumen/berkas/route.ts`). Dokumen dari Request_Desain ditambahkan oleh seed desain.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { JenisDokumen, TingkatAkses } from "@/lib/domain/dokumen";
import { nomorSuratBerikut } from "@/lib/domain/penomoran";
import { tahunWIB } from "@/lib/domain/waktu";
import { PENGATURAN_BAWAAN } from "@/lib/services/organisasi/types";
import { defineDemoCollection, demoId } from "../store";
import { DEMO_KEGIATAN } from "./kegiatan";
import { DEMO_BIDANG, DEMO_PERIODE_AKTIF_ID, DEMO_PERIODE_LAMA_ID } from "./organisasi";

export type JenisDokumenDemo = JenisDokumen;
export type TingkatAksesDemo = TingkatAkses;

export interface DokumenRecord {
  id: string;
  judul: string;
  jenis: JenisDokumen;
  periodeId: string;
  bidangId: string | null;
  kegiatanId: string | null;
  tingkatAkses: TingkatAkses;
  /** Null = berkas belum diunggah (Surat Keluar yang baru diberi nomor). */
  berkasPath: string | null;
  /** Bucket tempat `berkasPath` berada (`dokumen`, atau `desain` untuk versi final Request_Desain). */
  berkasBucket: string;
  berkasNama: string | null;
  keterangan: string | null;
  nomorSurat: string | null;
  /** Urut dan tahun (WIB) penomoran Surat Keluar; null untuk dokumen lain. */
  nomorUrut: number | null;
  tahunSurat: number | null;
  /** Tugas LPJ yang dipenuhi dokumen ini (Req 26.5). */
  tugasId: string | null;
  diunggahOleh: string | null;
  /** Asal dokumen, mis. `request_desain:<id>`. */
  sumber: string | null;
  createdAt: Date;
}

export interface DemoDokumen {
  dokumen: DokumenRecord[];
}

const HARI = 86_400_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

type Contoh = Partial<DokumenRecord> & Pick<DokumenRecord, "judul" | "jenis" | "tingkatAkses"> & { hariLalu: number; berkas: string };

export const demoDokumen = defineDemoCollection<DemoDokumen>("dokumen", () => {
  const now = Date.now();
  const sekretaris = userId("sekretaris@");
  const ketua = userId("ketua@");
  const adat = userId("adat@");
  const bendahara = userId("bendahara@");
  const kabidPpm = userId("kabid.ppm@");
  const kabidHuminfo = userId("kabid.huminfo@");
  const reka = userId("reka@");

  const dokumen: DokumenRecord[] = [];
  let n = 0;
  const urutPerTahun = new Map<number, number>();
  const tambah = (c: Contoh) => {
    const createdAt = new Date(now - c.hariLalu * HARI);
    const { hariLalu: _h, berkas, ...isi } = c;
    void _h;
    dokumen.push({
      id: demoId(0x700, ++n),
      periodeId: DEMO_PERIODE_AKTIF_ID,
      bidangId: null,
      kegiatanId: null,
      berkasPath: `demo/contoh/${berkas}`,
      berkasBucket: "dokumen",
      berkasNama: berkas,
      keterangan: null,
      nomorSurat: null,
      nomorUrut: null,
      tahunSurat: null,
      tugasId: null,
      diunggahOleh: sekretaris,
      sumber: null,
      createdAt,
      ...isi,
    });
  };
  /** Surat Keluar bernomor: urut per tahun WIB mengikuti format bawaan, sama seperti service. */
  const surat = (c: Omit<Contoh, "jenis" | "berkas"> & { berkas?: string }) => {
    const tanggal = new Date(now - c.hariLalu * HARI);
    const tahun = tahunWIB(tanggal);
    const { nomor, urut } = nomorSuratBerikut(PENGATURAN_BAWAAN.formatNomorSurat, urutPerTahun.get(tahun) ?? 0, tanggal);
    urutPerTahun.set(tahun, urut);
    tambah({ ...c, jenis: "Surat_Keluar", berkas: c.berkas ?? `${nomor.replaceAll("/", "-")}.pdf`, nomorSurat: nomor, nomorUrut: urut, tahunSurat: tahun });
  };

  // ---- Periode aktif ----
  tambah({
    judul: "LPJ Dies Natalis Racana",
    jenis: "LPJ_Kegiatan",
    tingkatAkses: "Pengurus",
    hariLalu: 48,
    berkas: "lpj-dies-natalis.pdf",
    kegiatanId: DEMO_KEGIATAN.dies,
    bidangId: DEMO_BIDANG.bph,
    diunggahOleh: reka,
    keterangan: "Laporan pertanggungjawaban kegiatan, rincian anggaran dan realisasi, serta dokumentasi.",
  });
  tambah({
    judul: "LPJ Pelatihan Dasar Calon Pandega",
    jenis: "LPJ_Kegiatan",
    tingkatAkses: "Pengurus",
    hariLalu: 21,
    berkas: "lpj-pelatihan-dasar.pdf",
    kegiatanId: DEMO_KEGIATAN.pelatihanDasar,
    bidangId: DEMO_BIDANG.diklat,
    diunggahOleh: kabidPpm,
    keterangan: "LPJ Bidang Diklat, termasuk daftar hadir peserta dan sertifikat.",
  });
  tambah({
    judul: "Notulen Rapat Kerja Dewan Racana",
    jenis: "Risalah_Rapat",
    tingkatAkses: "Anggota",
    hariLalu: 90,
    berkas: "notulen-rapat-kerja.pdf",
    bidangId: DEMO_BIDANG.bph,
    diunggahOleh: sekretaris,
    keterangan: "Risalah pengesahan program kerja Periode 2025/2026.",
  });
  tambah({
    judul: "Notulen Rapat BPH Bulanan",
    jenis: "Risalah_Rapat",
    tingkatAkses: "BPH_Pembina",
    hariLalu: 12,
    berkas: "notulen-rapat-bph.pdf",
    bidangId: DEMO_BIDANG.bph,
    diunggahOleh: sekretaris,
    keterangan: "Pembahasan evaluasi kinerja bidang dan rencana pembinaan anggota tidak aktif.",
  });
  tambah({
    judul: "SK Susunan Pengurus Dewan Racana 2025/2026",
    jenis: "Surat_Mandat",
    tingkatAkses: "Anggota",
    hariLalu: 330,
    berkas: "sk-susunan-pengurus.pdf",
    diunggahOleh: ketua,
    keterangan: "Surat keputusan susunan Dewan Racana hasil Musyawarah Racana.",
  });
  tambah({
    judul: "SK Pengangkatan Kepala Bidang",
    jenis: "Surat_Tugas",
    tingkatAkses: "Pengurus",
    hariLalu: 325,
    berkas: "sk-kepala-bidang.pdf",
    diunggahOleh: ketua,
  });
  tambah({
    judul: "Proposal Bakti Desa Cibanteng",
    jenis: "Lainnya",
    tingkatAkses: "Pengurus",
    hariLalu: 80,
    berkas: "proposal-bakti-desa.pdf",
    kegiatanId: DEMO_KEGIATAN.baktiDesa,
    bidangId: DEMO_BIDANG.ppm,
    diunggahOleh: kabidPpm,
    keterangan: "Proposal kegiatan dan anggaran kebutuhan Rp6.500.000 untuk taman baca dan sanitasi.",
  });
  tambah({
    judul: "Proposal Kemah Bakti Konservasi Cibodas",
    jenis: "Lainnya",
    tingkatAkses: "BPH_Pembina",
    hariLalu: 9,
    berkas: "proposal-kemah-konservasi.pdf",
    kegiatanId: DEMO_KEGIATAN.kemah,
    diunggahOleh: ketua,
    keterangan: "Proposal menunggu persetujuan Pembina.",
  });
  tambah({
    judul: "Rencana Anggaran Internal Dewan Racana 2026",
    jenis: "Lainnya",
    tingkatAkses: "Pengurus",
    hariLalu: 35,
    berkas: "anggaran-internal-2026.xlsx",
    diunggahOleh: bendahara,
    keterangan: "Rencana pemasukan dan pengeluaran internal Dewan Racana, hanya untuk pengurus.",
  });
  tambah({
    judul: "Adat Racana: Tata Upacara dan Tata Tertib Latihan",
    jenis: "Adat_Racana",
    tingkatAkses: "Anggota",
    hariLalu: 200,
    berkas: "adat-racana-tata-tertib.pdf",
    diunggahOleh: adat,
    keterangan: "Pedoman adat, tata upacara pembukaan latihan, dan tata tertib sekretariat.",
  });
  tambah({
    judul: "Panduan Pendaftaran Tamu Racana",
    jenis: "Lainnya",
    tingkatAkses: "Publik",
    hariLalu: 60,
    berkas: "panduan-pendaftaran.pdf",
    diunggahOleh: sekretaris,
    keterangan: "Syarat dan alur penerimaan Tamu Racana untuk calon anggota.",
  });
  tambah({
    judul: "Laporan Akhir Bidang Huminfo Semester Ganjil",
    jenis: "Laporan_Akhir_Bidang",
    tingkatAkses: "Pengurus",
    hariLalu: 28,
    berkas: "laporan-huminfo-ganjil.pdf",
    bidangId: DEMO_BIDANG.huminfo,
    diunggahOleh: kabidHuminfo,
    keterangan: "Capaian konten, jangkauan media sosial, dan ringkasan request desain.",
  });
  tambah({
    judul: "Surat Masuk: Undangan Kemah Bakti Gugusdepan",
    jenis: "Surat_Masuk",
    tingkatAkses: "Pengurus",
    hariLalu: 16,
    berkas: "undangan-kemah-bakti.pdf",
    keterangan: "Dari Kwartir Cabang Bogor. Nomor asal 114/KWARCAB/IX/2026.",
  });

  surat({ judul: "Undangan Rapat Kerja Dewan Racana", tingkatAkses: "Anggota", hariLalu: 75, keterangan: "Kepada: Seluruh Anggota Racana. Undangan pengesahan program kerja." });
  surat({ judul: "Permohonan Izin Penggunaan Lapangan Bakti Desa", tingkatAkses: "Pengurus", hariLalu: 40, bidangId: DEMO_BIDANG.ppm, kegiatanId: DEMO_KEGIATAN.baktiDesa, keterangan: "Kepada: Kepala Desa Cibanteng. Permohonan izin kegiatan." });
  surat({ judul: "Surat Tugas Delegasi Kemah Pandega Nasional", tingkatAkses: "BPH_Pembina", hariLalu: 19, keterangan: "Kepada: Panitia Kemah Pandega Nasional. Penugasan delegasi Racana." });
  surat({ judul: "Pemberitahuan Jadwal Latihan Gabungan", tingkatAkses: "Anggota", hariLalu: 6, kegiatanId: DEMO_KEGIATAN.latihanGabungan, keterangan: "Kepada: Seluruh Racana se-Bogor." });

  // ---- Periode lama (arsip) ----
  tambah({
    judul: "Laporan Pertanggungjawaban Dewan Racana 2024/2025",
    jenis: "Laporan_Akhir_Bidang",
    tingkatAkses: "Anggota",
    hariLalu: 400,
    berkas: "lpj-dewan-racana-2024-2025.pdf",
    periodeId: DEMO_PERIODE_LAMA_ID,
    diunggahOleh: ketua,
    keterangan: "Laporan akhir masa jabatan Dewan Racana periode sebelumnya.",
  });
  tambah({
    judul: "LPJ Dies Natalis Racana 2025",
    jenis: "LPJ_Kegiatan",
    tingkatAkses: "Pengurus",
    hariLalu: 420,
    berkas: "lpj-dies-natalis-2025.pdf",
    periodeId: DEMO_PERIODE_LAMA_ID,
    diunggahOleh: sekretaris,
  });

  return { dokumen };
});
