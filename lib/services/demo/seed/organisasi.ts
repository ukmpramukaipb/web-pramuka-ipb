/**
 * Data demo organisasi: Periode, Bidang, akun, Peran, dan pengaturan sistem.
 * ID akun = ID akun demo (`lib/auth/demo-users.ts`) agar sesi demo dan data saling tertaut.
 */
import { DEMO_BIDANG_HUMINFO_ID, DEMO_USERS } from "@/lib/auth/demo-users";
import {
  type AkunRecord,
  type BidangRecord,
  PENGATURAN_BAWAAN,
  type PengaturanSistem,
  type PeranRecord,
  type PeriodeRecord,
} from "@/lib/services/organisasi/types";
import { defineDemoCollection, demoId } from "../store";

export const DEMO_PERIODE_LAMA_ID = demoId(0, 0xa1);
export const DEMO_PERIODE_AKTIF_ID = demoId(0, 0xa2);

/** ID Bidang Periode aktif. Huminfo memakai ID yang sama dengan scope sesi demo Kepala_Bidang. */
export const DEMO_BIDANG = {
  bph: demoId(0, 0xb1),
  huminfo: DEMO_BIDANG_HUMINFO_ID,
  ppm: demoId(0, 0xb3),
  diklat: demoId(0, 0xb4),
  rumah_tangga: demoId(0, 0xb5),
} as const;

export const BIDANG_BAWAAN = [
  { kode: "bph", nama: "Badan Pengurus Harian" },
  { kode: "huminfo", nama: "Hubungan Masyarakat dan Informasi" },
  { kode: "ppm", nama: "Pengabdian pada Masyarakat" },
  { kode: "diklat", nama: "Pendidikan dan Latihan" },
  { kode: "rumah_tangga", nama: "Rumah Tangga" },
] as const;

export interface DemoOrganisasi {
  periode: PeriodeRecord[];
  bidang: BidangRecord[];
  akun: AkunRecord[];
  peran: PeranRecord[];
  pengaturan: PengaturanSistem;
}

export const demoOrganisasi = defineDemoCollection<DemoOrganisasi>("organisasi", () => {
  const periode: PeriodeRecord[] = [
    { id: DEMO_PERIODE_LAMA_ID, nama: "2024/2025", mulai: "2024-12-15", selesai: "2025-12-13", aktif: false },
    { id: DEMO_PERIODE_AKTIF_ID, nama: "2025/2026", mulai: "2025-12-14", selesai: "2026-12-31", aktif: true },
  ];
  const bidang: BidangRecord[] = [
    ...BIDANG_BAWAAN.map((b, i) => ({ id: demoId(1, i + 1), periodeId: DEMO_PERIODE_LAMA_ID, kode: b.kode, nama: b.nama, kepalaAnggotaId: null })),
    ...BIDANG_BAWAAN.map((b) => ({ id: DEMO_BIDANG[b.kode], periodeId: DEMO_PERIODE_AKTIF_ID, kode: b.kode, nama: b.nama, kepalaAnggotaId: null })),
  ];
  const huminfo = bidang.find((b) => b.id === DEMO_BIDANG.huminfo);
  const kabid = DEMO_USERS.find((u) => u.email === "kabid.huminfo@demo.racana-ipb.id");
  if (huminfo && kabid) huminfo.kepalaAnggotaId = kabid.id;

  const akun: AkunRecord[] = DEMO_USERS.map((u) => ({ id: u.id, email: u.email, nama: u.nama, status: "aktif" }));
  let n = 0;
  const peran: PeranRecord[] = DEMO_USERS.flatMap((u) =>
    u.roles.map((r) => {
      const lintas = r.role === "Anggota" || r.role === "Pembina" || r.role === "Admin_Sistem";
      const kodeBidang = r.bidangKode as keyof typeof DEMO_BIDANG | undefined;
      return {
        id: demoId(2, ++n),
        userId: u.id,
        role: r.role,
        bidangId: kodeBidang ? DEMO_BIDANG[kodeBidang] : null,
        periodeId: lintas ? null : DEMO_PERIODE_AKTIF_ID,
        mulai: lintas ? "2024-12-15" : "2025-12-14",
        selesai: null,
      };
    }),
  );
  return { periode, bidang, akun, peran, pengaturan: { ...structuredClone(PENGATURAN_BAWAAN), pendaftaranDibuka: true } };
});
