"use client";

import { BadgeCheck, Pencil, Plus } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { aksiBuatProgram, aksiSahkanProgram, aksiUbahProgram } from "@/lib/actions/kegiatan";

export interface ProgramNilai {
  id: string;
  bidangId: string;
  nama: string;
  tujuan: string;
  sasaran: string;
  perkiraanWaktu: string;
  perkiraanAnggaran: number | null;
}

interface FormProps {
  bidang: readonly { id: string; nama: string }[];
  nilai?: ProgramNilai;
}

/** Dialog Program_Kerja: semua isian wajib (Req 10.1). Saat disahkan, isian terkunci di server. */
export function ProgramFormDialog({ bidang, nilai }: FormProps) {
  const ubah = Boolean(nilai);
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        ubah ? (
          <Button variant="outline" size="sm" aria-label={`Ubah program ${nilai!.nama}`}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Ubah
          </Button>
        ) : (
          <Button>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Program kerja baru
          </Button>
        )
      }
      title={ubah ? "Ubah Program Kerja" : "Program Kerja baru"}
      description="Seluruh isian wajib. Setelah disahkan Ketua Dewan Racana dalam Rapat Kerja, isian terkunci."
      action={ubah ? aksiUbahProgram : aksiBuatProgram}
      submitLabel={ubah ? "Simpan perubahan" : "Simpan program"}
      hidden={nilai ? { id: nilai.id } : undefined}
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <SelectField name="bidangId" label="Bidang" required defaultValue={nilai?.bidangId} options={bidang.map((b) => ({ value: b.id, label: b.nama }))} placeholder="Pilih bidang" error={e.bidangId} />
          <TextField name="nama" label="Nama program" required maxLength={160} defaultValue={nilai?.nama} error={e.nama} placeholder="Mis. Bakti Desa Cibanteng" />
          <TextareaField name="tujuan" label="Tujuan" required rows={3} maxLength={1000} defaultValue={nilai?.tujuan} error={e.tujuan} />
          <TextareaField name="sasaran" label="Sasaran" required rows={2} maxLength={1000} defaultValue={nilai?.sasaran} error={e.sasaran} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="perkiraanWaktu" label="Perkiraan waktu" required maxLength={120} defaultValue={nilai?.perkiraanWaktu} error={e.perkiraanWaktu} placeholder="Mis. Triwulan IV" />
            <TextField
              name="perkiraanAnggaran"
              label="Perkiraan anggaran (Rp)"
              required
              inputMode="numeric"
              defaultValue={nilai?.perkiraanAnggaran?.toString()}
              error={e.perkiraanAnggaran}
              placeholder="6500000"
              description="Angka rupiah tanpa titik."
            />
          </div>
        </div>
      )}
    </FormDialog>
  );
}

/** Pengesahan Program_Kerja oleh Ketua_DR (Req 10.2). */
export function SahkanProgramDialog({ id, nama }: { id: string; nama: string }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`Sahkan program ${nama}`}>
          <BadgeCheck data-icon="inline-start" aria-hidden="true" />
          Sahkan
        </Button>
      }
      title="Sahkan Program Kerja?"
      description={`${nama}. Isian program akan dikunci dan tanggal pengesahan dicatat hari ini. Tindakan ini tidak dapat dibatalkan.`}
      action={aksiSahkanProgram}
      submitLabel="Sahkan program"
      hidden={{ id }}
    />
  );
}
