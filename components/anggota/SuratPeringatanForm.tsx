"use client";

import { FileWarning, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { aksiTerbitkanSuratPeringatan } from "@/lib/actions/anggota";

export function SuratPeringatanForm({
  calon,
  defaultAnggota,
  hariIni,
}: {
  calon: { id: string; nama: string; nim: string | null; jumlahSp: number }[];
  defaultAnggota?: string;
  hariIni: string;
}) {
  const [dipilih, setDipilih] = useState(defaultAnggota && calon.some((c) => c.id === defaultAnggota) ? defaultAnggota : "");
  const c = calon.find((x) => x.id === dipilih);
  const berikut = c ? c.jumlahSp + 1 : null;
  return (
    <ActionForm action={aksiTerbitkanSuratPeringatan} resetOnSuccess onSuccess={() => setDipilih("")}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardHeader>
              <CardTitle>Terbitkan surat peringatan</CardTitle>
              <CardDescription>Nomor urut dihitung otomatis per Anggota. Surat ketiga mengirim rekomendasi pemberhentian ke Pembina.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup className="gap-4">
                <SelectField
                  name="anggotaId"
                  label="Anggota"
                  required
                  defaultValue={dipilih || undefined}
                  onValueChange={setDipilih}
                  placeholder="Pilih anggota"
                  options={calon.map((x) => ({ value: x.id, label: `${x.nama}${x.jumlahSp ? ` · ${x.jumlahSp} SP` : ""}` }))}
                  error={e.anggotaId}
                />
                {berikut ? (
                  berikut >= 3 ? (
                    <Alert variant="destructive">
                      <TriangleAlert aria-hidden="true" />
                      <AlertTitle>Ini surat peringatan ke-{berikut}</AlertTitle>
                      <AlertDescription>
                        {berikut === 3
                          ? "Setelah diterbitkan, rekomendasi pemberhentian otomatis masuk ke daftar Persetujuan Pembina."
                          : "Rekomendasi pemberhentian sudah dikirim saat surat ketiga."}
                      </AlertDescription>
                    </Alert>
                  ) : (
                    <p className="nums text-sm text-muted-foreground">Akan diterbitkan sebagai surat peringatan ke-{berikut}.</p>
                  )
                ) : null}
                <TextField name="tanggal" label="Tanggal surat" type="date" required max={hariIni} defaultValue={hariIni} error={e.tanggal} />
                <TextareaField name="alasan" label="Alasan peringatan" required rows={4} placeholder="Mis. tidak hadir tanpa keterangan pada 4 latihan rutin berturut-turut." error={e.alasan} />
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end">
              <SubmitButton variant={berikut && berikut >= 3 ? "destructive" : "default"} pendingText="Menerbitkan…" icon={<FileWarning data-icon="inline-start" aria-hidden="true" />}>
                Terbitkan surat
              </SubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
