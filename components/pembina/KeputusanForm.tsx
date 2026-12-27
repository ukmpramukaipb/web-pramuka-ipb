"use client";

import { Check, X } from "lucide-react";
import { ActionForm, SubmitButton, TextareaField } from "@/components/forms/fields";
import { FieldGroup } from "@/components/ui/field";
import { aksiPutuskanPersetujuan } from "@/lib/actions/pembinaan";

/** Keputusan Pembina: catatan wajib untuk setuju maupun tolak (Req 15.6). Tombol yang ditekan menentukan keputusan. */
export function KeputusanForm({ id, nama }: { id: string; nama: string }) {
  return (
    <ActionForm action={aksiPutuskanPersetujuan} className="flex flex-col gap-3">
      {(state) => {
        const e = state.fieldErrors ?? {};
        return (
          <>
            <input type="hidden" name="id" value={id} />
            <FieldGroup>
              <TextareaField name="catatan" label={`Catatan keputusan untuk ${nama}`} required rows={3} maxLength={500} placeholder="Alasan atau arahan Pembina untuk Dewan Racana." error={e.catatan ?? e.keputusan} />
            </FieldGroup>
            <div className="flex flex-wrap justify-end gap-2">
              <SubmitButton name="keputusan" value="tolak" variant="outline" pendingText="Menyimpan…" icon={<X data-icon="inline-start" aria-hidden="true" />}>
                Tolak
              </SubmitButton>
              <SubmitButton name="keputusan" value="setujui" pendingText="Menyimpan…" icon={<Check data-icon="inline-start" aria-hidden="true" />}>
                Setujui
              </SubmitButton>
            </div>
          </>
        );
      }}
    </ActionForm>
  );
}
