"use client";

import { X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const SEMUA = "__semua__";

export interface FilterDef {
  param: string;
  label: string;
  options: readonly { value: string; label: string }[];
}

/** Filter tabel yang menulis ke URL (`?racana=stk`); halaman kembali ke 1 saat filter berubah. */
export function AnggotaFilters({ filters }: { filters: readonly FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const aktif = filters.some((f) => params.get(f.param));

  const set = (param: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (!value || value === SEMUA) next.delete(param);
    else next.set(param, value);
    next.delete("page");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      {filters.map((f) => (
        <Select key={f.param} value={params.get(f.param) ?? SEMUA} onValueChange={(v) => set(f.param, v)}>
          <SelectTrigger className="min-w-36" aria-label={f.label}>
            <SelectValue placeholder={f.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={SEMUA}>Semua {f.label.toLowerCase()}</SelectItem>
              {f.options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      ))}
      {aktif ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const next = new URLSearchParams(params.toString());
            for (const f of filters) next.delete(f.param);
            next.delete("page");
            const qs = next.toString();
            startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
          }}
        >
          <X data-icon="inline-start" aria-hidden="true" />
          Hapus filter
        </Button>
      ) : null}
    </div>
  );
}
