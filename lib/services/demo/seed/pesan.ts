/**
 * Data demo Modul_Pesan: tiga percakapan contoh (Pembina → Anggota tidak aktif belum dibalas, Ketua DR ↔ Anggota,
 * Pembina ↔ Ketua DR dengan balasan belum dibaca). Waktu relatif terhadap saat server mulai.
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { PercakapanRecord, PesanRecord, PesertaPercakapanRecord } from "@/lib/services/pesan/types";
import { defineDemoCollection, demoId } from "../store";

export interface DemoPesan {
  percakapan: PercakapanRecord[];
  peserta: PesertaPercakapanRecord[];
  pesan: PesanRecord[];
}

const idUser = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

export const demoPesan = defineDemoCollection<DemoPesan>("pesan", () => {
  const sekarang = Date.now();
  const lalu = (jam: number) => new Date(sekarang - jam * 3_600_000);
  const pembina = idUser("pembina");
  const ketua = idUser("ketua");
  const hendra = idUser("hendra");
  const citra = idUser("anggota@");

  const percakapan: PercakapanRecord[] = [];
  const peserta: PesertaPercakapanRecord[] = [];
  const pesan: PesanRecord[] = [];
  let np = 0;
  let nm = 0;

  const buat = (judul: string, dibuatOleh: string, isi: { oleh: string; teks: string; jamLalu: number }[], dibacaOleh: { userId: string; jamLalu: number | null }[]) => {
    const id = demoId(0x700, ++np);
    percakapan.push({ id, judul, dibuatOleh, createdAt: lalu(isi[0]!.jamLalu) });
    for (const d of dibacaOleh) peserta.push({ percakapanId: id, userId: d.userId, terakhirDibaca: d.jamLalu === null ? null : lalu(d.jamLalu) });
    for (const m of isi) {
      const dibaca = dibacaOleh.some((d) => d.userId !== m.oleh && d.jamLalu !== null && d.jamLalu <= m.jamLalu);
      pesan.push({ id: demoId(0x701, ++nm), percakapanId: id, pengirimId: m.oleh, isi: m.teks, dibaca, createdAt: lalu(m.jamLalu) });
    }
  };

  buat(
    "Kami merindukan kehadiranmu di latihan",
    pembina,
    [
      {
        oleh: pembina,
        teks: "Halo Hendra, Bapak lihat belakangan kamu belum sempat hadir latihan. Tidak apa-apa kalau sedang sibuk kuliah. Kalau ada kendala yang bisa dibantu pengurus atau Pembina, kabari saja ya. Pintu sekretariat selalu terbuka untukmu.",
        jamLalu: 24 * 21,
      },
    ],
    [
      { userId: pembina, jamLalu: 24 * 21 },
      { userId: hendra, jamLalu: null },
    ],
  );

  buat(
    "Dokumentasi Pelatihan Dasar",
    ketua,
    [
      { oleh: ketua, teks: "Citra, terima kasih sudah menyelesaikan dokumentasi foto Pelatihan Dasar. Hasilnya rapi dan sudah kami arsipkan.", jamLalu: 24 * 9 },
      { oleh: citra, teks: "Sama-sama, Kak. Kalau ada kegiatan berikutnya yang butuh dokumentasi, saya siap membantu.", jamLalu: 24 * 9 - 3 },
      { oleh: ketua, teks: "Siap. Kemah Bakti Konservasi bulan depan kami masukkan ke daftar tugasmu.", jamLalu: 24 * 8 },
    ],
    [
      { userId: ketua, jamLalu: 24 * 8 },
      { userId: citra, jamLalu: 24 * 8 },
    ],
  );

  buat(
    "Persiapan Musyawarah Racana akhir periode",
    pembina,
    [
      { oleh: pembina, teks: "Raka, bagaimana kesiapan Musyawarah Racana? Mohon kirimkan draf tata tertib dan daftar calon yang diusulkan agar bisa saya pelajari lebih dulu.", jamLalu: 30 },
      { oleh: ketua, teks: "Baik, Pak. Draf tata tertib sudah di Sekretaris, kami kirim paling lambat lusa. Daftar calon masih menunggu hasil penjaringan di tiap bidang.", jamLalu: 5 },
    ],
    [
      { userId: pembina, jamLalu: 29 },
      { userId: ketua, jamLalu: 5 },
    ],
  );

  return { percakapan, peserta, pesan };
});
