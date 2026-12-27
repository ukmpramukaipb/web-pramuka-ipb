"use client";

import {
  Activity,
  BellOff,
  CalendarDays,
  CheckCheck,
  FileText,
  ListChecks,
  type LucideIcon,
  MessageSquare,
  Package,
  Palette,
  QrCode,
  Settings,
  Stamp,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { aksiBukaNotifikasi, aksiTandaiSemua, ambilNotifikasi } from "@/lib/actions/notifikasi";
import { type KategoriNotifikasi, LABEL_KATEGORI, type NotifikasiView } from "@/lib/notif/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";
import { NotificationBell } from "./NotificationBell";

const IKON: Record<KategoriNotifikasi, LucideIcon> = {
  rapat: CalendarDays,
  presensi: QrCode,
  tugas: ListChecks,
  keaktifan: Activity,
  keuangan: Wallet,
  request_desain: Palette,
  pesan: MessageSquare,
  persetujuan: Stamp,
  dokumen: FileText,
  inventaris: Package,
  sistem: Settings,
};

const rtf = new Intl.RelativeTimeFormat("id", { numeric: "auto" });
function relatif(iso: string, now: number): string {
  const detik = Math.round((new Date(iso).getTime() - now) / 1000);
  const abs = Math.abs(detik);
  if (abs < 60) return "baru saja";
  if (abs < 3600) return rtf.format(Math.round(detik / 60), "minute");
  if (abs < 86_400) return rtf.format(Math.round(detik / 3600), "hour");
  if (abs < 86_400 * 7) return rtf.format(Math.round(detik / 86_400), "day");
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(new Date(iso));
}

interface NotificationCenterProps {
  userId: string;
  initial: { items: NotifikasiView[]; belumDibaca: number };
  /** true pada mode Supabase: pembaruan via Realtime; selain itu polling. */
  realtime: boolean;
  /** Interval polling (ms) bila Realtime tidak tersedia. Req 25.1: ≤ 1 menit. */
  pollMs?: number;
}

/**
 * Pusat notifikasi di topbar (Req 25.1, 25.3, 25.5): lencana belum dibaca, daftar terbaru,
 * membuka notifikasi = tandai dibaca + arahkan ke tautan.
 */
export function NotificationCenter({ userId, initial, realtime, pollMs = 30_000 }: NotificationCenterProps) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  const muatUlang = useCallback(async () => {
    const baru = await ambilNotifikasi();
    if (baru) setData(baru);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    const supabase = realtime ? getSupabaseBrowserClient() : null;
    if (supabase) {
      const channel = supabase
        .channel(`notifikasi-${userId}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifikasi", filter: `user_id=eq.${userId}` }, () => void muatUlang())
        .subscribe();
      return () => void supabase.removeChannel(channel);
    }
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void muatUlang();
    }, pollMs);
    const onFocus = () => void muatUlang();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [realtime, userId, pollMs, muatUlang]);

  const buka = (n: NotifikasiView) => {
    if (!n.dibaca) {
      setData((d) => ({ items: d.items.map((x) => (x.id === n.id ? { ...x, dibaca: true } : x)), belumDibaca: Math.max(0, d.belumDibaca - 1) }));
    }
    setOpen(false);
    startTransition(async () => {
      const res = await aksiBukaNotifikasi(n.id);
      if (res.status === "error") {
        toast.error(res.message ?? "Notifikasi gagal dibuka.");
        void muatUlang();
        return;
      }
      const tautan = res.data?.tautan ?? n.tautan;
      if (tautan) router.push(tautan);
    });
  };

  const tandaiSemua = () =>
    startTransition(async () => {
      setData((d) => ({ items: d.items.map((x) => ({ ...x, dibaca: true })), belumDibaca: 0 }));
      const res = await aksiTandaiSemua();
      if (res.status === "error") {
        toast.error(res.message ?? "Gagal menandai notifikasi.");
        void muatUlang();
      }
    });

  return (
    <>
      <NotificationBell
        unread={data.belumDibaca}
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (o) void muatUlang();
        }}
        headerAction={
          data.belumDibaca > 0 ? (
            <Button variant="ghost" size="sm" onClick={tandaiSemua} disabled={pending}>
              <CheckCheck data-icon="inline-start" aria-hidden="true" />
              Tandai semua dibaca
            </Button>
          ) : null
        }
      >
        {data.items.length === 0 ? (
          <EmptyState icon={BellOff} title="Belum ada notifikasi" description="Pemberitahuan rapat, tugas, dan persetujuan akan muncul di sini." />
        ) : (
          <ul className="flex flex-col py-1">
            {data.items.map((n) => {
              const Icon = IKON[n.kategori];
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => buka(n)}
                    className={cn(
                      "flex min-h-14 w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                      !n.dibaca && "bg-primary-subtle/60",
                    )}
                  >
                    <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", n.dibaca ? "bg-muted text-muted-foreground" : "bg-primary-subtle text-primary")}>
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">{LABEL_KATEGORI[n.kategori].label}</span>
                        <time dateTime={n.dibuatPada} className="nums shrink-0 text-xs text-muted-foreground">
                          {relatif(n.dibuatPada, now)}
                        </time>
                      </span>
                      <span className={cn("text-sm text-pretty", n.dibaca ? "font-medium text-label" : "font-semibold text-foreground")}>{n.judul}</span>
                      {n.isi ? <span className="line-clamp-2 text-xs text-muted-foreground">{n.isi}</span> : null}
                    </span>
                    {!n.dibaca ? (
                      <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Belum dibaca" role="img" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </NotificationBell>
      <span className="sr-only" aria-live="polite">
        {data.belumDibaca > 0 ? `${data.belumDibaca} notifikasi belum dibaca` : ""}
      </span>
    </>
  );
}
