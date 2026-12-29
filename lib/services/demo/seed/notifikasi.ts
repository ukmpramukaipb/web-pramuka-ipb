/** Data demo notifikasi, outbox, dan preferensi email (Req 25). */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { NotifikasiRecord, OutboxRecord, PreferensiRecord } from "@/lib/notif/types";
import { defineDemoCollection, demoId } from "../store";

export interface DemoNotifikasi {
  notifikasi: NotifikasiRecord[];
  outbox: OutboxRecord[];
  preferensi: PreferensiRecord[];
  /** Email yang "terkirim" pada mode demo (tanpa BREVO_API_KEY dan RESEND_API_KEY), terbaru di akhir. */
  emailTerkirim: { ke: string; subjek: string; waktu: Date }[];
}

type Contoh = Pick<NotifikasiRecord, "kategori" | "judul" | "isi" | "tautan"> & { menitLalu: number; dibaca?: boolean };

const UMUM: Contoh[] = [
  { kategori: "rapat", judul: "Latihan rutin Sabtu, 15.00 WIB", isi: "Sekretariat Racana, Gedung Student Center IPB. Jangan lupa presensi QR.", tautan: "/anggota/kalender", menitLalu: 45 },
  { kategori: "keuangan", judul: "Tagihan iuran bulan ini sudah terbit", isi: "Iuran Rp10.000 jatuh tempo akhir bulan.", tautan: "/anggota/iuran", menitLalu: 60 * 26 },
  { kategori: "keaktifan", judul: "Skor Keaktifan Anda diperbarui", isi: "Lihat rincian komponen kehadiran, tugas, Reka Kerja, dan iuran.", tautan: "/anggota/keaktifan", menitLalu: 60 * 50, dibaca: true },
];

const PER_PERAN: Partial<Record<string, Contoh[]>> = {
  Sekretaris: [
    { kategori: "dokumen", judul: "LPJ Bakti Desa Cibanteng menunggu verifikasi", isi: null, tautan: "/pengurus/dokumen", menitLalu: 90 },
    { kategori: "sistem", judul: "12 Anggota belum daftar ulang Periode 2025/2026", isi: "Ingatkan sebelum Musyawarah Racana berikutnya.", tautan: "/pengurus/anggota/daftar-ulang", menitLalu: 60 * 5 },
  ],
  Pemangku_Adat: [
    { kategori: "keaktifan", judul: "Taufik Hidayat ditandai tidak aktif", isi: "Alpa 3 rapat berturut-turut.", tautan: "/pengurus/anggota/surat-peringatan", menitLalu: 120 },
  ],
  Pembina: [
    { kategori: "persetujuan", judul: "Pelantikan Pandega menunggu persetujuan", isi: "3 Calon Pandega diajukan Dewan Racana.", tautan: "/pembina/persetujuan", menitLalu: 30 },
  ],
  Admin_Sistem: [{ kategori: "sistem", judul: "Periode 2025/2026 aktif", isi: "Peran kepengurusan periode lama telah diakhiri.", tautan: "/pengurus/admin/periode", menitLalu: 60 * 24 * 3 }],
  Kepala_Bidang: [{ kategori: "request_desain", judul: "Desain poster Bakti Desa siap direview", isi: "HMI-2026-0012", tautan: "/anggota/request-desain", menitLalu: 15 }],
};

export const demoNotifikasi = defineDemoCollection<DemoNotifikasi>("notifikasi", () => {
  const now = Date.now();
  const notifikasi: NotifikasiRecord[] = [];
  let n = 0;
  for (const u of DEMO_USERS) {
    const roles = u.roles.map((r) => r.role);
    const contoh = [...roles.flatMap((r) => PER_PERAN[r] ?? []), ...(roles.includes("Anggota") ? UMUM : [])];
    for (const c of contoh) {
      notifikasi.push({
        id: demoId(0x300, ++n),
        userId: u.id,
        kategori: c.kategori,
        judul: c.judul,
        isi: c.isi,
        tautan: c.tautan,
        dibaca: c.dibaca ?? false,
        dibuatPada: new Date(now - c.menitLalu * 60_000),
      });
    }
  }
  return { notifikasi, outbox: [], preferensi: [], emailTerkirim: [] };
});
