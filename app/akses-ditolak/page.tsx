import { ShieldX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Akses ditolak", robots: { index: false } };

/** Ditampilkan middleware dengan status 403 saat Peran tidak mengizinkan portal (Req 2.3). */
export default function AksesDitolakPage() {
  return (
    <div className="identity-line flex min-h-dvh items-center justify-center bg-accent-subtle pt-1">
      <main id="konten">
        <ErrorState
          code="403"
          icon={ShieldX}
          title="Anda tidak punya akses ke halaman ini"
          description="Peran akun Anda tidak mencakup portal ini. Percobaan akses sudah dicatat. Bila Anda merasa seharusnya punya akses, hubungi Admin Sistem untuk memeriksa Peran Anda."
          actions={
            <div className="flex flex-col gap-2 sm:flex-row">
              {/* /login mengarahkan pengguna yang sudah masuk ke portal Peran utamanya. */}
              <Button asChild>
                <Link href="/login">Ke portal saya</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">Ke beranda</Link>
              </Button>
            </div>
          }
        />
      </main>
    </div>
  );
}
