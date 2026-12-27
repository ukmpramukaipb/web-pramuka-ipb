import { CircleCheckBig, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

import type { Pekerjaan } from "./muat";

/**
 * "Yang perlu Anda kerjakan": baris dengan angka nyata. Angka pada lencana kencana (satu-satunya warna aksen
 * di beranda) agar mata langsung tertuju ke pekerjaan yang menunggu. Baris bernilai nol diringkas di bawah
 * sebagai "Sudah beres" sehingga pengguna tetap tahu apa saja yang dipantau.
 */
export function DaftarPekerjaan({ daftar, label, peranLabel }: { daftar: readonly Pekerjaan[]; label: string; peranLabel: string }) {
  const ada = daftar.filter((p) => p.jumlah > 0).sort((a, b) => (a.nada === b.nada ? 0 : a.nada === "perhatian" ? -1 : 1));
  const beres = daftar.filter((p) => p.jumlah === 0);

  if (daftar.length === 0) {
    return (
      <div className="rounded-card border border-border bg-card p-5">
        <p className="text-sm text-pretty text-muted-foreground">Belum ada pekerjaan yang bisa dihitung untuk Peran {peranLabel}. Pakai jalan pintas di bawah untuk mulai bekerja.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-card border border-border bg-card">
      {ada.length === 0 ? (
        <div className="flex items-start gap-3 p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success-text">
            <CircleCheckBig className="size-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-0.5">
            <p className="text-base font-semibold text-foreground">Tidak ada yang menunggu</p>
            <p className="text-sm text-pretty text-muted-foreground">Semua pekerjaan Anda sebagai {peranLabel} sudah beres.</p>
          </div>
        </div>
      ) : (
        <ul aria-label={label} className="flex flex-col divide-y divide-border">
          {ada.map((p) => (
            <li key={p.id}>
              <Link
                href={p.href}
                className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-150 select-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-muted"
              >
                <span
                  className={cn(
                    "nums flex h-10 min-w-10 shrink-0 items-center justify-center rounded-lg px-2 text-lg font-bold",
                    p.nada === "perhatian" ? "bg-accent text-accent-foreground" : "bg-info-subtle text-info-text"
                  )}
                >
                  {p.jumlah}
                </span>
                <span className="min-w-0 flex-1 text-base font-medium text-pretty text-foreground">{p.kalimat}</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {ada.length > 0 && beres.length > 0 ? (
        <p className="flex items-start gap-2 border-t border-border bg-muted/40 px-4 py-3 text-sm text-pretty text-muted-foreground">
          <CircleCheckBig className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden="true" />
          <span>
            <span className="font-medium text-foreground">Sudah beres:</span> {beres.map((p) => p.judul).join(", ")}.
          </span>
        </p>
      ) : null}
    </div>
  );
}
