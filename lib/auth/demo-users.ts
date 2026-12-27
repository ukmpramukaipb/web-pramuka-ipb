import type { Role } from "../authz/roles";

/**
 * Akun demo per Peran. Dipakai:
 *  - mode demo (tanpa Supabase): login via cookie bertanda tangan, data statis di sini;
 *  - `npm run db:seed` dengan SEED_DEMO_USERS=true: dibuat sebagai akun Supabase sungguhan.
 * JANGAN aktifkan akun ini di produksi nyata.
 */
export const DEMO_PASSWORD = "pramuka-demo";

export const DEMO_BIDANG_HUMINFO_ID = "00000000-0000-4000-8000-0000000000b2";
export const DEMO_KEGIATAN_ID = "00000000-0000-4000-8000-0000000000c1";

export interface DemoUser {
  id: string;
  email: string;
  nama: string;
  /** Peran yang ditampilkan di daftar akun demo. */
  label: string;
  roles: readonly { role: Role; bidangKode?: string }[];
  /** Kegiatan yang dipimpin (Ketua_Reka_Kerja). */
  kegiatanIds?: readonly string[];
}

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export const DEMO_USERS: readonly DemoUser[] = [
  { id: uid(1), email: "pembina@demo.racana-ipb.id", nama: "Dr. Hendra Wiratama", label: "Pembina", roles: [{ role: "Pembina" }] },
  {
    id: uid(2),
    email: "ketua@demo.racana-ipb.id",
    nama: "Raka Aditya Pratama",
    label: "Ketua Dewan Racana",
    roles: [{ role: "Ketua_DR" }, { role: "Anggota" }],
  },
  {
    id: uid(3),
    email: "adat@demo.racana-ipb.id",
    nama: "Laras Kinanti",
    label: "Pemangku Adat",
    roles: [{ role: "Pemangku_Adat" }, { role: "Anggota" }],
  },
  {
    id: uid(4),
    email: "sekretaris@demo.racana-ipb.id",
    nama: "Nadia Putri Maharani",
    label: "Sekretaris",
    roles: [{ role: "Sekretaris" }, { role: "Anggota" }],
  },
  {
    id: uid(5),
    email: "bendahara@demo.racana-ipb.id",
    nama: "Fajar Nugroho",
    label: "Bendahara",
    roles: [{ role: "Bendahara" }, { role: "Anggota" }],
  },
  {
    id: uid(6),
    email: "kabid.huminfo@demo.racana-ipb.id",
    nama: "Sekar Ayu Lestari",
    label: "Kepala Bidang Huminfo",
    roles: [{ role: "Kepala_Bidang", bidangKode: "huminfo" }, { role: "Anggota" }],
  },
  {
    id: uid(7),
    email: "huminfo@demo.racana-ipb.id",
    nama: "Bima Satria",
    label: "Staf Huminfo",
    roles: [{ role: "Staf_Huminfo" }, { role: "Anggota" }],
  },
  {
    id: uid(8),
    email: "reka@demo.racana-ipb.id",
    nama: "Dimas Arya Wicaksana",
    label: "Ketua Reka Kerja",
    roles: [{ role: "Ketua_Reka_Kerja" }, { role: "Anggota" }],
    kegiatanIds: [DEMO_KEGIATAN_ID],
  },
  { id: uid(9), email: "anggota@demo.racana-ipb.id", nama: "Citra Anindya", label: "Anggota", roles: [{ role: "Anggota" }] },
  { id: uid(10), email: "admin@demo.racana-ipb.id", nama: "Admin Sistem", label: "Admin Sistem", roles: [{ role: "Admin_Sistem" }] },
  // Anggota yang ditandai tidak aktif pada data demo; dipakai untuk menjajal pesan Pembina dan balasannya.
  { id: uid(11), email: "hendra@demo.racana-ipb.id", nama: "Hendra Gunawan", label: "Anggota (tidak aktif)", roles: [{ role: "Anggota" }] },
  // Pemohon Request_Desain dari bidang lain (tugas 18). Profil Anggota ditautkan lewat nama pada seed anggota.
  {
    id: uid(12),
    email: "kabid.ppm@demo.racana-ipb.id",
    nama: "Andika Saputra",
    label: "Kepala Bidang PPM",
    roles: [{ role: "Kepala_Bidang", bidangKode: "ppm" }, { role: "Anggota" }],
  },
];

export function findDemoUserByEmail(email: string): DemoUser | undefined {
  const needle = email.trim().toLowerCase();
  return DEMO_USERS.find((u) => u.email === needle);
}

export function findDemoUserById(id: string): DemoUser | undefined {
  return DEMO_USERS.find((u) => u.id === id);
}
