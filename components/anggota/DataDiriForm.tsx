"use client";

import { Lock, Pencil, Save } from "lucide-react";
import { useState } from "react";
import { ActionForm, SelectField, SubmitButton, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { aksiPerbaruiDataDiri } from "@/lib/actions/anggota";
import { fmtTanggal } from "@/lib/format";
import { BATAS_DATA_DIRI, LABEL_AGAMA, LABEL_GOLONGAN_DARAH } from "@/lib/validation/anggota-data-diri";
import { FAKULTAS } from "@/lib/validation/fakultas";
import { IsianDataDiri, type NilaiDataDiriTambahan } from "./IsianDataDiri";

export interface DataDiriNilai extends NilaiDataDiriTambahan {
  nim: string | null;
  fakultas: string | null;
  angkatan: number | null;
  kontak: string | null;
}

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words whitespace-pre-line text-foreground">{children}</dd>
    </div>
  );
}

const kosong = <span className="font-normal text-muted-foreground">Belum diisi</span>;

/**
 * Formulir "Lengkapi data diri" milik Anggota sendiri. Terbuka langsung bila data belum lengkap; bila sudah lengkap
 * tampil ringkasan dengan tombol "Ubah data diri". NIM hanya dapat diisi selama masih kosong.
 */
export function DataDiriForm({ nilai, hariIni, terbukaAwal }: { nilai: DataDiriNilai; hariIni: string; terbukaAwal: boolean }) {
  const [terbuka, setTerbuka] = useState(terbukaAwal);
  const opsiFakultas = [...FAKULTAS, ...(nilai.fakultas && !(FAKULTAS as readonly string[]).includes(nilai.fakultas) ? [nilai.fakultas] : [])].map((f) => ({ value: f, label: f }));

  if (!terbuka) {
    return (
      <div className="flex flex-col gap-4">
        <dl className="flex flex-col divide-y divide-border">
          <Baris label="NIM">{nilai.nim ? <span className="nums font-mono">{nilai.nim}</span> : kosong}</Baris>
          <Baris label="Fakultas">{nilai.fakultas ?? kosong}</Baris>
          <Baris label="Angkatan">{nilai.angkatan ?? kosong}</Baris>
          <Baris label="WhatsApp">{nilai.kontak ? <span className="nums">{nilai.kontak}</span> : kosong}</Baris>
          <Baris label="Tempat, tanggal lahir">
            {nilai.tempatLahir || nilai.tanggalLahir ? [nilai.tempatLahir, nilai.tanggalLahir ? fmtTanggal(nilai.tanggalLahir) : null].filter(Boolean).join(", ") : kosong}
          </Baris>
          <Baris label="Agama">{nilai.agama ? LABEL_AGAMA[nilai.agama] : kosong}</Baris>
          <Baris label="Alamat domisili">{nilai.alamatDomisili ?? kosong}</Baris>
          <Baris label="Kontak darurat">
            {nilai.kontakDaruratNama ? (
              <>
                {nilai.kontakDaruratNama}
                {nilai.kontakDaruratHubungan ? ` (${nilai.kontakDaruratHubungan})` : ""}
                {nilai.kontakDaruratTelepon ? <span className="nums block">{nilai.kontakDaruratTelepon}</span> : null}
              </>
            ) : (
              kosong
            )}
          </Baris>
          <Baris label="Golongan darah">{nilai.golonganDarah ? LABEL_GOLONGAN_DARAH[nilai.golonganDarah] : kosong}</Baris>
          <Baris label="Catatan kesehatan">{nilai.catatanKesehatan ?? <span className="font-normal text-muted-foreground">Tidak ada</span>}</Baris>
        </dl>
        <Button variant="outline" className="min-h-11 self-start" onClick={() => setTerbuka(true)}>
          <Pencil data-icon="inline-start" aria-hidden="true" />
          Ubah data diri
        </Button>
      </div>
    );
  }

  return (
    <ActionForm action={aksiPerbaruiDataDiri} onSuccess={(s) => (s.data?.persen === 100 ? setTerbuka(false) : undefined)} className="flex flex-col gap-5">
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <h3 className="text-sm font-semibold text-foreground sm:col-span-2">Data kampus</h3>
              {nilai.nim ? (
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-foreground">NIM</span>
                  <span className="flex min-h-11 items-center gap-2 rounded-md bg-surface-2 px-3 text-sm">
                    <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="nums font-mono text-foreground">{nilai.nim}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">Minta Sekretaris bila NIM salah.</span>
                </div>
              ) : (
                <TextField
                  name="nim"
                  label="NIM"
                  placeholder="G6401231045"
                  autoCapitalize="characters"
                  spellCheck={false}
                  autoComplete="off"
                  description="Lihat di KTM. Setelah disimpan, NIM hanya bisa diubah Sekretaris."
                  error={e.nim}
                />
              )}
              <SelectField name="fakultas" label="Fakultas/Sekolah" required defaultValue={nilai.fakultas} options={opsiFakultas} error={e.fakultas} />
              <TextField name="angkatan" label="Angkatan (tahun masuk IPB)" required inputMode="numeric" defaultValue={nilai.angkatan ? String(nilai.angkatan) : ""} placeholder="2025" error={e.angkatan} />
              <TextField
                name="kontak"
                label="Nomor WhatsApp"
                required
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                defaultValue={nilai.kontak ?? ""}
                placeholder="0812 3456 7890"
                maxLength={BATAS_DATA_DIRI.telepon}
                error={e.kontak}
              />
            </div>

            <IsianDataDiri nilai={nilai} e={e} hariIni={hariIni} kesehatan untuk="sendiri" />

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {terbukaAwal ? null : (
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setTerbuka(false)}>
                  Batal
                </Button>
              )}
              <SubmitButton className="min-h-11" icon={<Save data-icon="inline-start" aria-hidden="true" />}>
                Simpan data diri
              </SubmitButton>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}
