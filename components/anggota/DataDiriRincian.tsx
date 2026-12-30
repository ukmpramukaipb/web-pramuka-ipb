import { ShieldAlert } from "lucide-react";
import { fmtTanggal } from "@/lib/format";
import type { AnggotaRecord } from "@/lib/services/anggota/types";
import { LABEL_AGAMA, LABEL_GOLONGAN_DARAH, usiaPada } from "@/lib/validation/anggota-data-diri";

type Sumber = Pick<
  AnggotaRecord,
  "tempatLahir" | "tanggalLahir" | "agama" | "alamatDomisili" | "kontakDaruratNama" | "kontakDaruratHubungan" | "kontakDaruratTelepon" | "golonganDarah" | "catatanKesehatan"
>;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words whitespace-pre-line text-foreground">{children}</dd>
    </div>
  );
}

const kosong = <span className="font-normal text-muted-foreground">Belum diisi</span>;

/**
 * Data diri tambahan untuk halaman detail buku induk (Sekretaris dan Peran pembaca detail) dan Portal Pembina.
 * Data kesehatan hanya dirender bila `kesehatan` (izin `anggota.kesehatan`); service juga sudah membuangnya.
 */
export function DataDiriRincian({ a, kesehatan, hariIni }: { a: Sumber; kesehatan: boolean; hariIni: string }) {
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-col divide-y divide-border">
        <Baris label="Tempat lahir">{a.tempatLahir ?? kosong}</Baris>
        <Baris label="Tanggal lahir">{a.tanggalLahir ? `${fmtTanggal(a.tanggalLahir)} (${usiaPada(a.tanggalLahir, hariIni)} tahun)` : kosong}</Baris>
        <Baris label="Agama">{a.agama ? LABEL_AGAMA[a.agama] : kosong}</Baris>
        <Baris label="Alamat domisili">{a.alamatDomisili ?? kosong}</Baris>
        <Baris label="Kontak darurat">
          {a.kontakDaruratNama ? (
            <>
              {a.kontakDaruratNama}
              {a.kontakDaruratHubungan ? ` (${a.kontakDaruratHubungan})` : ""}
              {a.kontakDaruratTelepon ? <span className="nums block">{a.kontakDaruratTelepon}</span> : null}
            </>
          ) : (
            kosong
          )}
        </Baris>
        {kesehatan ? (
          <>
            <Baris label="Golongan darah">{a.golonganDarah ? LABEL_GOLONGAN_DARAH[a.golonganDarah] : kosong}</Baris>
            <Baris label="Catatan kesehatan">{a.catatanKesehatan ?? <span className="font-normal text-muted-foreground">Tidak ada</span>}</Baris>
          </>
        ) : null}
      </dl>
      <p className="flex gap-2 text-xs text-pretty text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {kesehatan
          ? "Data pribadi. Golongan darah dan catatan kesehatan hanya terlihat oleh Sekretaris, Ketua Dewan Racana, Pemangku Adat, Pembina, dan anggota yang bersangkutan. Jangan disalin ke grup atau dokumen umum."
          : "Data pribadi; jangan disalin ke grup atau dokumen umum. Golongan darah dan catatan kesehatan hanya terlihat oleh Sekretaris, Ketua Dewan Racana, Pemangku Adat, dan Pembina."}
      </p>
    </div>
  );
}
