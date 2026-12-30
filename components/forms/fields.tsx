"use client";

/**
 * Bantuan formulir Server Action: tombol kirim dengan status, umpan balik toast, dan field
 * berlabel dengan galat inline (data-invalid + aria-invalid, Req 31). Dibangun di atas primitives shadcn.
 */
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { FormNotice } from "@/components/auth/FormNotice";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/services/action-state";

/** Toast sukses/galat setiap kali aksi selesai; `onSuccess` untuk menutup dialog/mereset formulir. */
export function useActionFeedback(state: ActionState<unknown>, opts: { onSuccess?: () => void; toastError?: boolean } = {}) {
  const last = useRef<number | undefined>(undefined);
  const onSuccess = useRef(opts.onSuccess);
  onSuccess.current = opts.onSuccess;
  useEffect(() => {
    if (!state.at || state.at === last.current) return;
    last.current = state.at;
    if (state.status === "success") {
      if (state.message) toast.success(state.message);
      onSuccess.current?.();
    } else if (state.status === "error" && opts.toastError !== false && state.message && !state.fieldErrors) {
      toast.error(state.message);
    }
  }, [state, opts.toastError]);
}

const PendingContext = createContext(false);

/** Status pending `ActionForm` terdekat, untuk tombol buatan sendiri (mis. tombol yang membuka dialog konfirmasi). */
export function useActionFormPending(): boolean {
  return useContext(PendingContext);
}

type Aksi<D> = (prev: ActionState<D>, fd: FormData) => Promise<ActionState<D>>;

interface ActionFormProps<D> extends Omit<React.ComponentProps<"form">, "action" | "children" | "onSubmit"> {
  action: Aksi<D>;
  initial?: ActionState<D>;
  /** Kosongkan formulir (remount) setelah sukses — untuk formulir "tambah". */
  resetOnSuccess?: boolean;
  onSuccess?: (state: ActionState<D>) => void;
  /** `inline`: pemberitahuan galat di atas formulir (bawaan); `toast`: untuk formulir satu tombol. */
  errorDisplay?: "inline" | "toast";
  children: React.ReactNode | ((state: ActionState<D>, pending: boolean) => React.ReactNode);
}

/**
 * Formulir Server Action yang TIDAK dikosongkan otomatis oleh React saat galat (isian tetap ada
 * untuk diperbaiki, WCAG 3.3.7). Status pending dibagikan ke `SubmitButton` lewat context.
 */
export function ActionForm<D = undefined>({ action, initial, resetOnSuccess, onSuccess, errorDisplay = "inline", children, ...props }: ActionFormProps<D>) {
  const [state, dispatch, pending] = useActionState<ActionState<D>, FormData>(action, initial ?? { status: "idle" });
  const [kunci, setKunci] = useState(0);
  const noticeRef = useRef<HTMLDivElement>(null);
  useActionFeedback(state as ActionState<unknown>, {
    toastError: errorDisplay === "toast",
    onSuccess: () => {
      if (resetOnSuccess) setKunci((k) => k + 1);
      onSuccess?.(state);
    },
  });
  useEffect(() => {
    if (state.status === "error" && errorDisplay === "inline") noticeRef.current?.focus();
  }, [state, errorDisplay]);
  return (
    <PendingContext.Provider value={pending}>
      <form
        key={kunci}
        noValidate
        {...props}
        aria-busy={pending || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
          startTransition(() => dispatch(fd));
        }}
      >
        {errorDisplay === "inline" && state.status === "error" && state.message ? (
          <FormNotice ref={noticeRef} tone="danger" className="mb-4">
            {state.message}
          </FormNotice>
        ) : null}
        {typeof children === "function" ? children(state, pending) : children}
      </form>
    </PendingContext.Provider>
  );
}

export function SubmitButton({
  children,
  pendingText = "Menyimpan…",
  icon,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "type"> & { pendingText?: string; icon?: React.ReactNode }) {
  const status = useFormStatus();
  const ctx = useContext(PendingContext);
  const pending = ctx || status.pending;
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? <Spinner data-icon="inline-start" aria-hidden="true" /> : icon}
      {pending ? pendingText : children}
    </Button>
  );
}

interface BaseFieldProps {
  name: string;
  label: string;
  error?: string;
  description?: React.ReactNode;
  className?: string;
  required?: boolean;
}

const errId = (name: string) => `${name}-galat`;
const descId = (name: string) => `${name}-ket`;

function describedBy(name: string, error?: string, description?: React.ReactNode) {
  return [error ? errId(name) : null, description ? descId(name) : null].filter(Boolean).join(" ") || undefined;
}

export function TextField({
  name,
  label,
  error,
  description,
  className,
  required,
  id,
  ...input
}: BaseFieldProps & Omit<React.ComponentProps<typeof Input>, "name">) {
  const fieldId = id ?? `f-${name}`;
  return (
    <Field data-invalid={error ? true : undefined} className={className}>
      <FieldLabel htmlFor={fieldId}>
        {label}
        {required ? <span className="text-danger-text" aria-hidden="true">*</span> : null}
      </FieldLabel>
      <Input id={fieldId} name={name} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy(name, error, description)} {...input} />
      {description ? <FieldDescription id={descId(name)}>{description}</FieldDescription> : null}
      {error ? <FieldError id={errId(name)}>{error}</FieldError> : null}
    </Field>
  );
}

export function TextareaField({
  name,
  label,
  error,
  description,
  className,
  required,
  ...input
}: BaseFieldProps & Omit<React.ComponentProps<typeof Textarea>, "name">) {
  const fieldId = `f-${name}`;
  return (
    <Field data-invalid={error ? true : undefined} className={className}>
      <FieldLabel htmlFor={fieldId}>
        {label}
        {required ? <span className="text-danger-text" aria-hidden="true">*</span> : null}
      </FieldLabel>
      <Textarea id={fieldId} name={name} required={required} aria-invalid={error ? true : undefined} aria-describedby={describedBy(name, error, description)} {...input} />
      {description ? <FieldDescription id={descId(name)}>{description}</FieldDescription> : null}
      {error ? <FieldError id={errId(name)}>{error}</FieldError> : null}
    </Field>
  );
}

export interface Opsi {
  value: string;
  label: string;
}

/** Nilai kosong tidak didukung Radix Select; gunakan token ini untuk "tanpa pilihan". */
export const TANPA = "__tanpa__";

export function SelectField({
  name,
  label,
  error,
  description,
  className,
  required,
  options,
  defaultValue,
  placeholder = "Pilih…",
  allowEmpty,
  onValueChange,
  disabled,
}: BaseFieldProps & {
  options: readonly Opsi[];
  defaultValue?: string | null;
  placeholder?: string;
  /** Label opsi kosong (mis. "Tanpa bidang"); nilai terkirim = "". */
  allowEmpty?: string;
  onValueChange?: (v: string) => void;
  disabled?: boolean;
}) {
  const fieldId = `f-${name}`;
  return (
    <Field data-invalid={error ? true : undefined} className={className}>
      <FieldLabel htmlFor={fieldId}>
        {label}
        {required ? <span className="text-danger-text" aria-hidden="true">*</span> : null}
      </FieldLabel>
      <SelectWithHidden
        id={fieldId}
        name={name}
        options={options}
        defaultValue={defaultValue ?? (allowEmpty ? TANPA : undefined)}
        placeholder={placeholder}
        allowEmpty={allowEmpty}
        invalid={Boolean(error)}
        describedBy={describedBy(name, error, description)}
        onValueChange={onValueChange}
        disabled={disabled}
      />
      {description ? <FieldDescription id={descId(name)}>{description}</FieldDescription> : null}
      {error ? <FieldError id={errId(name)}>{error}</FieldError> : null}
    </Field>
  );
}

/**
 * Radix Select + input tersembunyi agar nilai "kosong" ikut terkirim sebagai "" di FormData.
 */
function SelectWithHidden({
  id,
  name,
  options,
  defaultValue,
  placeholder,
  allowEmpty,
  invalid,
  describedBy: db,
  onValueChange,
  disabled,
}: {
  id: string;
  name: string;
  options: readonly Opsi[];
  defaultValue?: string;
  placeholder: string;
  allowEmpty?: string;
  invalid: boolean;
  describedBy?: string;
  onValueChange?: (v: string) => void;
  disabled?: boolean;
}) {
  const toForm = (v: string | undefined) => (v === undefined || v === TANPA ? "" : v);
  // Nilai disimpan di state: input hidden tak terkendali kembali ke defaultValue pada render ulang (mis. setelah galat validasi).
  const [nilai, setNilai] = useState(toForm(defaultValue));
  return (
    <>
      <input type="hidden" name={name} value={nilai} />
      <Select
        defaultValue={defaultValue}
        disabled={disabled}
        onValueChange={(v) => {
          setNilai(toForm(v));
          onValueChange?.(toForm(v));
        }}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={invalid || undefined} aria-describedby={db}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {allowEmpty ? <SelectItem value={TANPA}>{allowEmpty}</SelectItem> : null}
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </>
  );
}
