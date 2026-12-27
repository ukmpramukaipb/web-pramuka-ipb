import Image from "next/image";

import { cn } from "@/lib/utils";

/** Lambang resmi Pramuka IPB (roda gigi emas, lingkaran magenta, tunas kelapa). Tidak diwarnai ulang. */
export function Lambang({ className, priority = false }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/lambang-pramuka-ipb.png"
      alt=""
      width={516}
      height={516}
      priority={priority}
      sizes="64px"
      className={cn("size-10 shrink-0 object-contain", className)}
    />
  );
}

/**
 * Tanda merek Pramuka IPB: lambang resmi + nama. Varian `terang` untuk latar gelap (sidebar, footer),
 * varian `gelap` untuk latar putih (header publik, kartu login).
 */
export function BrandMark({
  subtitle,
  className,
  tone = "terang",
}: {
  subtitle?: string;
  className?: string;
  tone?: "terang" | "gelap";
}) {
  const terang = tone === "terang";
  return (
    <span className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <Lambang className="size-10" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={cn("truncate text-sm font-bold tracking-tight", terang ? "text-white" : "text-gudep-950")}>
          Pramuka IPB
        </span>
        {subtitle ? (
          <span className={cn("truncate text-xs font-medium", terang ? "text-anggrek-200" : "text-muted-foreground")}>
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}
