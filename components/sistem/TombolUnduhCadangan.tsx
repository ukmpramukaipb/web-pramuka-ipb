"use client";

import { Download } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { FormNotice } from "@/components/auth/FormNotice";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

function namaDariHeader(h: string | null): string {
  const m = h ? /filename="([^"]+)"/.exec(h) : null;
  return m?.[1] ?? "cadangan-pramuka-ipb.zip";
}

/**
 * Unduh ZIP cadangan lewat POST (bukan tautan GET agar tidak terpicu prefetch). Menampilkan proses,
 * lalu menyegarkan halaman supaya "terakhir diunduh" ikut berubah.
 */
export function TombolUnduhCadangan() {
  const router = useRouter();
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function unduh() {
    setProses(true);
    setGalat(null);
    try {
      const res = await fetch("/api/cadangan", { method: "POST" });
      if (!res.ok) {
        const pesan = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Cadangan gagal dibuat. Coba lagi.";
        throw new Error(pesan);
      }
      const blob = await res.blob();
      const nama = namaDariHeader(res.headers.get("content-disposition"));
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nama;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      toast.success(`Cadangan ${nama} diunduh. Simpan di Google Drive organisasi.`);
      router.refresh();
    } catch (error) {
      setGalat(error instanceof Error ? error.message : "Cadangan gagal dibuat. Coba lagi.");
    } finally {
      setProses(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Button type="button" size="lg" onClick={unduh} disabled={proses} className="w-full sm:w-fit">
        {proses ? <Spinner data-icon="inline-start" aria-hidden="true" /> : <Download data-icon="inline-start" aria-hidden="true" />}
        {proses ? "Menyiapkan cadangan…" : "Unduh cadangan lengkap"}
      </Button>
      <div aria-live="polite">{galat ? <FormNotice tone="danger">{galat}</FormNotice> : null}</div>
    </div>
  );
}
