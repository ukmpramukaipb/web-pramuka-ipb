"use client";

import { Save } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms/fields";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { aksiSimpanPreferensi } from "@/lib/actions/notifikasi";
import { KATEGORI_NOTIFIKASI, LABEL_KATEGORI, type KategoriNotifikasi } from "@/lib/notif/types";

/** Preferensi email per kategori (Req 25.2). Notifikasi di aplikasi selalu aktif. */
export function PreferensiForm({ nilai }: { nilai: Record<KategoriNotifikasi, boolean> }) {
  return (
    <ActionForm action={aksiSimpanPreferensi} className="flex flex-col gap-4">
      <FieldSet>
        <FieldLegend className="sr-only">Kirim juga ke email untuk kategori</FieldLegend>
        <div className="flex flex-col divide-y divide-border rounded-lg ring-1 ring-foreground/10">
          {KATEGORI_NOTIFIKASI.map((k) => (
            <Field key={k} orientation="horizontal" className="min-h-14 items-center justify-between gap-4 px-4 py-3">
              <FieldContent>
                <FieldLabel htmlFor={`pref-${k}`} className="font-medium">
                  {LABEL_KATEGORI[k].label}
                </FieldLabel>
                <FieldDescription className="text-xs">{LABEL_KATEGORI[k].deskripsi}</FieldDescription>
              </FieldContent>
              <Switch id={`pref-${k}`} name={k} defaultChecked={nilai[k]} />
            </Field>
          ))}
        </div>
      </FieldSet>
      <div className="flex justify-end">
        <SubmitButton icon={<Save data-icon="inline-start" aria-hidden="true" />}>Simpan preferensi</SubmitButton>
      </div>
    </ActionForm>
  );
}
