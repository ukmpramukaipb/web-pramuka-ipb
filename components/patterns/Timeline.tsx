import type { LucideIcon } from "lucide-react";
import { History } from "lucide-react";

import type { SemanticTone } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

import { EmptyState } from "./EmptyState";

export interface TimelineItem {
  id: string;
  title: React.ReactNode;
  /** ISO 8601. Ditampilkan dalam zona Asia/Jakarta. */
  time: string;
  description?: React.ReactNode;
  actor?: string;
  tone?: SemanticTone;
  icon?: LucideIcon;
}

interface TimelineProps {
  items: readonly TimelineItem[];
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

const dotTone: Record<SemanticTone, string> = {
  success: "bg-success ring-success-subtle",
  warning: "bg-warning ring-warning-subtle",
  danger: "bg-danger ring-danger-subtle",
  info: "bg-info ring-info-subtle",
  neutral: "bg-abu-400 ring-muted",
};

const iconTone: Record<SemanticTone, string> = {
  success: "bg-success-subtle text-success-text",
  warning: "bg-warning-subtle text-warning-text",
  danger: "bg-danger-subtle text-danger-text",
  info: "bg-info-subtle text-info-text",
  neutral: "bg-muted text-label",
};

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** Linimasa kegiatan dan riwayat Request_Desain. Urutan item ditentukan pemanggil. */
export function Timeline({
  items,
  emptyTitle = "Belum ada riwayat",
  emptyDescription = "Catatan perubahan akan muncul di sini.",
  className,
}: TimelineProps) {
  if (items.length === 0) {
    return <EmptyState icon={History} title={emptyTitle} description={emptyDescription} className={className} />;
  }
  return (
    <ol className={cn("relative flex flex-col", className)}>
      {items.map((item, index) => {
        const tone = item.tone ?? "neutral";
        const Icon = item.icon;
        const isLast = index === items.length - 1;
        return (
          <li key={item.id} className="relative flex gap-3 pb-6 last:pb-0">
            {!isLast ? (
              <span aria-hidden="true" className="absolute top-7 bottom-0 left-3.5 w-px -translate-x-1/2 bg-border" />
            ) : null}
            <span className="flex size-7 shrink-0 items-center justify-center">
              {Icon ? (
                <span className={cn("flex size-7 items-center justify-center rounded-full", iconTone[tone])}>
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
              ) : (
                <span className={cn("size-2.5 rounded-full ring-4", dotTone[tone])} aria-hidden="true" />
              )}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
              <p className="text-sm font-semibold text-foreground">{item.title}</p>
              <p className="nums text-xs text-muted-foreground">
                <time dateTime={item.time}>{timeFormatter.format(new Date(item.time))}</time>
                {item.actor ? <span> · {item.actor}</span> : null}
              </p>
              {item.description ? <div className="mt-1 text-sm text-label">{item.description}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
