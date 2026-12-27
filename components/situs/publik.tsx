/**
 * Potongan tampilan Portal Publik yang membaca Pengaturan Situs. Komponen server (tanpa state).
 */
import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { pecahParagraf, pesanWhatsApp, tautanWhatsApp } from "@/lib/services/situs/teks";
import { cn } from "@/lib/utils";

/**
 * Teks berparagraf dari isian pengurus: baris kosong = paragraf baru, baris baru tunggal tetap terlihat.
 * Menangani `\n` dan `\r\n`.
 */
export function Paragraf({ teks, className, style }: { teks: string; className?: string; style?: React.CSSProperties }) {
  return (
    <>
      {pecahParagraf(teks).map((p, i) => (
        <p key={i} className={cn("whitespace-pre-line", i > 0 && "mt-4", className)} style={style}>
          {p}
        </p>
      ))}
    </>
  );
}

/** Pengantar di bawah judul halaman dalam (`JudulHalaman`), boleh lebih dari satu paragraf. */
export function PengantarHalaman({ teks }: { teks: string }) {
  if (!teks.trim()) return null;
  return (
    <div className="masuk mt-4 max-w-[62ch]" style={{ "--tunda": "80ms" } as React.CSSProperties}>
      <Paragraf teks={teks} className="text-base leading-7 text-label sm:text-lg sm:leading-8" />
    </div>
  );
}

/** Tombol "Chat lewat WhatsApp" ke `wa.me` dengan pesan pembuka. */
export function TombolWhatsApp({
  nomor,
  namaSitus,
  variant = "default",
  size = "lg",
  className,
  children = "Chat lewat WhatsApp",
}: {
  nomor: string;
  namaSitus: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <Button asChild variant={variant} size={size} className={className}>
      <a href={tautanWhatsApp(nomor, pesanWhatsApp(namaSitus))} target="_blank" rel="noopener noreferrer">
        <MessageCircle data-icon="inline-start" aria-hidden="true" />
        {children}
        <span className="sr-only"> (buka WhatsApp di tab baru)</span>
      </a>
    </Button>
  );
}
