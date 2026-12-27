import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "./EmptyState";

/**
 * Tampilan bila Peran tidak berizin untuk halaman ini. Penolakan sudah dicatat ke Log_Audit oleh
 * `authorize()` sebelum komponen ini dirender (Req 2.3).
 */
export function AccessDenied({ backHref = "/pengurus", what = "halaman ini" }: { backHref?: string; what?: string }) {
  return (
    <EmptyState
      variant="page"
      titleLevel={1}
      icon={LockKeyhole}
      title="Anda tidak memiliki akses"
      description={`Peran Anda tidak mencakup ${what}. Percobaan ini dicatat di Log Audit. Hubungi Admin Sistem bila Anda memerlukan akses.`}
      action={
        <Button asChild variant="outline">
          <Link href={backHref}>Kembali ke dasbor</Link>
        </Button>
      }
    />
  );
}
