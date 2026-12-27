"use client";

import { ClipboardPen } from "lucide-react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { aksiCatatTindakLanjut } from "@/lib/actions/pembinaan";
import { BENTUK_PEMBINAAN, HASIL_PEMBINAAN, LABEL_BENTUK, LABEL_HASIL } from "@/lib/validation/pembinaan";

interface TindakLanjutFormProps {
  /** Tetap pada satu Anggota (halaman detail) atau pilih dari daftar. */
  anggotaId?: string;
  anggotaNama?: string;
  anggota?: readonly { id: string; nama: string }[];
  defaultAnggota?: string;
  hariIni: string;
}

/** Catat Tindak_Lanjut_Pembinaan: tanggal, bentuk interaksi, ringkasan, dan hasil (Req 16.4). */
export function TindakLanjutForm({ anggotaId, anggotaNama, anggota = [], defaultAnggota, hariIni }: TindakLanjutFormProps) {
  return (
    <ActionForm action={aksiCatatTindakLanjut} resetOnSuccess>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardHeader>
              <CardTitle>Catat tindak lanjut pembinaan</CardTitle>
              <CardDescription>{anggotaNama ? `Interaksi pembinaan dengan ${anggotaNama}.` : "Simpan hasil pesan, telepon, atau pertemuan dengan Anggota tidak aktif."}</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="gap-4">
                {anggotaId ? (
                  <input type="hidden" name="anggotaId" value={anggotaId} />
                ) : (
                  <SelectField name="anggotaId" label="Anggota" required defaultValue={defaultAnggota} placeholder="Pilih anggota" options={anggota.map((a) => ({ value: a.id, label: a.nama }))} error={e.anggotaId} />
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="tanggal" label="Tanggal" type="date" required max={hariIni} defaultValue={hariIni} error={e.tanggal} />
                  <SelectField name="bentuk" label="Bentuk interaksi" required placeholder="Pilih bentuk" options={BENTUK_PEMBINAAN.map((b) => ({ value: b, label: LABEL_BENTUK[b] }))} error={e.bentuk} />
                </div>
                <TextareaField name="ringkasan" label="Ringkasan" required rows={4} maxLength={1000} placeholder="Apa yang dibicarakan, kendala yang disampaikan, dan kesepakatan berikutnya." error={e.ringkasan} />
                <SelectField name="hasil" label="Hasil" required placeholder="Pilih hasil" options={HASIL_PEMBINAAN.map((h) => ({ value: h, label: LABEL_HASIL[h] }))} error={e.hasil} />
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end">
              <SubmitButton pendingText="Menyimpan…" icon={<ClipboardPen data-icon="inline-start" aria-hidden="true" />}>
                Simpan tindak lanjut
              </SubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
