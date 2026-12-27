"use client";

import { ArrowLeft, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { mintaResetSandi } from "@/lib/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth/form-state";
import { FormNotice } from "./FormNotice";
import { useFocusOnError } from "./useFocusOnError";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(mintaResetSandi, INITIAL_AUTH_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useFocusOnError(state, formRef, noticeRef);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <FormNotice tone="success">{state.message}</FormNotice>
        {state.demoLink ? (
          <FormNotice tone="info">
            Mode demo: email tidak dikirim.{" "}
            <Link href={state.demoLink} className="font-semibold underline underline-offset-4">
              Buka tautan pengaturan ulang
            </Link>
          </FormNotice>
        ) : null}
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">
            <ArrowLeft aria-hidden="true" />
            Kembali ke halaman masuk
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <form ref={formRef} action={formAction} noValidate>
      <FieldGroup className="gap-4">
        {state.status === "error" && state.message ? (
          <FormNotice ref={noticeRef} tone="danger">
            {state.message}
          </FormNotice>
        ) : null}
        <Field data-invalid={errors.email ? true : undefined}>
          <FieldLabel htmlFor="email">Email terdaftar</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            defaultValue={state.email}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-galat email-bantuan" : "email-bantuan"}
          />
          <FieldDescription id="email-bantuan">Tautan berlaku 60 menit dan hanya dapat dipakai satu kali.</FieldDescription>
          {errors.email ? <FieldError id="email-galat">{errors.email}</FieldError> : null}
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Spinner aria-hidden="true" /> : <Mail aria-hidden="true" />}
          {pending ? "Mengirim…" : "Kirim tautan pengaturan ulang"}
        </Button>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke halaman masuk
        </Link>
      </FieldGroup>
    </form>
  );
}
