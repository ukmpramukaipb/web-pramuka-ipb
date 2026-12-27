"use client";

import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FormNotice } from "@/components/auth/FormNotice";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { PilihanKartu } from "@/components/admin/PilihanKartu";
import { ActionForm, SubmitButton, TextField } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { aksiPasangAdmin } from "@/lib/actions/pasang";
import { PASSWORD_MIN } from "@/lib/auth/form-state";

function SandiField({ name, label, error, bantuan }: { name: string; label: string; error?: string; bantuan?: string }) {
  const id = `f-${name}`;
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <PasswordInput id={id} name={name} autoComplete="new-password" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-galat` : undefined} />
      {bantuan ? <FieldDescription>{bantuan}</FieldDescription> : null}
      {error ? <FieldError id={`${id}-galat`}>{error}</FieldError> : null}
    </Field>
  );
}

export function PasangForm() {
  const [cara, setCara] = useState<"sandi" | "undangan">("sandi");
  return (
    <ActionForm action={aksiPasangAdmin}>
      {(state) => {
        if (state.status === "success" && state.data) {
          const d = state.data;
          return (
            <div className="flex flex-col gap-4">
              <FormNotice tone="success">
                {d.nama} sekarang Admin Sistem.{" "}
                {d.cara === "sandi"
                  ? "Masuk dengan email dan kata sandi yang baru Anda buat."
                  : d.terkirim
                    ? `Undangan dikirim ke ${d.email}. Buka email itu untuk membuat kata sandi.`
                    : `Akun dibuat, tetapi email undangan gagal: ${d.galat ?? "tanpa keterangan"} Pakai Lupa kata sandi di halaman Masuk.`}
              </FormNotice>
              <p className="text-sm text-muted-foreground">Langkah berikutnya: minta pengelola teknis menghapus SETUP_TOKEN dari Vercel. Halaman ini sudah terkunci.</p>
              <Button asChild className="w-full">
                <Link href="/login">
                  Ke halaman Masuk
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          );
        }
        const e = state.fieldErrors ?? {};
        return (
          <FieldGroup className="gap-4">
            <Field data-invalid={e.token ? true : undefined}>
              <FieldLabel htmlFor="f-token">Kode pemasangan</FieldLabel>
              <PasswordInput id="f-token" name="token" autoComplete="off" aria-invalid={e.token ? true : undefined} aria-describedby="f-token-ket" />
              <FieldDescription id="f-token-ket">Isi SETUP_TOKEN yang dipasang pengelola teknis di Vercel.</FieldDescription>
              {e.token ? <FieldError>{e.token}</FieldError> : null}
            </Field>
            <TextField name="nama" label="Nama lengkap" required autoComplete="name" error={e.nama} />
            <TextField name="email" label="Email" type="email" inputMode="email" required autoComplete="email" placeholder="nama@apps.ipb.ac.id" error={e.email} />
            <PilihanKartu
              name="cara"
              legend="Kata sandi"
              value={cara}
              onChange={setCara}
              opsi={[
                { value: "sandi", judul: "Buat kata sandi sekarang", keterangan: "Disarankan. Bisa langsung masuk tanpa menunggu email." },
                { value: "undangan", judul: "Kirim undangan ke email", keterangan: "Butuh layanan email yang sudah diatur." },
              ]}
            />
            {cara === "sandi" ? (
              <>
                <SandiField name="password" label="Kata sandi" error={e.password} bantuan={`Minimal ${PASSWORD_MIN} karakter.`} />
                <SandiField name="konfirmasi" label="Ulangi kata sandi" error={e.konfirmasi} />
              </>
            ) : null}
            <SubmitButton size="lg" className="w-full" pendingText="Membuat Admin…" icon={<ShieldCheck data-icon="inline-start" aria-hidden="true" />}>
              Buat Admin Sistem
            </SubmitButton>
          </FieldGroup>
        );
      }}
    </ActionForm>
  );
}
