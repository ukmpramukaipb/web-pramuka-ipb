"use client";

import { Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmptyState } from "./EmptyState";

interface NotificationBellProps {
  unread?: number;
  /** Isi daftar notifikasi (NotificationCenter). */
  children?: React.ReactNode;
  /** Aksi di kepala panel, mis. "Tandai semua dibaca". */
  headerAction?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Lonceng notifikasi di topbar dengan lencana jumlah belum dibaca (Req 25.5). */
export function NotificationBell({ unread = 0, children, headerAction, open, onOpenChange }: NotificationBellProps) {
  const label = unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi";
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="relative">
          <Bell aria-hidden="true" />
          {unread > 0 ? (
            <span
              aria-hidden="true"
              className="nums absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-xs leading-none font-bold text-white ring-2 ring-surface"
            >
              {unread > 99 ? "99+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex min-h-12 items-center justify-between gap-2 border-b border-border px-4 py-2">
          <p className="text-sm font-semibold">Notifikasi</p>
          {headerAction}
        </div>
        <div className="max-h-[min(70dvh,420px)] overflow-y-auto overscroll-contain">
          {children ?? (
            <EmptyState
              icon={BellOff}
              title="Belum ada notifikasi"
              description="Pemberitahuan rapat, tugas, dan persetujuan akan muncul di sini."
            />
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
