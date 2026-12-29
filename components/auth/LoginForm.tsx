"use client";

import { FlaskConical, LogIn } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { masuk } from "@/lib/auth/actions";
import { INITIAL_AUTH_STATE } from "@/lib/auth/form-state";
import { FormNotice } from "./FormNotice";
import { PasswordInput } from "./PasswordInput";
import { Turnstile } from "./Turnstile";
import { useFocusOnError } from "./useFocusOnError";

export interface DemoAccount {
  email: string;
  nama: string;
  label: string;
}

interface LoginFormProps {
  next?: string;
  /** Diisi hanya pada mode demo. */
  demo?: { password: string; accounts: readonly DemoAccount[] };
  /** Site key Cloudflare Turnstile; diisi hanya pada mode Supabase bila CAPTCHA dipasang. */
  captchaSiteKey?: string;
}

export function LoginForm({ next, demo, captchaSiteKey }: LoginFormProps) {
  const [state, formAction, pending] = useActionState(masuk, INITIAL_AUTH_STATE);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [ulangCaptcha, setUlangCaptcha] = useState(0);
  const menungguCaptcha = Boolean(captchaSiteKey) && !captchaToken;
  // Token Turnstile hanya berlaku sekali: setiap pengiriman meminta token baru untuk percobaan berikutnya.
  const kirim = (formData: FormData) => {
    formAction(formData);
    if (captchaSiteKey) setUlangCaptcha((n) => n + 1);
  };
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  useFocusOnError(state, formRef, noticeRef);
  const errors = state.fieldErrors ?? {};

  return (
    <div className="flex flex-col gap-5">
      <form ref={formRef} action={kirim} noValidate aria-describedby={state.status === "error" ? "galat-masuk" : undefined}>
        <FieldGroup className="gap-4">
          {state.status === "error" && state.message ? (
            <FormNotice ref={noticeRef} tone="danger">
              <span id="galat-masuk">{state.message}</span>
            </FormNotice>
          ) : null}
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <Field data-invalid={errors.email ? true : undefined}>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              defaultValue={state.email}
              key={state.email ?? "email"}
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "email-galat" : undefined}
              placeholder="nama@apps.ipb.ac.id"
            />
            {errors.email ? <FieldError id="email-galat">{errors.email}</FieldError> : null}
          </Field>
          <Field data-invalid={errors.password ? true : undefined}>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel htmlFor="password">Kata sandi</FieldLabel>
              <Link
                href="/lupa-sandi"
                className="-my-2 inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary underline-offset-4 hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                Lupa kata sandi?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "password-galat" : undefined}
            />
            {errors.password ? <FieldError id="password-galat">{errors.password}</FieldError> : null}
          </Field>
          {captchaSiteKey ? <Turnstile siteKey={captchaSiteKey} aksi="masuk" ulang={ulangCaptcha} onToken={setCaptchaToken} /> : null}
          <Button
            type="submit"
            size="lg"
            className="mt-1 w-full"
            disabled={pending || menungguCaptcha}
            aria-describedby={captchaSiteKey ? "captcha-status" : undefined}
          >
            {pending ? <Spinner aria-hidden="true" /> : <LogIn aria-hidden="true" />}
            {pending ? "Memeriksa…" : "Masuk"}
          </Button>
        </FieldGroup>
      </form>

      {demo ? (
        <section aria-labelledby="judul-demo" className="flex flex-col gap-3 border-t border-border pt-5">
          <div className="flex items-start gap-2.5">
            <FlaskConical className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden="true" />
            <div className="flex flex-col gap-0.5">
              <h2 id="judul-demo" className="text-sm font-semibold text-foreground">
                Mode demo
              </h2>
              <p className="text-xs text-pretty text-muted-foreground">
                Supabase belum dikonfigurasi. Masuk sebagai akun contoh per Peran (kata sandi{" "}
                <code className="nums rounded bg-surface-2 px-1 py-0.5 font-mono text-label">{demo.password}</code>). Data tidak disimpan.
              </p>
            </div>
          </div>
          <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {demo.accounts.map((account) => (
              <li key={account.email}>
                <form action={formAction}>
                  <input type="hidden" name="email" value={account.email} />
                  <input type="hidden" name="password" value={demo.password} />
                  {next ? <input type="hidden" name="next" value={next} /> : null}
                  <button
                    type="submit"
                    disabled={pending}
                    className="flex min-h-11 w-full flex-col items-start justify-center rounded-lg border border-border bg-surface px-3 py-1.5 text-left transition-[background-color,border-color] duration-150 hover:border-anggrek-300 hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:scale-[0.98] disabled:opacity-50"
                  >
                    <span className="text-sm font-semibold text-foreground">{account.label}</span>
                    <span className="truncate text-xs text-muted-foreground">{account.nama}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
