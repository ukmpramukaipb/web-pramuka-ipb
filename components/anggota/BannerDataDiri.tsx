"use client";

import { IdCard, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const KUNCI_TUTUP = "pramuka-ipb:data-diri-tutup";
const pendengar = new Set<() => void>();
// Cadangan bila sessionStorage tidak tersedia (mis. mode privat): tertutup sampai halaman dimuat ulang.
let tertutupDiMemori = false;

function langganan(cb: () => void) {
  pendengar.add(cb);
  return () => pendengar.delete(cb);
}

function sudahDitutup(): boolean {
  if (tertutupDiMemori) return true;
  try {
    return window.sessionStorage.getItem(KUNCI_TUTUP) === "1";
  } catch {
    return false;
  }
}

/**
 * Spanduk Beranda Anggota "Data diri Anda baru X dari Y". Bisa ditutup untuk sesi peramban ini (muncul lagi setelah
 * peramban dibuka ulang) dan tidak dirender sama sekali bila data sudah lengkap.
 */
export function BannerDataDiri({ terisi, total, href }: { terisi: number; total: number; href: string }) {
  const ditutup = useSyncExternalStore(langganan, sudahDitutup, () => false);
  if (ditutup || terisi >= total) return null;
  const tutup = () => {
    tertutupDiMemori = true;
    try {
      window.sessionStorage.setItem(KUNCI_TUTUP, "1");
    } catch {
      // Diabaikan: cukup tertutup di memori.
    }
    for (const cb of pendengar) cb();
  };
  return (
    <section aria-labelledby="judul-data-diri" className="mb-6 flex items-start gap-3 rounded-card border border-warning/40 bg-warning-subtle p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-warning-text">
        <IdCard className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="judul-data-diri" className="text-base font-semibold text-pretty text-foreground">
            Data diri Anda baru {terisi} dari {total}
          </h2>
          <p className="text-sm text-pretty text-foreground">Lengkapi tanggal lahir, alamat, dan kontak darurat agar panitia siap membantu saat kegiatan dan kemah.</p>
        </div>
        <Progress value={Math.floor((terisi / total) * 100)} aria-label={`Kelengkapan data diri ${terisi} dari ${total}`} className="h-2 bg-card" />
        <Button asChild className="min-h-11 self-start">
          <Link href={href}>Lengkapi sekarang</Link>
        </Button>
      </div>
      <Button variant="ghost" size="icon" onClick={tutup} aria-label="Tutup pengingat data diri" className="-mt-1 -mr-2 shrink-0">
        <X aria-hidden="true" />
      </Button>
    </section>
  );
}
