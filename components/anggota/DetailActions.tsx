"use client";

import { BadgeCheck, ClipboardCheck, GraduationCap, TrendingUp } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { aksiAkhiriKeanggotaan, aksiDaftarUlang, aksiSahkanButir, aksiUbahJenjang } from "@/lib/actions/anggota";
import { LABEL_JENJANG, type JenjangKode } from "@/lib/domain/jenjang";

const JENJANG: JenjangKode[] = ["tamu", "calon_pandega", "pandega"];

/**
 * Ubah jenjang lewat dialog: Sekretaris memilih jenjang dan tanggal, lalu mengonfirmasi. Perubahan masuk riwayat
 * jenjang dan Anggota menerima notifikasi, jadi tidak dijalankan dengan satu klik.
 */
export function UbahJenjangDialog({ anggotaId, nama, jenjang, hariIni }: { anggotaId: string; nama: string; jenjang: JenjangKode; hariIni: string }) {
  const berikut = JENJANG[JENJANG.indexOf(jenjang) + 1];
  return (
    <FormDialog
      trigger={
        <Button variant="secondary">
          <TrendingUp data-icon="inline-start" aria-hidden="true" />
          Ubah jenjang
        </Button>
      }
      title={`Ubah jenjang ${nama}?`}
      description={`Saat ini ${LABEL_JENJANG[jenjang]}. Perubahan tercatat di riwayat jenjang dan ${nama} menerima notifikasi.`}
      action={aksiUbahJenjang}
      submitLabel="Ya, catat perubahan jenjang"
      hidden={{ anggotaId }}
      className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
    >
      {(e) => (
        <>
          <SelectField
            name="jenjangBaru"
            label="Jenjang baru"
            required
            defaultValue={berikut}
            options={JENJANG.filter((j) => j !== jenjang).map((j) => ({ value: j, label: LABEL_JENJANG[j] }))}
            error={e.jenjangBaru}
          />
          <TextField name="tanggal" label="Tanggal pelantikan" type="date" required max={hariIni} defaultValue={hariIni} error={e.tanggal} />
        </>
      )}
    </FormDialog>
  );
}

/** `nomor` = nomor urut butir SKU (tampilan saja); teks butir yang dikirim sebagai kunci. */
export function SahkanButirDialog({ anggotaId, jenis, butir, nomor, hariIni }: { anggotaId: string; jenis: "sku" | "skk"; butir: string; nomor?: number; hariIni: string }) {
  const judul = nomor ? `Sahkan ${jenis.toUpperCase()} butir ${nomor}` : `Sahkan ${jenis.toUpperCase()}`;
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="xs" aria-label={nomor ? judul : `Sahkan ${butir}`}>
          <BadgeCheck data-icon="inline-start" aria-hidden="true" />
          Sahkan
        </Button>
      }
      title={judul}
      description={<span className="break-words text-pretty">{butir}</span>}
      action={aksiSahkanButir}
      submitLabel="Sahkan butir"
      hidden={{ anggotaId, jenis, butir }}
      className="max-h-[90dvh] overflow-y-auto sm:max-w-md"
    >
      {(e) => <TextField name="tanggalSah" label="Tanggal pengesahan" type="date" required max={hariIni} defaultValue={hariIni} error={e.tanggalSah ?? e.butir} />}
    </FormDialog>
  );
}

export function AkhiriKeanggotaanDialog({ anggotaId, nama }: { anggotaId: string; nama: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="destructive-subtle">
          <GraduationCap data-icon="inline-start" aria-hidden="true" />
          Akhiri keanggotaan
        </Button>
      }
      title={`Akhiri keanggotaan ${nama}?`}
      description="Data dipindahkan ke daftar alumni beserta alasannya, Bidang dikosongkan, dan Peran akun tertaut diakhiri. Riwayat tetap tersimpan."
      action={aksiAkhiriKeanggotaan}
      submitLabel="Pindahkan ke alumni"
      submitVariant="destructive"
      hidden={{ anggotaId }}
    >
      {(e) => <TextareaField name="alasan" label="Alasan berakhirnya keanggotaan" required rows={3} placeholder="Mis. lulus dari IPB dan purna bakti" error={e.alasan} />}
    </FormDialog>
  );
}

/** Catat daftar ulang (oleh Sekretaris atau Anggota sendiri) setelah konfirmasi; tidak dapat dibatalkan dari aplikasi. */
export function DaftarUlangButton({
  anggotaId,
  periode,
  nama,
  label = "Catat daftar ulang",
  size = "sm",
}: {
  anggotaId: string;
  periode: string;
  /** Nama Anggota bila dicatat orang lain (Sekretaris); kosong = Anggota mendaftar ulang sendiri. */
  nama?: string;
  label?: string;
  size?: "sm" | "default";
}) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size={size} aria-label={`${label} Periode ${periode}${nama ? ` untuk ${nama}` : ""}`}>
          <ClipboardCheck data-icon="inline-start" aria-hidden="true" />
          {label}
        </Button>
      }
      title={nama ? `Catat daftar ulang ${nama}?` : `Daftar ulang Periode ${periode}?`}
      description={
        nama
          ? `${nama} tercatat ikut Periode ${periode}. Catatan ini tidak bisa dibatalkan dari aplikasi.`
          : `Anda menyatakan tetap aktif dan ikut Periode ${periode}. Pastikan data diri Anda sudah benar sebelum melanjutkan.`
      }
      action={aksiDaftarUlang}
      submitLabel={nama ? "Ya, catat daftar ulang" : "Ya, daftar ulang"}
      pendingText="Mencatat…"
      hidden={{ anggotaId }}
    />
  );
}
