"use client";

import { FileWarning, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { ActionForm, SelectField, TextareaField, TextField, useActionFormPending } from "@/components/forms/fields";
import { KonfirmasiAksi } from "@/components/patterns/KonfirmasiAksi";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { aksiTerbitkanSuratPeringatan } from "@/lib/actions/anggota";

const ID_FORM = "form-surat-peringatan";

/** Tombol terbitkan: periksa isian dulu, lalu minta konfirmasi sebelum surat benar-benar diterbitkan. */
function TombolTerbitkan({ nama, ke }: { nama: string | null; ke: number | null }) {
  const pending = useActionFormPending();
  const [tanya, setTanya] = useState(false);
  const form = () => document.getElementById(ID_FORM) as HTMLFormElement | null;
  return (
    <>
      <Button
        type="button"
        variant={ke && ke >= 3 ? "destructive" : "default"}
        disabled={pending}
        onClick={() => {
          const f = form();
          if (!f?.reportValidity()) return;
          // Anggota belum dipilih: kirim saja agar server menandai kolom Anggota.
          if (!nama) f.requestSubmit();
          else setTanya(true);
        }}
      >
        {pending ? <Spinner aria-hidden="true" /> : <FileWarning data-icon="inline-start" aria-hidden="true" />}
        {pending ? "Menerbitkan…" : "Terbitkan surat"}
      </Button>
      <KonfirmasiAksi
        open={tanya}
        onOpenChange={setTanya}
        judul={nama && ke ? `Terbitkan surat peringatan ke-${ke} untuk ${nama}?` : "Terbitkan surat peringatan?"}
        deskripsi={
          ke && ke === 3
            ? "Surat tercatat di riwayat anggota, anggota diberi tahu, dan rekomendasi pemberhentian langsung masuk ke Persetujuan Pembina. Surat yang sudah terbit tidak bisa ditarik."
            : "Surat tercatat di riwayat anggota dan anggota diberi tahu. Surat yang sudah terbit tidak bisa ditarik."
        }
        labelKonfirmasi="Ya, terbitkan surat"
        varian={ke && ke >= 3 ? "destructive" : "default"}
        onKonfirmasi={() => form()?.requestSubmit()}
      />
    </>
  );
}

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
    <ActionForm action={aksiTerbitkanSuratPeringatan} resetOnSuccess onSuccess={() => setDipilih("")} id={ID_FORM}>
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
              <TombolTerbitkan nama={c?.nama ?? null} ke={berikut} />
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
