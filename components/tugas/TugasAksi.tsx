"use client";

import { CircleCheck, ClipboardPlus, Pencil, Star } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/FormDialog";
import { Button } from "@/components/ui/button";
import { aksiBuatTugas, aksiNilaiTugas, aksiTandaiSelesai, aksiUbahTugas, aksiVerifikasiTugas } from "@/lib/actions/tugas";
import { keInputWaktuWIB } from "@/lib/validation/rapat";

export interface OpsiTugas {
  anggota: readonly { id: string; nama: string }[];
  bidangBoleh: readonly { id: string; nama: string }[];
  kegiatanBoleh: readonly { id: string; nama: string }[];
}

export interface TugasNilaiForm {
  id: string;
  judul: string;
  deskripsi: string | null;
  penerimaId: string;
  /** ISO 8601 */
  tenggat: string;
  kegiatanId: string | null;
  bidangId: string | null;
}

const NILAI = [
  { value: "1", label: "1 · Perlu banyak perbaikan" },
  { value: "2", label: "2 · Kurang" },
  { value: "3", label: "3 · Cukup" },
  { value: "4", label: "4 · Baik" },
  { value: "5", label: "5 · Sangat baik" },
];

/** Dialog Tugas: judul, penerima, tenggat, dan Kegiatan atau Bidang wajib (Req 11.1). */
export function TugasFormDialog({ opsi, nilai }: { opsi: OpsiTugas; nilai?: TugasNilaiForm }) {
  const ubah = Boolean(nilai);
  return (
    <FormDialog
      className="sm:max-w-xl"
      trigger={
        ubah ? (
          <Button variant="outline" size="sm" aria-label={`Ubah tugas ${nilai!.judul}`}>
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Ubah
          </Button>
        ) : (
          <Button>
            <ClipboardPlus data-icon="inline-start" aria-hidden="true" />
            Beri tugas
          </Button>
        )
      }
      title={ubah ? "Ubah tugas" : "Beri tugas"}
      description="Penerima mendapat notifikasi setiap kali tugas dibuat atau diubah."
      action={ubah ? aksiUbahTugas : aksiBuatTugas}
      submitLabel={ubah ? "Simpan perubahan" : "Beri tugas"}
      hidden={nilai ? { id: nilai.id } : undefined}
    >
      {(e) => (
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-1 py-1">
          <TextField name="judul" label="Judul tugas" required maxLength={160} defaultValue={nilai?.judul} error={e.judul} placeholder="Mis. Siapkan perlengkapan kemah" />
          <TextareaField name="deskripsi" label="Keterangan" rows={3} maxLength={1000} defaultValue={nilai?.deskripsi ?? undefined} error={e.deskripsi} />
          <SelectField name="penerimaId" label="Penerima" required defaultValue={nilai?.penerimaId} placeholder="Pilih Anggota" options={opsi.anggota.map((a) => ({ value: a.id, label: a.nama }))} error={e.penerimaId} />
          <TextField name="tenggat" label="Tenggat (WIB)" type="datetime-local" required defaultValue={nilai ? keInputWaktuWIB(new Date(nilai.tenggat)) : undefined} error={e.tenggat} />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField name="kegiatanId" label="Kegiatan" allowEmpty="Tanpa kegiatan" defaultValue={nilai?.kegiatanId} options={opsi.kegiatanBoleh.map((k) => ({ value: k.id, label: k.nama }))} error={e.kegiatanId} />
            <SelectField name="bidangId" label="Bidang" allowEmpty="Ikuti kegiatan" defaultValue={nilai?.bidangId} options={opsi.bidangBoleh.map((b) => ({ value: b.id, label: b.nama }))} error={e.bidangId} />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Pilih minimal Kegiatan atau Bidang terkait.</p>
        </div>
      )}
    </FormDialog>
  );
}

/** Penerima menandai Tugas selesai; pemberi diminta memverifikasi (Req 11.3). */
export function TandaiSelesaiButton({ id, judul }: { id: string; judul: string }) {
  return (
    <ActionForm action={aksiTandaiSelesai} errorDisplay="toast">
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="sm" pendingText="Menandai…" icon={<CircleCheck data-icon="inline-start" aria-hidden="true" />} aria-label={`Tandai selesai: ${judul}`}>
        Tandai selesai
      </SubmitButton>
    </ActionForm>
  );
}

/** Verifikasi oleh pemberi; yang berwenang menilai dapat sekaligus memberi nilai kualitas 1–5 (Req 11.3, 11.6). */
export function VerifikasiDialog({ id, judul, bolehNilai }: { id: string; judul: string; bolehNilai: boolean }) {
  return (
    <FormDialog
      trigger={
        <Button size="sm" aria-label={`Verifikasi tugas ${judul}`}>
          <CircleCheck data-icon="inline-start" aria-hidden="true" />
          Verifikasi
        </Button>
      }
      title="Verifikasi tugas"
      description={`${judul}. Penerima diberi tahu setelah tugas diverifikasi.`}
      action={aksiVerifikasiTugas}
      submitLabel="Verifikasi selesai"
      hidden={{ id }}
    >
      {(e) =>
        bolehNilai ? (
          <>
            <SelectField name="nilai" label="Nilai kualitas (opsional)" allowEmpty="Nilai nanti" options={NILAI} error={e.nilai} />
            <TextareaField name="catatan" label="Catatan (opsional)" rows={2} maxLength={500} error={e.catatan} />
          </>
        ) : null
      }
    </FormDialog>
  );
}

/** Penilaian kualitas bulat 1–5 pada Tugas terverifikasi (Req 11.6). */
export function NilaiDialog({ id, judul }: { id: string; judul: string }) {
  return (
    <FormDialog
      trigger={
        <Button variant="outline" size="sm" aria-label={`Nilai tugas ${judul}`}>
          <Star data-icon="inline-start" aria-hidden="true" />
          Nilai
        </Button>
      }
      title="Nilai kualitas tugas"
      description={judul}
      action={aksiNilaiTugas}
      submitLabel="Simpan nilai"
      hidden={{ id }}
    >
      {(e) => (
        <>
          <SelectField name="nilai" label="Nilai kualitas" required placeholder="Pilih 1–5" options={NILAI} error={e.nilai} />
          <TextareaField name="catatan" label="Catatan (opsional)" rows={2} maxLength={500} error={e.catatan} />
        </>
      )}
    </FormDialog>
  );
}
