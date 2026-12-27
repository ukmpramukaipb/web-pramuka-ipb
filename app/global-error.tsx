"use client";

import { Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import { useEffect } from "react";

import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";

import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], display: "swap", variable: "--font-jakarta" });

/** Galat 500 pada root layout — menggantikan seluruh dokumen, jadi wajib merender <html>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="id" className={jakarta.variable}>
      <body>
        <div className="identity-line flex min-h-dvh items-center justify-center bg-accent-subtle pt-1">
          <ErrorState
            code="500"
            title="Sistem sedang mengalami gangguan"
            description="Terjadi kesalahan di server. Silakan coba lagi dalam beberapa saat. Bila masalah berlanjut, hubungi pengurus dengan menyertakan kode referensi."
            reference={error.digest}
            actions={
              <>
                <Button onClick={reset}>Coba lagi</Button>
                <Button asChild variant="outline">
                  <Link href="/">Ke beranda</Link>
                </Button>
              </>
            }
          />
        </div>
      </body>
    </html>
  );
}
