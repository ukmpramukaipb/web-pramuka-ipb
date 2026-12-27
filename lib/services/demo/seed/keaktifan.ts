/**
 * Data demo Anggota_Tidak_Aktif (`penanda_tidak_aktif`). Awalnya kosong: pada mode demo cron tidak berjalan,
 * jadi `lib/services/keaktifan` menjalankan rekalkulasi saat halaman keaktifan pertama dibuka hari itu
 * dan menandai anggota yang memenuhi syarat dari data rapat, tugas, dan iuran demo.
 * Skor_Keaktifan sendiri disimpan di `demoAktivitas().skor` (dipakai juga unduh data pribadi).
 */
import type { PenandaRecord } from "@/lib/services/keaktifan/types";
import { defineDemoCollection } from "../store";

export interface DemoKeaktifan {
  penanda: PenandaRecord[];
}

export const demoKeaktifan = defineDemoCollection<DemoKeaktifan>("keaktifan", () => ({ penanda: [] }));
