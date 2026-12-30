"use client";

import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { AGAMA, type Agama, BATAS_DATA_DIRI, GOLONGAN_DARAH, type GolonganDarah, LABEL_AGAMA, LABEL_GOLONGAN_DARAH, USIA_MAKS, USIA_MIN } from "@/lib/validation/anggota-data-diri";

export interface NilaiDataDiriTambahan {
  tempatLahir: string | null;
  tanggalLahir: string | null;
  agama: Agama | null;
  alamatDomisili: string | null;
  kontakDaruratNama: string | null;
  kontakDaruratHubungan: string | null;
  kontakDaruratTelepon: string | null;
  golonganDarah: GolonganDarah | null;
  catatanKesehatan: string | null;
}

/** Siapa yang dapat melihat data kesehatan (sama dengan izin `anggota.kesehatan`). */
export const KETERANGAN_PRIVASI_KESEHATAN = "Hanya terlihat oleh anggota yang bersangkutan, Sekretaris, Ketua Dewan Racana, Pemangku Adat, dan Pembina.";

const geserTahun = (tanggal: string, tahun: number) => `${Number(tanggal.slice(0, 4)) + tahun}${tanggal.slice(4)}`;

function Judul({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-foreground sm:col-span-2">{children}</h3>;
}

/**
 * Isian data diri tambahan yang sama untuk formulir Anggota sendiri (Profil) dan formulir buku induk Sekretaris.
 * `kesehatan=false` menyembunyikan golongan darah dan catatan kesehatan; kolom yang tidak dikirim tidak diubah server.
 */
export function IsianDataDiri({
  nilai,
  e,
  hariIni,
  kesehatan,
  untuk,
}: {
  nilai?: Partial<NilaiDataDiriTambahan>;
  e: Record<string, string>;
  hariIni: string;
  kesehatan: boolean;
  /** `sendiri`: kalimat ditujukan ke Anggota ("Anda"); `sekretaris`: ke pengelola buku induk. */
  untuk: "sendiri" | "sekretaris";
}) {
  const sendiri = untuk === "sendiri";
  return (
    <>
      <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <Judul>Kelahiran dan tempat tinggal</Judul>
        <TextField name="tempatLahir" label="Tempat lahir" defaultValue={nilai?.tempatLahir ?? ""} placeholder="Bogor" maxLength={BATAS_DATA_DIRI.tempatLahir} error={e.tempatLahir} />
        <TextField
          name="tanggalLahir"
          label="Tanggal lahir"
          type="date"
          defaultValue={nilai?.tanggalLahir ?? ""}
          min={geserTahun(hariIni, -(USIA_MAKS + 1))}
          max={geserTahun(hariIni, -USIA_MIN)}
          error={e.tanggalLahir}
        />
        <SelectField
          name="agama"
          label="Agama"
          defaultValue={nilai?.agama}
          options={AGAMA.map((a) => ({ value: a, label: LABEL_AGAMA[a] }))}
          description="Dipakai untuk syarat keagamaan SKU dan kegiatan ibadah saat kemah."
          error={e.agama}
        />
        <TextareaField
          name="alamatDomisili"
          label="Alamat domisili"
          className="sm:col-span-2"
          rows={3}
          defaultValue={nilai?.alamatDomisili ?? ""}
          placeholder="Mis. Wisma Melati kamar 12, Jl. Babakan Raya, Dramaga, Bogor"
          maxLength={BATAS_DATA_DIRI.alamatDomisili}
          description={sendiri ? "Tempat tinggal Anda selama kuliah (kos, asrama, atau rumah)." : "Tempat tinggal selama kuliah (kos, asrama, atau rumah)."}
          error={e.alamatDomisili}
        />
      </div>

      <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <Judul>Kontak darurat</Judul>
        <p className="-mt-2 text-sm text-pretty text-muted-foreground sm:col-span-2">Orang yang dihubungi panitia bila terjadi sesuatu saat kegiatan, mis. orang tua atau wali.</p>
        <TextField name="kontakDaruratNama" label="Nama" defaultValue={nilai?.kontakDaruratNama ?? ""} placeholder="Siti Rahmah" autoComplete="off" maxLength={BATAS_DATA_DIRI.kontakDaruratNama} error={e.kontakDaruratNama} />
        <TextField
          name="kontakDaruratHubungan"
          label={sendiri ? "Hubungan dengan Anda" : "Hubungan"}
          defaultValue={nilai?.kontakDaruratHubungan ?? ""}
          placeholder="Ibu, Ayah, Kakak, atau Wali"
          maxLength={BATAS_DATA_DIRI.kontakDaruratHubungan}
          error={e.kontakDaruratHubungan}
        />
        <TextField
          name="kontakDaruratTelepon"
          label="Nomor telepon"
          type="tel"
          inputMode="tel"
          defaultValue={nilai?.kontakDaruratTelepon ?? ""}
          placeholder="0812 3456 7890"
          maxLength={BATAS_DATA_DIRI.telepon}
          error={e.kontakDaruratTelepon}
        />
      </div>

      {kesehatan ? (
        <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <Judul>Kesehatan (tidak wajib)</Judul>
          <p className="-mt-2 text-sm text-pretty text-muted-foreground sm:col-span-2">
            Membantu panitia bersiap saat kemah dan kegiatan lapangan. {sendiri ? KETERANGAN_PRIVASI_KESEHATAN.replace("anggota yang bersangkutan", "Anda") : KETERANGAN_PRIVASI_KESEHATAN}
          </p>
          <SelectField
            name="golonganDarah"
            label="Golongan darah"
            defaultValue={nilai?.golonganDarah}
            options={GOLONGAN_DARAH.map((g) => ({ value: g, label: LABEL_GOLONGAN_DARAH[g] }))}
            error={e.golonganDarah}
          />
          <TextareaField
            name="catatanKesehatan"
            label="Catatan kesehatan"
            className="sm:col-span-2"
            rows={3}
            defaultValue={nilai?.catatanKesehatan ?? ""}
            placeholder="Mis. alergi udang, asma, atau obat yang rutin diminum"
            maxLength={BATAS_DATA_DIRI.catatanKesehatan}
            description="Alergi, riwayat penyakit, atau obat rutin. Kosongkan bila tidak ada."
            error={e.catatanKesehatan}
          />
        </div>
      ) : null}
    </>
  );
}
