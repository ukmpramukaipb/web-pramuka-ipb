/** Pemetaan data service → props komponen klien (hanya untuk Server Component; mengimpor modul `server-only`). */
import { fmtRelatif } from "@/components/dasbor/waktu";
import { fmtTanggal } from "@/lib/format";
import { LABEL_ALASAN } from "@/lib/services/keaktifan";
import type { BarisTidakAktif } from "@/lib/services/pembinaan";
import type { BarisTidakAktifView } from "./DaftarTidakAktif";

export function keTampilanTidakAktif(baris: readonly BarisTidakAktif[], now = new Date()): BarisTidakAktifView[] {
  return baris.map((b) => ({
    anggotaId: b.anggotaId,
    nama: b.nama,
    bidangNama: b.bidangNama,
    skor: b.skor,
    alasan: b.alasan.map((a) => LABEL_ALASAN[a]),
    aktivitasTerakhir: fmtTanggal(b.aktivitasTerakhir.toISOString().slice(0, 10), "pendek"),
    mendekatiSetahun: b.mendekatiSetahun,
    punyaAkun: b.punyaAkun,
    jumlahSp: b.jumlahSp,
    terakhir: b.terakhir ? { ...b.terakhir, relatif: fmtRelatif(b.terakhir.tanggal, now) } : null,
  }));
}
