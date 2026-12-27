import type { LucideIcon } from "lucide-react";
import { Sprout } from "lucide-react";

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { cn } from "@/lib/utils";

import { Heptagon } from "./Heptagon";

interface EmptyStateProps {
  title: string;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** Ajakan tindakan — tombol/tautan yang mengarahkan langkah berikutnya. */
  action?: React.ReactNode;
  /** `page` untuk isi halaman penuh, `inline` untuk di dalam kartu/tabel. */
  variant?: "page" | "inline";
  /** Bila halaman tidak punya judul lain (mis. akses ditolak), jadikan judul ini heading level 1. */
  titleLevel?: 1;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon: Icon = Sprout,
  action,
  variant = "inline",
  titleLevel,
  className,
}: EmptyStateProps) {
  const isPage = variant === "page";
  return (
    <Empty
      className={cn(
        isPage ? "min-h-[min(60dvh,480px)] rounded-xl border border-dashed border-abu-300 bg-surface" : "py-10",
        className
      )}
    >
      <EmptyHeader>
        <EmptyMedia>
          <Heptagon className={isPage ? "size-16" : "size-12"}>
            <Icon className={cn("text-primary", isPage ? "size-7" : "size-5")} aria-hidden="true" />
          </Heptagon>
        </EmptyMedia>
        <EmptyTitle
          {...(titleLevel ? { role: "heading", "aria-level": titleLevel } : {})}
          className={cn("font-semibold text-foreground", isPage ? "text-lg" : "text-base")}>
          {title}
        </EmptyTitle>
        {description ? <EmptyDescription className="max-w-[60ch]">{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action ? <EmptyContent>{action}</EmptyContent> : null}
    </Empty>
  );
}
