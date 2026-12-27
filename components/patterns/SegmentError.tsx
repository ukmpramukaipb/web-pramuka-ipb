"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

import { ErrorState } from "./ErrorState";

interface SegmentErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
  homeLabel?: string;
}

/** Error boundary per segmen (galat 500 di dalam shell portal). */
export function SegmentError({ error, reset, homeHref = "/", homeLabel = "Ke beranda" }: SegmentErrorProps) {
  useEffect(() => {
    // Tidak menampilkan pesan teknis ke pengguna; cukup dicatat di konsol/observability.
    console.error(error);
  }, [error]);

  return (
    <ErrorState
      code="500"
      title="Terjadi kesalahan"
      description="Halaman ini gagal dimuat. Data Anda tetap aman. Coba muat ulang; bila masih gagal, hubungi pengurus dengan menyertakan kode referensi."
      reference={error.digest}
      actions={
        <>
          <Button onClick={reset}>
            <RotateCcw data-icon="inline-start" aria-hidden="true" />
            Coba lagi
          </Button>
          <Button asChild variant="outline">
            <Link href={homeHref}>{homeLabel}</Link>
          </Button>
        </>
      }
    />
  );
}
