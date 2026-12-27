"use client";

import { Send } from "lucide-react";
import { startTransition, useActionState } from "react";
import { FormNotice } from "@/components/auth/FormNotice";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { aksiKirimEmailUji, type HasilEmailUji } from "@/lib/actions/sistem";
import type { ActionState } from "@/lib/services/action-state";

/** Tombol "Kirim email uji ke saya" dengan hasil yang tetap terlihat di bawahnya (bukan hanya toast). */
export function TombolEmailUji({ tujuan }: { tujuan: string }) {
  const [state, dispatch, pending] = useActionState<ActionState<HasilEmailUji>, FormData>(aksiKirimEmailUji, { status: "idle" });
  const tone = state.status === "error" ? "danger" : state.data?.ok ? "success" : state.data?.belumDiatur ? "info" : "danger";
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => dispatch(new FormData(e.currentTarget)));
      }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Send data-icon="inline-start" aria-hidden="true" />}
          {pending ? "Mengirim…" : "Kirim email uji ke saya"}
        </Button>
        <span className="text-xs break-all text-muted-foreground">Dikirim ke {tujuan}</span>
      </div>
      <div aria-live="polite">
        {state.status !== "idle" && state.message ? <FormNotice tone={tone}>{state.message}</FormNotice> : null}
      </div>
    </form>
  );
}
