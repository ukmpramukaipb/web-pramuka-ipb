"use client";

import { SendHorizontal } from "lucide-react";
import { ActionForm, SubmitButton, TextareaField } from "@/components/forms/fields";
import { aksiBalasPesan } from "@/lib/actions/pesan";

/** Balas pada percakapan yang sama (Req 16.3); lawan bicara mendapat notifikasi. */
export function BalasForm({ percakapanId }: { percakapanId: string }) {
  return (
    <ActionForm action={aksiBalasPesan} resetOnSuccess className="flex flex-col gap-3">
      {(state) => (
        <>
          <input type="hidden" name="percakapanId" value={percakapanId} />
          <TextareaField name="isi" label="Balasan" required rows={3} maxLength={2000} placeholder="Tulis balasan…" error={state.fieldErrors?.isi} />
          <div className="flex justify-end">
            <SubmitButton pendingText="Mengirim…" icon={<SendHorizontal data-icon="inline-start" aria-hidden="true" />}>
              Kirim balasan
            </SubmitButton>
          </div>
        </>
      )}
    </ActionForm>
  );
}
