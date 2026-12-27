"use client";

import { Field, FieldContent, FieldDescription, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

export interface OpsiKartu<T extends string> {
  value: T;
  judul: string;
  keterangan?: React.ReactNode;
  disabled?: boolean;
}

/** Pilihan satu dari beberapa, tampil sebagai kartu besar yang mudah diketuk (radio group). */
export function PilihanKartu<T extends string>({
  name,
  legend,
  value,
  onChange,
  opsi,
  className,
}: {
  name: string;
  legend: string;
  value: T;
  onChange: (v: T) => void;
  opsi: readonly OpsiKartu<T>[];
  className?: string;
}) {
  return (
    <FieldSet className={className}>
      <FieldLegend variant="label">{legend}</FieldLegend>
      <input type="hidden" name={name} value={value} />
      <RadioGroup value={value} onValueChange={(v) => onChange(v as T)} className="gap-2">
        {opsi.map((o) => (
          <FieldLabel key={o.value} htmlFor={`${name}-${o.value}`}>
            <Field orientation="horizontal" data-disabled={o.disabled || undefined} className="min-h-11">
              <FieldContent>
                <FieldTitle>{o.judul}</FieldTitle>
                {o.keterangan ? <FieldDescription>{o.keterangan}</FieldDescription> : null}
              </FieldContent>
              <RadioGroupItem value={o.value} id={`${name}-${o.value}`} disabled={o.disabled} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </FieldSet>
  );
}
