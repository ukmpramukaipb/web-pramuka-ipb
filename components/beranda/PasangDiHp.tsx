"use client";

import { Share, Smartphone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

/** Peristiwa `beforeinstallprompt` (Chrome/Edge Android); belum ada di lib.dom TypeScript. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const KUNCI_TUTUP = "pramuka-ipb:pasang-tutup";

type Mode = { jenis: "tersembunyi" } | { jenis: "pasang"; acara: BeforeInstallPromptEvent } | { jenis: "iphone" };

/**
 * Petunjuk kecil "Pasang di HP" di Beranda Anggota. Hanya muncul di layar sentuh, bila aplikasi belum
 * terpasang dan belum pernah ditutup:
 * - peramban yang mendukung pemasangan (beforeinstallprompt): tombol Pasang;
 * - Safari iPhone (punya `navigator.standalone`): langkah Bagikan → Tambah ke Layar Utama.
 */
export function PasangDiHp({ panduanHref }: { panduanHref: string }) {
  const [mode, setMode] = useState<Mode>({ jenis: "tersembunyi" });

  useEffect(() => {
    let ditutup = false;
    try {
      ditutup = window.localStorage.getItem(KUNCI_TUTUP) === "1";
    } catch {
      ditutup = false;
    }
    const terpasang = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const sentuh = window.matchMedia("(pointer: coarse)").matches;
    if (ditutup || terpasang || !sentuh) return;

    const tangkap = (e: Event) => {
      e.preventDefault();
      setMode({ jenis: "pasang", acara: e as BeforeInstallPromptEvent });
    };
    const selesai = () => setMode({ jenis: "tersembunyi" });
    window.addEventListener("beforeinstallprompt", tangkap);
    window.addEventListener("appinstalled", selesai);
    // Safari iOS tidak mengenal beforeinstallprompt; `navigator.standalone` hanya ada di Safari iOS.
    let waktu: number | undefined;
    if ("standalone" in navigator) waktu = window.setTimeout(() => setMode({ jenis: "iphone" }), 0);
    return () => {
      window.removeEventListener("beforeinstallprompt", tangkap);
      window.removeEventListener("appinstalled", selesai);
      if (waktu) window.clearTimeout(waktu);
    };
  }, []);

  if (mode.jenis === "tersembunyi") return null;

  const tutup = () => {
    try {
      window.localStorage.setItem(KUNCI_TUTUP, "1");
    } catch {
      // Diabaikan: petunjuk tetap tertutup sampai halaman dimuat ulang.
    }
    setMode({ jenis: "tersembunyi" });
  };

  const pasang = async () => {
    if (mode.jenis !== "pasang") return;
    await mode.acara.prompt();
    const { outcome } = await mode.acara.userChoice;
    if (outcome === "accepted") tutup();
    else setMode({ jenis: "tersembunyi" });
  };

  return (
    <section aria-labelledby="judul-pasang" className="mb-6 flex items-start gap-3 rounded-card border border-anggrek-200 bg-primary-subtle p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-card text-primary">
        <Smartphone className="size-5" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="judul-pasang" className="text-base font-semibold text-foreground">
            Pasang di HP
          </h2>
          {mode.jenis === "pasang" ? (
            <p className="text-sm text-pretty text-foreground">Buka Pramuka IPB langsung dari layar utama, seperti aplikasi biasa.</p>
          ) : (
            <p className="text-sm text-pretty text-foreground">
              Di iPhone: tekan tombol <strong className="font-semibold">Bagikan</strong>{" "}
              <Share className="inline size-4 align-text-bottom text-primary" aria-label="(ikon kotak dengan panah ke atas)" />, gulir ke bawah, lalu pilih{" "}
              <strong className="font-semibold">Tambah ke Layar Utama</strong>.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {mode.jenis === "pasang" ? (
            <Button onClick={pasang}>Pasang</Button>
          ) : (
            <Button variant="outline" className="bg-card" onClick={tutup}>
              Mengerti
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href={panduanHref}>Lihat panduan</Link>
          </Button>
        </div>
      </div>
      <Button variant="ghost" size="icon" onClick={tutup} aria-label="Tutup petunjuk Pasang di HP" className="-mt-1 -mr-2 shrink-0">
        <X aria-hidden="true" />
      </Button>
    </section>
  );
}
