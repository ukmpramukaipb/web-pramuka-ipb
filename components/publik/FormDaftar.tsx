"use client";

import { ActionForm, SelectField, SubmitButton, TextareaField, TextField } from "@/components/forms/fields";
import { FieldGroup } from "@/components/ui/field";
import { aksiDaftarTamu } from "@/lib/actions/pendaftaran";
import { FAKULTAS } from "@/lib/validation/fakultas";

type Hasil = { nama: string; email: string; emailTerkirim: boolean };

/** Formulir pendaftaran Tamu Racana (Req 29.1). Kolom `situs` adalah honeypot yang tidak terlihat manusia. */
export function FormDaftar() {
  return (
    <ActionForm<Hasil> action={aksiDaftarTamu}>
      {(state, pending) => {
        if (state.status === "success" && state.data) {
          const d = state.data;
          return (
            <div role="status" className="rounded-xl bg-surface p-6 ring-1 ring-foreground/10 sm:p-8">
              <h2 className="text-2xl font-bold tracking-tight text-gudep-950">Pendaftaran diterima</h2>
              <p className="mt-3 text-base leading-7 text-label">
                Terima kasih, {d.nama}. {d.emailTerkirim ? `Email konfirmasi sudah dikirim ke ${d.email}.` : `Kami belum berhasil mengirim email konfirmasi ke ${d.email}, tetapi data Anda sudah tersimpan.`} Sekretariat akan menghubungi Anda untuk jadwal pelantikan Tamu Racana.
              </p>
            </div>
          );
        }
        const e = state.fieldErrors ?? {};
        return (
          <FieldGroup className="gap-5" aria-busy={pending || undefined}>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField name="nama" label="Nama lengkap" required autoComplete="name" error={e.nama} className="sm:col-span-2" />
              <TextField name="nim" label="NIM" required autoCapitalize="characters" spellCheck={false} autoComplete="off" placeholder="G6401231045" description="Satu huruf diikuti 8 sampai 10 angka." error={e.nim} />
              <TextField name="angkatan" label="Angkatan (tahun masuk)" required inputMode="numeric" placeholder="2025" error={e.angkatan} />
              <SelectField name="fakultas" label="Fakultas atau sekolah" required options={FAKULTAS.map((f) => ({ value: f, label: f }))} error={e.fakultas} />
              <SelectField
                name="jenisKelamin"
                label="Jenis kelamin"
                required
                options={[
                  { value: "L", label: "Laki-laki" },
                  { value: "P", label: "Perempuan" },
                ]}
                description="Menentukan racana: putra ke Surya Tirta Kencana, putri ke Inggita Puspa Kirana."
                error={e.jenisKelamin}
              />
              <TextField name="kontak" label="Nomor WhatsApp" required type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" error={e.kontak} />
              <TextField name="email" label="Email" required type="email" inputMode="email" autoComplete="email" placeholder="nama@apps.ipb.ac.id" description="Konfirmasi dan undangan akun dikirim ke sini." error={e.email} />
              <TextareaField name="motivasi" label="Motivasi bergabung" required rows={5} maxLength={1000} placeholder="Ceritakan singkat alasan Anda ingin bergabung dengan Pramuka IPB." error={e.motivasi} className="sm:col-span-2" />
            </div>
            {/* Honeypot: disembunyikan dari pengguna dan pembaca layar; bot yang mengisinya diabaikan. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label htmlFor="f-situs">Situs web (jangan diisi)</label>
              <input id="f-situs" name="situs" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>
            <div>
              <SubmitButton size="lg" pendingText="Mengirim…">
                Kirim pendaftaran
              </SubmitButton>
            </div>
          </FieldGroup>
        );
      }}
    </ActionForm>
  );
}
