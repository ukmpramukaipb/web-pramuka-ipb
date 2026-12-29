"use client";

import { ArrowRight, KeyRound } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { aturUlangSandi } from "@/lib/auth/actions";
import { INITIAL_AUTH_STATE, PASSWORD_ATURAN, PASSWORD_MIN } from "@/lib/auth/form-state";
import { FormNotice } from "./FormNotice";
import { PasswordInput } from "./PasswordInput";
import { useFocusOnError } from "./useFocusOnError";

export function ResetPasswordForm({ token }: { token?: string }) {
  const [state, formAction, pending] = useActionState(aturUlangSandi, INITIAL_AUTH_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useFocusOnError(state, formRef, noticeRef);
  const errors = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div className="flex flex-col gap-4">
        <FormNotice tone="success">{state.message}</FormNotice>
        <Button asChild className="w-full">
          <Link href="/login">
            Masuk sekarang
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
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
            {state.message}{" "}
            {!state.fieldErrors ? (
              <Link href="/lupa-sandi" className="font-semibold underline underline-offset-4">
                Minta tautan baru
              </Link>
            ) : null}
          </FormNotice>
        ) : null}
        {token ? <input type="hidden" name="token" value={token} /> : null}
        {/* Bantu pengelola sandi mengaitkan sandi baru dengan akun. */}
        <input type="text" name="username" autoComplete="username" hidden readOnly />
        <Field data-invalid={errors.password ? true : undefined}>
          <FieldLabel htmlFor="password">Kata sandi baru</FieldLabel>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "password-galat password-bantuan" : "password-bantuan"}
          />
          <FieldDescription id="password-bantuan">{PASSWORD_ATURAN} Gabungkan kata yang mudah Anda ingat dengan angka.</FieldDescription>
          {errors.password ? <FieldError id="password-galat">{errors.password}</FieldError> : null}
        </Field>
        <Field data-invalid={errors.konfirmasi ? true : undefined}>
          <FieldLabel htmlFor="konfirmasi">Ulangi kata sandi baru</FieldLabel>
          <PasswordInput
            id="konfirmasi"
            name="konfirmasi"
            autoComplete="new-password"
            required
            aria-invalid={errors.konfirmasi ? true : undefined}
            aria-describedby={errors.konfirmasi ? "konfirmasi-galat" : undefined}
          />
          {errors.konfirmasi ? <FieldError id="konfirmasi-galat">{errors.konfirmasi}</FieldError> : null}
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? <Spinner aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
          {pending ? "Menyimpan…" : "Simpan kata sandi baru"}
        </Button>
      </FieldGroup>
    </form>
  );
}
