"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";

/** Langkah pertama Admin baru. Status centang disimpan per pengguna di localStorage. */
export const LANGKAH_MULAI = [
  { id: "situs", judul: "Isi pengaturan situs", keterangan: "Alamat sekretariat, WhatsApp, dan teks halaman depan.", href: "/pengurus/situs" },
  { id: "akun", judul: "Tambahkan akun pengurus", keterangan: "Buat akun dan beri Peran untuk Sekretaris, Bendahara, dan lainnya.", href: "/pengurus/admin" },
  { id: "status", judul: "Periksa status sistem", keterangan: "Pastikan email dan tugas terjadwal berjalan baik.", href: "/pengurus/admin/status" },
  { id: "panduan", judul: "Baca panduan Admin", keterangan: "Ganti kepengurusan, cadangan data, dan atur ulang sandi.", href: "/pengurus/bantuan" },
] as const;

interface Simpanan {
  selesai: string[];
  tutup: boolean;
}

const KOSONG: Simpanan = { selesai: [], tutup: false };
const PERISTIWA = "pramuka-ipb:mulai-admin";

function kunci(userId: string) {
  return `pramuka-ipb:mulai-admin:${userId}`;
}

function urai(mentah: string | null): Simpanan {
  if (!mentah) return KOSONG;
  try {
    const v = JSON.parse(mentah) as Partial<Simpanan>;
    return { selesai: Array.isArray(v.selesai) ? v.selesai.filter((x) => typeof x === "string") : [], tutup: v.tutup === true };
  } catch {
    return KOSONG;
  }
}

function langganan(ubah: () => void) {
  window.addEventListener("storage", ubah);
  window.addEventListener(PERISTIWA, ubah);
  return () => {
    window.removeEventListener("storage", ubah);
    window.removeEventListener(PERISTIWA, ubah);
  };
}

/**
 * Kartu "Mulai dari sini" untuk Admin Sistem yang baru pertama masuk. Tidak dirender di server
 * (status ada di peramban), lalu tampil sampai Admin menyembunyikannya.
 */
export function MulaiDariSini({ userId }: { userId: string }) {
  const mentah = useSyncExternalStore(
    langganan,
    () => {
      try {
        return window.localStorage.getItem(kunci(userId)) ?? "";
      } catch {
        return "";
      }
    },
    () => null
  );
  const simpan = useCallback(
    (v: Simpanan) => {
      try {
        window.localStorage.setItem(kunci(userId), JSON.stringify(v));
      } catch {
        // Penyimpanan peramban penuh atau diblokir: kartu tetap bisa dipakai selama halaman terbuka.
      }
      window.dispatchEvent(new Event(PERISTIWA));
    },
    [userId]
  );

  if (mentah === null) return null;
  const s = urai(mentah);
  if (s.tutup) return null;
  const jumlahSelesai = LANGKAH_MULAI.filter((l) => s.selesai.includes(l.id)).length;
  const semua = jumlahSelesai === LANGKAH_MULAI.length;
  const tandai = (id: string, centang: boolean) => simpan({ ...s, selesai: centang ? [...new Set([...s.selesai, id])] : s.selesai.filter((x) => x !== id) });

  return (
    <section aria-labelledby="judul-mulai" className="flex flex-col gap-4 rounded-card border border-anggrek-200 bg-primary-subtle p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="judul-mulai" className="text-xl font-semibold text-foreground">
            Mulai dari sini
          </h2>
          <p className="text-sm text-pretty text-foreground">Empat langkah pertama untuk Admin baru. Centang yang sudah selesai.</p>
        </div>
        <Button variant="ghost" size="icon" onClick={() => simpan({ ...s, tutup: true })} aria-label="Sembunyikan daftar Mulai dari sini" className="-mt-1 -mr-2 shrink-0">
          <X aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <Progress value={(jumlahSelesai / LANGKAH_MULAI.length) * 100} aria-label="Kemajuan langkah pertama" className="h-2 bg-card" />
        <p className="nums text-xs text-muted-foreground" aria-live="polite">
          {jumlahSelesai} dari {LANGKAH_MULAI.length} langkah selesai
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {LANGKAH_MULAI.map((l, i) => {
          const selesai = s.selesai.includes(l.id);
          const idCentang = `mulai-${l.id}`;
          return (
            <li key={l.id} className="flex items-center gap-3 rounded-lg bg-card p-2 pr-3">
              <label htmlFor={idCentang} className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                <Checkbox id={idCentang} checked={selesai} onCheckedChange={(v) => tandai(l.id, v === true)} aria-label={`Tandai selesai: ${l.judul}`} className="size-5" />
              </label>
              <Link href={l.href} className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={selesai ? "text-base font-semibold text-muted-foreground line-through" : "text-base font-semibold text-foreground"}>
                    <span className="nums">{i + 1}. </span>
                    {l.judul}
                  </span>
                  <span className="text-sm text-pretty text-muted-foreground">{l.keterangan}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-primary transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ol>
      {semua ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-success-text">Semua langkah pertama selesai.</p>
          <Button variant="outline" className="bg-card" onClick={() => simpan({ ...s, tutup: true })}>
            Tutup daftar ini
          </Button>
        </div>
      ) : null}
    </section>
  );
}
