import { cn } from "@/lib/utils";

/**
 * Bingkai segi tujuh — bentuk bingkai Lambang_Racana. Dipakai sebagai medali ikon
 * (EmptyState, halaman galat) dan tanda merek di sidebar. Warna mengikuti `currentColor`
 * dan kelas `fill-*`/`stroke-*` dari token.
 */

export function Heptagon({
  className,
  children,
  shapeClassName,
}: {
  className?: string;
  shapeClassName?: string;
  children?: React.ReactNode;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center justify-center", className)}>
      <svg viewBox="0 0 64 64" aria-hidden="true" className="absolute inset-0 size-full">
        <circle cx="32" cy="32" r="30" className={cn("fill-primary-subtle stroke-anggrek-200", shapeClassName)} strokeWidth="1.5" />
      </svg>
      <span className="relative inline-flex items-center justify-center">{children}</span>
    </span>
  );
}
