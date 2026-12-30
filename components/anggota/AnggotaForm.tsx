"use client";

import { Save } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { aksiTambahAnggota, aksiUbahAnggota } from "@/lib/actions/anggota";
import type { ActionState } from "@/lib/services/action-state";
import { FAKULTAS } from "@/lib/validation/fakultas";
import { IsianDataDiri, type NilaiDataDiriTambahan } from "./IsianDataDiri";

export interface AnggotaFormNilai extends Partial<NilaiDataDiriTambahan> {
  id?: string;
  nama: string;
  nim: string;
  jenisKelamin: string;
  racana: string;
  fakultas: string;
  angkatan: string;
  kontak: string;
  email: string;
  bidangId: string | null;
  status: string;
}

/**
 * Formulir buku induk (tambah/ubah). Racana mengikuti jenis kelamin (STK putra, IPK putri) dan tetap dapat diubah.
 * Data diri tambahan memakai isian yang sama dengan "Lengkapi data diri" milik Anggota; data kesehatan hanya
 * tampil bila `kesehatan` (izin `anggota.kesehatan`).
 */
export function AnggotaForm({
  mode,
  nilai,
  bidang,
  hariIni,
  kesehatan = false,
}: {
  mode: "baru" | "ubah";
  nilai?: AnggotaFormNilai;
  bidang: { value: string; label: string }[];
  hariIni: string;
  kesehatan?: boolean;
}) {
  const [racana, setRacana] = useState(nilai?.racana ?? "");
  const [kunciRacana, setKunciRacana] = useState(0);
  const action = (mode === "baru" ? aksiTambahAnggota : aksiUbahAnggota) as (p: ActionState<unknown>, fd: FormData) => Promise<ActionState<unknown>>;
  const batal = nilai?.id ? `/pengurus/anggota/${nilai.id}` : "/pengurus/anggota";

  return (
    <ActionForm action={action}>
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <Card>
            <CardHeader>
              <CardTitle>{mode === "baru" ? "Data anggota baru" : "Ubah data anggota"}</CardTitle>
              <CardDescription>Kolom bertanda * wajib diisi. Perubahan tercatat di Log Audit.</CardDescription>
            </CardHeader>
            <CardContent>
              {nilai?.id ? <input type="hidden" name="id" value={nilai.id} /> : null}
              <FieldGroup className="gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField name="nama" label="Nama lengkap" required defaultValue={nilai?.nama} autoComplete="off" error={e.nama} />
                  <TextField name="nim" label="NIM" defaultValue={nilai?.nim} placeholder="G6401231045" description="Kosongkan bila bukan mahasiswa IPB." autoCapitalize="characters" spellCheck={false} error={e.nim} />
                  <SelectField
                    name="jenisKelamin"
                    label="Jenis kelamin"
                    required
                    defaultValue={nilai?.jenisKelamin}
                    options={[
                      { value: "L", label: "Laki-laki" },
                      { value: "P", label: "Perempuan" },
                    ]}
                    onValueChange={(v) => {
                      if (!racana) {
                        setRacana(v === "L" ? "stk" : "ipk");
                        setKunciRacana((k) => k + 1);
                      }
                    }}
                    error={e.jenisKelamin}
                  />
                  <SelectField
                    key={kunciRacana}
                    name="racana"
                    label="Racana"
                    required
                    defaultValue={racana || undefined}
                    options={[
                      { value: "stk", label: "Surya Tirta Kencana (putra)" },
                      { value: "ipk", label: "Inggita Puspa Kirana (putri)" },
                    ]}
                    onValueChange={setRacana}
                    error={e.racana}
                  />
                  <SelectField name="fakultas" label="Fakultas/Sekolah" required defaultValue={nilai?.fakultas} options={FAKULTAS.map((f) => ({ value: f, label: f }))} error={e.fakultas} />
                  <TextField name="angkatan" label="Angkatan (tahun masuk)" required inputMode="numeric" defaultValue={nilai?.angkatan} placeholder="2025" error={e.angkatan} />
                  <TextField name="kontak" label="Nomor WhatsApp" required type="tel" inputMode="tel" defaultValue={nilai?.kontak} placeholder="0812xxxxxxxx" error={e.kontak} />
                  <TextField name="email" label="Email" type="email" inputMode="email" defaultValue={nilai?.email} placeholder="nama@apps.ipb.ac.id" error={e.email} />
                  <SelectField name="bidangId" label="Bidang" defaultValue={nilai?.bidangId} allowEmpty="Belum berbidang" options={bidang} error={e.bidangId} />
                  <SelectField
                    name="status"
                    label="Status keanggotaan"
                    required
                    defaultValue={nilai?.status ?? "aktif"}
                    options={[
                      { value: "aktif", label: "Aktif" },
                      { value: "nonaktif", label: "Nonaktif" },
                      { value: "pendaftar", label: "Pendaftar" },
                    ]}
                    error={e.status}
                  />
                </div>
                <p className="-mb-2 text-sm text-pretty text-muted-foreground">
                  Data pribadi di bawah boleh dikosongkan; anggota juga bisa melengkapinya sendiri lewat menu Profil.
                </p>
                <IsianDataDiri nilai={nilai} e={e} hariIni={hariIni} kesehatan={kesehatan} untuk="sekretaris" />
                {mode === "baru" ? (
                  <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
                    <SelectField
                      name="jenjang"
                      label="Jenjang saat ini"
                      required
                      defaultValue="tamu"
                      options={[
                        { value: "tamu", label: "Tamu Racana" },
                        { value: "calon_pandega", label: "Calon Pandega" },
                        { value: "pandega", label: "Pandega" },
                      ]}
                      error={e.jenjang}
                    />
                    <TextField name="tanggalPelantikan" label="Tanggal pelantikan jenjang" type="date" description="Kosongkan untuk memakai tanggal hari ini." error={e.tanggalPelantikan} />
                  </div>
                ) : null}
              </FieldGroup>
            </CardContent>
            <CardFooter className="justify-end gap-2">
              <Button asChild variant="outline">
                <Link href={batal}>Batal</Link>
              </Button>
              <SubmitButton icon={<Save data-icon="inline-start" aria-hidden="true" />}>{mode === "baru" ? "Simpan anggota" : "Simpan perubahan"}</SubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </ActionForm>
  );
}
