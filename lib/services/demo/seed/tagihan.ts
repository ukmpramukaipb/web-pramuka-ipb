/**
 * Data demo Tagihan: tiga tagihan dengan status campuran (lunas, menunggu verifikasi, belum bayar, dibebaskan,
 * satu lewat tenggat, satu ditutup) dan QRIS contoh. Setiap baris Lunas bertaut ke Pemasukan di `demoKeuangan()`
 * sehingga saldo dan transparansi konsisten. Tanggal relatif terhadap saat server dimulai.
 *
 * Akun `anggota@demo` (Citra) sengaja punya satu tagihan belum dibayar dan satu klaim yang pernah ditolak,
 * agar alur Anggota bisa dicoba langsung.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { QrisRecord, StatusTagihanAnggota, TagihanAnggotaRecord, TagihanRecord, TransaksiRecord } from "@/lib/services/keuangan/types";
import { hariIni } from "@/lib/services/organisasi/types";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";
import { DEMO_BUKU_KAS, demoKeuangan } from "./keuangan";

export interface DemoTagihan {
  tagihan: TagihanRecord[];
  baris: TagihanAnggotaRecord[];
  qris: QrisRecord | null;
}

/** Path QRIS contoh; isinya dibuat saat dibuka karena mode demo tidak punya penyimpanan berkas. */
export const PATH_QRIS_CONTOH = "demo/qris/contoh.png";

export const DEMO_TAGIHAN = {
  kaos: demoId(0x610, 1),
  kemah: demoId(0x610, 2),
  raimuna: demoId(0x610, 3),
} as const;

const HARI = 86_400_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

export const demoTagihan = defineDemoCollection<DemoTagihan>("tagihan", () => {
  const now = new Date();
  const lalu = (hari: number) => new Date(now.getTime() - hari * HARI);
  const tanggal = (hari: number) => hariIni(lalu(hari));
  const bendahara = userId("bendahara@");
  const citra = userId("anggota@");
  const aktif = demoAnggota()
    .anggota.filter((a) => a.status === "aktif")
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

  const tagihan: TagihanRecord[] = [
    {
      id: DEMO_TAGIHAN.kaos,
      judul: "Kaos angkatan Racana 2026",
      keterangan: "Kaos hitam lengan panjang dengan sablon logo racana. Ukuran dipilih saat pembagian di sanggar.",
      nominal: 85_000,
      tenggat: tanggal(-12),
      bukuKasId: DEMO_BUKU_KAS.kegiatan,
      sasaran: "semua",
      sasaranJenjang: null,
      ditutup: false,
      ditutupPada: null,
      dibuatOleh: bendahara,
      dibuatPada: lalu(6),
    },
    {
      id: DEMO_TAGIHAN.kemah,
      judul: "Iuran Kemah Bakti Konservasi",
      keterangan: "Biaya konsumsi dan transport tiga hari untuk Calon Pandega.",
      nominal: 150_000,
      tenggat: tanggal(2),
      bukuKasId: DEMO_BUKU_KAS.kegiatan,
      sasaran: "jenjang",
      sasaranJenjang: "calon_pandega",
      ditutup: false,
      ditutupPada: null,
      dibuatOleh: bendahara,
      dibuatPada: lalu(20),
    },
    {
      id: DEMO_TAGIHAN.raimuna,
      judul: "Tiket Raimuna Cabang",
      keterangan: "Kontingen lima orang ke Raimuna Cabang Kota Bogor.",
      nominal: 60_000,
      tenggat: tanggal(25),
      bukuKasId: DEMO_BUKU_KAS.induk,
      sasaran: "pilihan",
      sasaranJenjang: null,
      ditutup: true,
      ditutupPada: lalu(22),
      dibuatOleh: bendahara,
      dibuatPada: lalu(40),
    },
  ];

  const baris: TagihanAnggotaRecord[] = [];
  const transaksiBaru: TransaksiRecord[] = [];
  let nb = 0;
  let nt = 0;

  const tambah = (t: TagihanRecord, anggotaId: string, status: StatusTagihanAnggota, opsi: { hariKlaim?: number; hariVerif?: number; bukti?: boolean; catatan?: string; alasanTolak?: string; catatanBendahara?: string } = {}) => {
    const id = demoId(0x611, ++nb);
    const klaimPada = opsi.hariKlaim !== undefined ? lalu(opsi.hariKlaim) : null;
    const buktiPath = opsi.bukti && status === "menunggu_verifikasi" ? `demo/bukti-tagihan/${id}.png` : null;
    let transaksiId: string | null = null;
    const diverifikasiPada = status === "lunas" || status === "dibebaskan" ? lalu(opsi.hariVerif ?? 1) : null;
    if (status === "lunas") {
      transaksiId = demoId(0x612, ++nt);
      transaksiBaru.push({
        id: transaksiId,
        bukuKasId: t.bukuKasId,
        tanggal: hariIni(diverifikasiPada!),
        jenis: "Pemasukan",
        nominal: t.nominal,
        kategori: "Tagihan",
        keterangan: `Pembayaran tagihan: ${t.judul}`,
        kegiatanId: null,
        pengajuanDanaId: null,
        iuranId: null,
        tagihanAnggotaId: id,
        buktiPath: opsi.bukti ? `demo/bukti-tagihan/${id}.png` : null,
        buktiStatus: "lengkap",
        dibatalkan: false,
        alasanUbah: null,
        dicatatOleh: bendahara,
        createdAt: diverifikasiPada!,
      });
    }
    baris.push({
      id,
      tagihanId: t.id,
      anggotaId,
      status,
      klaimPada,
      buktiPath,
      catatanAnggota: opsi.catatan ?? null,
      alasanTolak: opsi.alasanTolak ?? null,
      catatanBendahara: opsi.catatanBendahara ?? null,
      diverifikasiOleh: diverifikasiPada ? bendahara : null,
      diverifikasiPada,
      transaksiId,
      createdAt: t.dibuatPada,
    });
  };

  // Kaos angkatan: seluruh Anggota aktif, campuran status. Citra belum bayar.
  const [kaos, kemah, raimuna] = tagihan as [TagihanRecord, TagihanRecord, TagihanRecord];
  aktif.forEach((a, i) => {
    if (a.userId === citra) return tambah(kaos, a.id, "belum_bayar");
    if (a.userId === bendahara) return tambah(kaos, a.id, "lunas", { hariKlaim: 5, hariVerif: 5, catatan: "Transfer dari rekening sendiri" });
    if (i === 7) return tambah(kaos, a.id, "dibebaskan", { catatanBendahara: "Sudah menerima kaos dari panitia Dies Natalis" });
    const pola = i % 5;
    if (pola <= 1) return tambah(kaos, a.id, "lunas", { hariKlaim: 4 - pola, hariVerif: 3 - pola, bukti: pola === 0 });
    if (pola === 2) return tambah(kaos, a.id, "menunggu_verifikasi", { hariKlaim: i % 3, bukti: i % 2 === 0, catatan: i % 2 === 0 ? undefined : "Bayar lewat QRIS, atas nama orang tua" });
    tambah(kaos, a.id, "belum_bayar");
  });

  // Kemah: Calon Pandega aktif, sudah lewat tenggat. Klaim Citra pernah ditolak.
  aktif
    .filter((a) => a.jenjang === "calon_pandega")
    .forEach((a, i) => {
      if (a.userId === citra) return tambah(kemah, a.id, "belum_bayar", { alasanTolak: "Nominal pada bukti Rp100.000, kurang Rp50.000. Transfer kekurangannya lalu kirim klaim lagi." });
      const pola = i % 3;
      if (pola === 0) return tambah(kemah, a.id, "lunas", { hariKlaim: 12 - (i % 5), hariVerif: 11 - (i % 5), bukti: true });
      if (pola === 2) return tambah(kemah, a.id, "menunggu_verifikasi", { hariKlaim: 1, bukti: true });
      tambah(kemah, a.id, "belum_bayar");
    });

  // Raimuna: lima Anggota pilihan, sudah ditutup.
  aktif
    .filter((a) => a.userId !== citra)
    .slice(0, 5)
    .forEach((a, i) => tambah(raimuna, a.id, i === 4 ? "dibebaskan" : "lunas", i === 4 ? { catatanBendahara: "Ditanggung dana sponsor kontingen" } : { hariKlaim: 30 - i, hariVerif: 29 - i }));

  demoKeuangan().transaksi.push(...transaksiBaru);

  return {
    tagihan,
    baris,
    qris: { path: PATH_QRIS_CONTOH, mime: "image/png", namaPenerima: "RACANA IPB (CONTOH DEMO)", catatan: "QRIS contoh untuk mode demo. Jangan dipindai untuk membayar sungguhan.", diubahPada: lalu(30).toISOString() },
  };
});
