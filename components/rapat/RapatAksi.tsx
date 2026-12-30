"use client";

import { Ban, CircleCheck, CircleX, PencilLine } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { FileUploadLangsung } from "@/components/patterns/FileUploadLangsung";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { aksiAjukanIzin, aksiBatalkanRapat, aksiKoreksiPresensi, aksiPutuskanIzin } from "@/lib/actions/rapat";
import { acceptAttribute, UPLOAD_RULES } from "@/lib/validation/upload";

export function BatalkanRapatDialog({ id, judul }: { id: string; judul: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="destructive-subtle">
          <Ban data-icon="inline-start" aria-hidden="true" />
          Batalkan rapat
        </Button>
      }
      title="Batalkan rapat ini?"
      description={`${judul}. Seluruh peserta wajib akan diberi tahu beserta alasannya.`}
      action={aksiBatalkanRapat}
      submitLabel="Batalkan rapat"
      submitVariant="destructive"
      hidden={{ id }}
    >
      {(e) => <TextareaField name="alasan" label="Alasan pembatalan" required rows={3} error={e.alasan} placeholder="Mis. bentrok dengan kegiatan fakultas" />}
    </FormDialog>
  );
}

const STATUS_OPSI = ["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"].map((s) => ({ value: s, label: s }));

export function KoreksiPresensiDialog({ rapatId, anggotaId, nama, statusSaatIni }: { rapatId: string; anggotaId: string; nama: string; statusSaatIni: string | null }) {
  return (
    <FormDialog
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Koreksi presensi ${nama}`}>
          <PencilLine data-icon="inline-start" aria-hidden="true" />
          Koreksi
        </Button>
      }
      title={`Koreksi presensi ${nama}`}
      description="Koreksi manual wajib beralasan dan tercatat di Log Audit beserta status sebelum dan sesudahnya."
      action={aksiKoreksiPresensi}
      submitLabel="Simpan koreksi"
      hidden={{ rapatId, anggotaId }}
    >
      {(e) => (
        <>
          <SelectField name="status" label="Status presensi" required defaultValue={statusSaatIni ?? undefined} placeholder="Pilih status" options={STATUS_OPSI} error={e.status} />
          <TextareaField name="alasan" label="Alasan koreksi" required rows={3} error={e.alasan} placeholder="Mis. peserta hadir tetapi gagal memindai kode" />
        </>
      )}
    </FormDialog>
  );
}

/** Setujui dan tolak sama-sama dikonfirmasi; tolak meminta alasan wajib (Req 7.3, 7.4). */
export function KeputusanIzin({ izinId, nama }: { izinId: string; nama: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <FormDialog
        trigger={
          <Button size="sm" aria-label={`Setujui izin ${nama}`}>
            <CircleCheck data-icon="inline-start" aria-hidden="true" />
            Setujui
          </Button>
        }
        title={`Setujui izin ${nama}?`}
        description="Presensinya dicatat sesuai jenis izin dan anggota diberi tahu."
        action={aksiPutuskanIzin}
        submitLabel="Ya, setujui"
        pendingText="Menyetujui…"
        hidden={{ izinId, keputusan: "setujui" }}
      />
      <FormDialog
        trigger={
          <Button variant="destructive-subtle" size="sm" aria-label={`Tolak izin ${nama}`}>
            <CircleX data-icon="inline-start" aria-hidden="true" />
            Tolak
          </Button>
        }
        title={`Tolak izin ${nama}?`}
        description="Alasan penolakan dikirim sebagai notifikasi kepada anggota."
        action={aksiPutuskanIzin}
        submitLabel="Tolak izin"
        submitVariant="destructive"
        hidden={{ izinId, keputusan: "tolak" }}
      >
        {(e) => <TextareaField name="alasanTolak" label="Alasan penolakan" required rows={3} error={e.alasanTolak} />}
      </FormDialog>
    </div>
  );
}

/** Form Izin untuk Anggota (Req 7.1): jenis, alasan, bukti opsional. */
export function IzinForm({ pilihan }: { pilihan: readonly { id: string; judul: string; label: string }[] }) {
  return (
    <ActionForm action={aksiAjukanIzin} resetOnSuccess className="w-full">
      {(s) => {
        const e = s.fieldErrors ?? {};
        return (
          <Card>
            <CardContent className="flex flex-col gap-5">
              <FieldGroup className="gap-5">
                <SelectField name="rapatId" label="Rapat" required placeholder="Pilih rapat" options={pilihan.map((p) => ({ value: p.id, label: p.label }))} error={e.rapatId} />
                <SelectField
                  name="jenis"
                  label="Jenis"
                  required
                  defaultValue="Izin"
                  options={[
                    { value: "Izin", label: "Izin (berhalangan)" },
                    { value: "Sakit", label: "Sakit" },
                  ]}
                  error={e.jenis}
                />
                <TextareaField name="alasan" label="Alasan" required rows={4} maxLength={500} error={e.alasan} placeholder="Jelaskan singkat alasan Anda tidak dapat hadir" />
                <div className="flex flex-col gap-1">
                  <FileUploadLangsung kategori="bukti" name="bukti" label="Bukti (opsional)" accept={acceptAttribute("bukti").split(",")} maxSizeBytes={UPLOAD_RULES.bukti.maxBytes} description="Mis. surat dokter atau surat tugas. JPG, PNG, atau PDF." />
                  {e.bukti ? <p className="text-sm text-danger-text">{e.bukti}</p> : null}
                </div>
              </FieldGroup>
              <div className="flex justify-end">
                <SubmitButton pendingText="Mengirim…" disabled={pilihan.length === 0}>
                  Ajukan izin
                </SubmitButton>
              </div>
            </CardContent>
          </Card>
        );
      }}
    </ActionForm>
  );
}
