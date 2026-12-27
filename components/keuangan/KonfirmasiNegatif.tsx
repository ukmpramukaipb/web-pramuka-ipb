"use client";

import { TriangleAlert } from "lucide-react";
import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";

/**
 * Konfirmasi Bendahara saat Pengeluaran membuat Saldo negatif (Req 17.5). Muncul hanya setelah server menolak simpan
 * dengan galat `konfirmasiNegatif`; mencentangnya lalu mengirim ulang formulir melanjutkan penyimpanan.
 */
export function KonfirmasiNegatif({ pesan }: { pesan?: string }) {
  const id = useId();
  if (!pesan) return null;
  return (
    <div className="flex items-start gap-3 rounded-lg border border-warning bg-warning-subtle p-3" data-testid="konfirmasi-negatif">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-2">
        <p id={`${id}-galat`} className="text-sm font-medium text-warning-text">
          {pesan}
        </p>
        <div className="flex items-start gap-2">
          <Checkbox id={id} name="konfirmasiNegatif" value="on" aria-describedby={`${id}-galat`} />
          <label htmlFor={id} className="text-sm leading-snug text-foreground">
            Saya sudah memeriksa dan tetap ingin menyimpan.
          </label>
        </div>
      </div>
    </div>
  );
}
