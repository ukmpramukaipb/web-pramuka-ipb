"use client";

import { BadgeCheck, ClipboardCheck, GraduationCap, TrendingUp } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { aksiAkhiriKeanggotaan, aksiDaftarUlang, aksiSahkanButir, aksiUbahJenjang } from "@/lib/actions/anggota";
import { LABEL_JENJANG, type JenjangKode } from "@/lib/domain/jenjang";

const JENJANG: JenjangKode[] = ["tamu", "calon_pandega", "pandega"];

export function UbahJenjangForm({ anggotaId, jenjang, hariIni }: { anggotaId: string; jenjang: JenjangKode; hariIni: string }) {
  const berikut = JENJANG[JENJANG.indexOf(jenjang) + 1];
  return (
    <ActionForm action={aksiUbahJenjang} resetOnSuccess className="flex flex-col gap-4">
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <>
            <input type="hidden" name="anggotaId" value={anggotaId} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                name="jenjangBaru"
                label="Jenjang baru"
                required
                defaultValue={berikut}
                options={JENJANG.filter((j) => j !== jenjang).map((j) => ({ value: j, label: LABEL_JENJANG[j] }))}
                error={e.jenjangBaru}
              />
              <TextField name="tanggal" label="Tanggal pelantikan" type="date" required max={hariIni} defaultValue={hariIni} error={e.tanggal} />
            </div>
            <div className="flex justify-end">
              <SubmitButton variant="secondary" icon={<TrendingUp data-icon="inline-start" aria-hidden="true" />}>
                Catat perubahan jenjang
              </SubmitButton>
            </div>
          </>
        );
      }}
    </ActionForm>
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

export function DaftarUlangButton({ anggotaId, periode, label = "Catat daftar ulang", size = "sm" }: { anggotaId: string; periode: string; label?: string; size?: "sm" | "default" }) {
  return (
    <ActionForm action={aksiDaftarUlang} errorDisplay="toast">
      <input type="hidden" name="anggotaId" value={anggotaId} />
      <SubmitButton variant="outline" size={size} pendingText="Mencatat…" icon={<ClipboardCheck data-icon="inline-start" aria-hidden="true" />} aria-label={`${label} Periode ${periode}`}>
        {label}
      </SubmitButton>
    </ActionForm>
  );
}
