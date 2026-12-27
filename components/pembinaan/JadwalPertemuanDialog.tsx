"use client";

import { CalendarPlus } from "lucide-react";
import { FormDialog } from "@/components/forms/FormDialog";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { aksiJadwalkanPertemuan } from "@/lib/actions/pembinaan";

/** Jadwalkan pertemuan pembinaan; sistem membuat Rapat dan mengirim undangan kepada Anggota (Req 16.5). */
export function JadwalPertemuanDialog({ anggotaId, nama, disabled }: { anggotaId: string; nama: string; disabled?: boolean }) {
  return (
    <FormDialog
      trigger={
        <Button type="button" variant="outline" size="sm" disabled={disabled}>
          <CalendarPlus data-icon="inline-start" aria-hidden="true" />
          Jadwalkan pertemuan
        </Button>
      }
      title={`Jadwalkan pertemuan dengan ${nama}`}
      description="Pertemuan tercatat sebagai Rapat dan undangan dikirim ke Anggota beserta pengingat."
      action={aksiJadwalkanPertemuan}
      submitLabel="Jadwalkan dan undang"
      pendingText="Menjadwalkan…"
      hidden={{ anggotaId }}
      className="sm:max-w-lg"
    >
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="mulai" label="Waktu (WIB)" type="datetime-local" required error={e.mulai} />
            <SelectField
              name="durasi"
              label="Durasi"
              required
              defaultValue="45"
              options={[
                { value: "30", label: "30 menit" },
                { value: "45", label: "45 menit" },
                { value: "60", label: "1 jam" },
                { value: "90", label: "1,5 jam" },
              ]}
              error={e.durasi}
            />
          </div>
          <TextField name="lokasi" label="Lokasi" placeholder="Mis. Sekretariat Racana" error={e.lokasi} description="Isi lokasi, tautan daring, atau keduanya." />
          <TextField name="tautan" label="Tautan daring" type="url" placeholder="https://meet.google.com/…" error={e.tautan} />
          <TextareaField name="agenda" label="Agenda" required rows={3} maxLength={1000} defaultValue="Ngobrol santai tentang kabar, kendala, dan rencana kembali aktif." error={e.agenda} />
        </>
      )}
    </FormDialog>
  );
}
