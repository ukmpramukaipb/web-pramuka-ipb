"use client";

import { Save, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { aksiBuatKegiatan } from "@/lib/actions/kegiatan";

interface Props {
  anggota: readonly { id: string; nama: string }[];
  program: readonly { id: string; nama: string; bidangId: string }[];
  bidang: readonly { id: string; nama: string }[];
  batalHref: string;
}

/**
 * Formulir Kegiatan (Req 10.3): tanggal, lokasi, Ketua_Reka_Kerja, dan susunan Reka_Kerja.
 * Susunan dikirim sebagai JSON `[{anggotaId, jabatan}]` pada field tersembunyi `anggotaReka`.
 */
export function KegiatanForm({ anggota, program, bidang, batalHref }: Props) {
  const router = useRouter();
  const [susunan, setSusunan] = useState<Record<string, string>>({});
  const terpilih = Object.keys(susunan).length;
  const json = JSON.stringify(Object.entries(susunan).map(([anggotaId, jabatan]) => ({ anggotaId, jabatan })));

  const ubah = (id: string, centang: boolean) =>
    setSusunan((s) => {
      const baru = { ...s };
      if (centang) baru[id] = baru[id] ?? "";
      else delete baru[id];
      return baru;
    });

  return (
    <ActionForm action={aksiBuatKegiatan} className="max-w-3xl" onSuccess={() => router.push(batalHref)}>
      {(state, pending) => {
        const e = state.fieldErrors ?? {};
        return (
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Rincian kegiatan</CardTitle>
                <CardDescription>Dari Program Kerja atau kegiatan insidental. Pilih Bidang bila tanpa program.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup className="gap-5">
                  <TextField name="nama" label="Nama kegiatan" required maxLength={160} error={e.nama} placeholder="Mis. Bakti Desa Cibanteng" />
                  <div className="grid gap-5 sm:grid-cols-2">
                    <SelectField name="programKerjaId" label="Program Kerja" allowEmpty="Kegiatan insidental (tanpa program)" options={program.map((p) => ({ value: p.id, label: p.nama }))} error={e.programKerjaId} />
                    <SelectField name="bidangId" label="Bidang penyelenggara" allowEmpty="Ikuti Program Kerja" options={bidang.map((b) => ({ value: b.id, label: b.nama }))} error={e.bidangId} />
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <TextField name="mulai" label="Tanggal mulai" type="date" required error={e.mulai} />
                    <TextField name="selesai" label="Tanggal selesai" type="date" required error={e.selesai} />
                  </div>
                  <TextField name="lokasi" label="Lokasi" required maxLength={200} error={e.lokasi} placeholder="Mis. Desa Cibanteng, Ciampea" />
                </FieldGroup>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Reka Kerja</CardTitle>
                <CardDescription>Panitia kegiatan. Ketua otomatis menjadi anggota dan menerima Tugas pasca-kegiatan.</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup className="gap-5">
                  <div className="grid gap-5 sm:grid-cols-2">
                    <TextField name="namaReka" label="Nama Reka Kerja" required maxLength={120} error={e.namaReka} placeholder="Mis. Reka Kerja Bakti Desa" />
                    <SelectField name="ketuaRekaId" label="Ketua Reka Kerja" required placeholder="Pilih Anggota" options={anggota.map((a) => ({ value: a.id, label: a.nama }))} error={e.ketuaRekaId} />
                  </div>
                  <input type="hidden" name="anggotaReka" value={json} />
                  <fieldset className="flex flex-col gap-2" aria-describedby={e.anggotaReka ? "anggotaReka-galat" : undefined}>
                    <legend className="mb-1 flex items-center gap-2 text-sm font-medium text-label">
                      <Users className="size-4 text-primary" aria-hidden="true" />
                      Anggota Reka Kerja
                      <span className="nums rounded-full bg-primary-subtle px-2 py-0.5 text-xs font-semibold text-anggrek-700">{terpilih} dipilih</span>
                    </legend>
                    <ul className="flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-lg ring-1 ring-foreground/10">
                      {anggota.map((a) => {
                        const aktif = a.id in susunan;
                        return (
                          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                            <label className="flex min-h-9 min-w-0 flex-1 items-center gap-3 text-sm text-foreground">
                              <Checkbox checked={aktif} onCheckedChange={(v) => ubah(a.id, v === true)} aria-label={`Pilih ${a.nama}`} />
                              <span className="truncate">{a.nama}</span>
                            </label>
                            {aktif ? <Input className="h-9 w-full sm:w-48" value={susunan[a.id]} onChange={(ev) => setSusunan((s) => ({ ...s, [a.id]: ev.target.value }))} maxLength={80} placeholder="Jabatan, mis. Sie Acara" aria-label={`Jabatan ${a.nama}`} /> : null}
                          </li>
                        );
                      })}
                    </ul>
                    {e.anggotaReka ? (
                      <p id="anggotaReka-galat" className="text-sm text-danger-text">
                        {e.anggotaReka}
                      </p>
                    ) : null}
                  </fieldset>
                </FieldGroup>
              </CardContent>
            </Card>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button asChild variant="outline">
                <Link href={batalHref}>Batal</Link>
              </Button>
              <SubmitButton disabled={pending} icon={<Save data-icon="inline-start" aria-hidden="true" />} pendingText="Menyimpan…">
                Simpan kegiatan
              </SubmitButton>
            </div>
          </div>
        );
      }}
    </ActionForm>
  );
}
