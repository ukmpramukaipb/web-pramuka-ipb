"use client";

import { CalendarPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { JENIS_RAPAT, type JenisRapat, KETERANGAN_PESERTA, LABEL_JENIS_RAPAT, butuhBidang, mensyaratkanKuorum } from "@/lib/domain/rapat-jenis";
import type { ActionState } from "@/lib/services/action-state";

export interface RapatFormNilai {
  id: string;
  jenisRapat: JenisRapat;
  judul: string;
  /** `YYYY-MM-DDTHH:mm` (WIB) */
  mulai: string;
  selesai: string;
  lokasi: string;
  tautan: string;
  agenda: string;
  bidangId: string;
}

interface Props<D> {
  action: (prev: ActionState<D>, fd: FormData) => Promise<ActionState<D>>;
  bidang: readonly { id: string; nama: string }[];
  nilai?: RapatFormNilai;
  /** Jenis yang boleh dipilih pengguna (Kepala Bidang hanya jenis berbidang). */
  jenisBoleh?: readonly JenisRapat[];
  batalHref: string;
}

/** Formulir penjadwalan/perubahan Rapat (Req 5.1). Peserta Wajib dihitung server menurut jenis. */
export function RapatForm<D>({ action, bidang, nilai, jenisBoleh = JENIS_RAPAT, batalHref }: Props<D>) {
  const [jenis, setJenis] = useState<JenisRapat>(nilai?.jenisRapat ?? jenisBoleh[0] ?? "Rapat_BPH");
  const ubah = Boolean(nilai);
  return (
    <ActionForm action={action} className="max-w-3xl">
      {(state, pending) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardContent className="flex flex-col gap-6">
              {nilai ? <input type="hidden" name="id" value={nilai.id} /> : null}
              <FieldGroup className="gap-5">
                <SelectField
                  name="jenisRapat"
                  label="Jenis rapat"
                  required
                  defaultValue={jenis}
                  options={jenisBoleh.map((j) => ({ value: j, label: LABEL_JENIS_RAPAT[j] }))}
                  onValueChange={(v) => setJenis(v as JenisRapat)}
                  error={e.jenisRapat}
                />
                <p className="-mt-2 flex items-start gap-2 rounded-lg bg-primary-subtle px-3 py-2 text-sm text-label">
                  <Users className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">Peserta wajib:</strong> {KETERANGAN_PESERTA[jenis]}
                    {mensyaratkanKuorum(jenis) ? " Rapat ini mensyaratkan kuorum (lebih dari 50% peserta wajib hadir)." : ""}
                  </span>
                </p>
                <TextField name="judul" label="Judul rapat" required maxLength={160} defaultValue={nilai?.judul} error={e.judul} placeholder="Mis. Rapat BPH bulanan" />
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField name="mulai" label="Waktu mulai (WIB)" type="datetime-local" required defaultValue={nilai?.mulai} error={e.mulai} />
                  <TextField name="selesai" label="Waktu selesai (WIB)" type="datetime-local" required defaultValue={nilai?.selesai} error={e.selesai} />
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField name="lokasi" label="Lokasi" maxLength={200} defaultValue={nilai?.lokasi} error={e.lokasi} placeholder="Mis. Sekretariat Pramuka IPB" description="Isi lokasi, tautan daring, atau keduanya." />
                  <TextField name="tautan" label="Tautan rapat daring" type="url" inputMode="url" defaultValue={nilai?.tautan} error={e.tautan} placeholder="https://meet.google.com/…" />
                </div>
                <SelectField
                  name="bidangId"
                  label={butuhBidang(jenis) ? "Bidang" : "Bidang (opsional)"}
                  required={butuhBidang(jenis)}
                  defaultValue={nilai?.bidangId || undefined}
                  allowEmpty={butuhBidang(jenis) ? undefined : "Tanpa bidang"}
                  options={bidang.map((b) => ({ value: b.id, label: b.nama }))}
                  placeholder="Pilih bidang"
                  error={e.bidangId}
                />
                <TextareaField name="agenda" label="Agenda" required rows={5} maxLength={2000} defaultValue={nilai?.agenda} error={e.agenda} placeholder={"1. Pembukaan\n2. Laporan\n3. Penutup"} />
              </FieldGroup>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button asChild variant="outline">
                  <Link href={batalHref}>Batal</Link>
                </Button>
                <SubmitButton disabled={pending} icon={<CalendarPlus data-icon="inline-start" aria-hidden="true" />} pendingText="Menyimpan…">
                  {ubah ? "Simpan perubahan" : "Jadwalkan rapat"}
                </SubmitButton>
              </div>
            </CardContent>
          </Card>
        );
      }}
    </ActionForm>
  );
}
