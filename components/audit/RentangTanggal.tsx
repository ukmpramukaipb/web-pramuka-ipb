"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Input } from "@/components/ui/input";

/** Saringan rentang tanggal yang menulis `?dari=` dan `?sampai=` ke URL; halaman kembali ke 1. */
export function RentangTanggal() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const dari = params.get("dari") ?? "";
  const sampai = params.get("sampai") ?? "";

  const set = (param: "dari" | "sampai", value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(param, value);
    else next.delete(param);
    next.delete("page");
    const qs = next.toString();
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  };

  return (
    <div className="flex flex-wrap items-center gap-2" aria-busy={pending || undefined}>
      <label className="flex items-center gap-2 text-sm text-label">
        Dari
        <Input type="date" aria-label="Dari tanggal" value={dari} max={sampai || undefined} onChange={(e) => set("dari", e.target.value)} className="w-40" />
      </label>
      <label className="flex items-center gap-2 text-sm text-label">
        Sampai
        <Input type="date" aria-label="Sampai tanggal" value={sampai} min={dari || undefined} onChange={(e) => set("sampai", e.target.value)} className="w-40" />
      </label>
    </div>
  );
}
