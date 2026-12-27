"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FormNotice } from "@/components/auth/FormNotice";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { terimaSesiTautan } from "@/lib/auth/actions";

/** Baca token dari fragmen URL tautan email Supabase, lalu teruskan ke halaman membuat kata sandi. */
export function TautanFragmen({ next }: { next: string | null }) {
  const router = useRouter();
  const [galat, setGalat] = useState<string | null>(null);
  const sekali = useRef(false);

  useEffect(() => {
    if (sekali.current) return;
    sekali.current = true;
    const h = new URLSearchParams(window.location.hash.slice(1));
    // Token tidak boleh tertinggal di riwayat peramban.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const accessToken = h.get("access_token");
    const refreshToken = h.get("refresh_token");
    if (h.get("error_code") || h.get("error") || !accessToken || !refreshToken) {
      setGalat("Tautan ini sudah kedaluwarsa atau sudah pernah dipakai.");
      return;
    }
    const tujuan = h.get("type") === "recovery" ? "/reset-sandi" : next;
    void terimaSesiTautan({ accessToken, refreshToken, next: tujuan }).then((r) => {
      if (r.ok) router.replace(r.tujuan);
      else setGalat(r.pesan);
    });
  }, [next, router]);

  if (!galat) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Spinner aria-hidden="true" />
        Memeriksa tautan…
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <FormNotice tone="info">{galat} Minta Admin Sistem atau Sekretaris mengirim ulang undangan, atau pakai Lupa kata sandi.</FormNotice>
      <Button asChild className="w-full">
        <Link href="/lupa-sandi">Lupa kata sandi</Link>
      </Button>
      <Button asChild variant="outline" className="w-full">
        <Link href="/login">Ke halaman Masuk</Link>
      </Button>
    </div>
  );
}
