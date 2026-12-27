"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { aksiStatusPengurusSitus } from "@/lib/actions/situs";
import { cn } from "@/lib/utils";

/**
 * Kotak "Contoh isi" untuk bagian yang masih memakai teks bawaan. Hanya tampil bagi pengurus yang
 * sedang masuk (dicek lewat Server Action setelah halaman dimuat, sehingga halaman publik tetap statis).
 * Pengunjung umum tidak melihatnya. Hilang sendiri setelah bagian disimpan di Pengaturan Situs.
 */
export function CatatanContohPengurus({ slug, children, className }: { slug: string; children: React.ReactNode; className?: string }) {
  const [status, setStatus] = useState<{ pengurus: boolean; bolehUbah: boolean } | null>(null);

  useEffect(() => {
    let aktif = true;
    aksiStatusPengurusSitus()
      .then((s) => {
        if (aktif) setStatus(s);
      })
      .catch(() => {
        // Gagal memeriksa sesi: anggap pengunjung umum (kotak tidak ditampilkan).
      });
    return () => {
      aktif = false;
    };
  }, []);

  if (!status?.pengurus) return null;
  return (
    <div
      role="note"
      aria-label="Catatan untuk pengurus"
      className={cn("max-w-[70ch] rounded-lg border border-dashed border-kencana-700 bg-kencana-50 px-4 py-3 text-sm leading-6 text-kencana-900", className)}
    >
      <p>
        <strong className="font-semibold">Contoh isi.</strong> {children}
      </p>
      <p className="mt-1">
        {status.bolehUbah ? (
          <Link
            href={`/pengurus/situs/${slug}`}
            className="inline-flex min-h-11 items-center rounded-sm font-semibold text-kencana-900 underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Ubah di Pengaturan Situs
          </Link>
        ) : (
          "Minta Bidang Huminfo atau Admin Sistem mengubahnya di Pengaturan Situs."
        )}
      </p>
      <p className="text-xs text-kencana-800">Kotak ini hanya terlihat oleh pengurus yang sedang masuk dan hilang setelah bagian ini disimpan.</p>
    </div>
  );
}
