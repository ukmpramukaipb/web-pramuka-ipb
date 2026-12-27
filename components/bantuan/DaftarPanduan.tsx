"use client";

import { ChevronRight, SearchX } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";

import { EmptyState } from "@/components/patterns/EmptyState";
import { Input } from "@/components/ui/input";
import { cocokKueri, type RingkasPanduan } from "@/lib/bantuan/cari";
import { KATEGORI_BANTUAN } from "@/lib/bantuan/types";

interface DaftarPanduanProps {
  daftar: readonly RingkasPanduan[];
  /** Alamat dasar pusat bantuan, mis. `/pengurus/bantuan`. */
  dasar: string;
  /** true bila pengguna masuk: panduan dipisah menjadi "untuk Peran Anda" dan "lainnya". */
  pisahPeran: boolean;
  /** Bagian tambahan di bawah kolom cari (mis. Panduan Pengelola untuk Admin); disembunyikan saat mencari. */
  sisipan?: React.ReactNode;
}

/** Daftar panduan dengan kolom cari. Pencarian berjalan di peramban atas judul, langkah, tips, dan kata kunci. */
export function DaftarPanduan({ daftar, dasar, pisahPeran, sisipan }: DaftarPanduanProps) {
  const [kueri, setKueri] = useState("");
  const tunda = useDeferredValue(kueri);
  const idCari = useId();
  const idHasil = useId();
  const aktif = tunda.trim().length > 0;
  const hasil = aktif ? daftar.filter((p) => cocokKueri(p.cari, tunda)) : daftar;
  const untukAnda = pisahPeran ? daftar.filter((p) => p.untukAnda) : daftar;
  const lainnya = pisahPeran ? daftar.filter((p) => !p.untukAnda) : [];

  return (
    <div className="flex flex-col gap-8">
      <div role="search" className="flex flex-col gap-2">
        <label htmlFor={idCari} className="text-base font-semibold text-foreground">
          Apa yang ingin Anda lakukan?
        </label>
        <Input
          id={idCari}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Mis. bayar iuran, presensi, lupa sandi"
          value={kueri}
          onChange={(e) => setKueri(e.target.value)}
          aria-describedby={idHasil}
          className="h-12 text-base md:text-base"
        />
        <p id={idHasil} role="status" className="nums text-sm text-muted-foreground">
          {aktif ? `${hasil.length} panduan cocok dengan “${tunda.trim()}”.` : `${daftar.length} panduan tersedia.`}
        </p>
      </div>

      {aktif ? (
        hasil.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Panduan tidak ditemukan"
            description={
              <>
                Coba kata lain, misalnya <strong>iuran</strong>, <strong>rapat</strong>, atau <strong>sandi</strong>. Bisa juga buka{" "}
                <Link href={`${dasar}/kalau-ada-masalah`} className="font-medium text-primary underline underline-offset-4">
                  Kalau ada masalah
                </Link>
                .
              </>
            }
          />
        ) : (
          <DaftarBaris daftar={hasil} dasar={dasar} label="Hasil pencarian" />
        )
      ) : (
        <>
          {sisipan}
          <Kelompok judul={pisahPeran ? "Untuk Peran Anda" : undefined} daftar={untukAnda} dasar={dasar} />
          {lainnya.length > 0 ? <Kelompok judul="Panduan lain" keterangan="Tugas yang dikerjakan Peran lain. Berguna bila Anda ingin tahu alurnya." daftar={lainnya} dasar={dasar} /> : null}
        </>
      )}
    </div>
  );
}

function Kelompok({ judul, keterangan, daftar, dasar }: { judul?: string; keterangan?: string; daftar: readonly RingkasPanduan[]; dasar: string }) {
  const kategori = KATEGORI_BANTUAN.filter((k) => daftar.some((p) => p.kategori === k));
  return (
    <section className="flex flex-col gap-5" aria-label={judul ?? "Semua panduan"}>
      {judul ? (
        <div className="flex flex-col gap-0.5">
          <h2 className="text-xl font-semibold text-foreground">{judul}</h2>
          {keterangan ? <p className="text-sm text-muted-foreground">{keterangan}</p> : null}
        </div>
      ) : null}
      {kategori.map((k) => (
        <div key={k} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-label">{k}</h3>
          <DaftarBaris daftar={daftar.filter((p) => p.kategori === k)} dasar={dasar} label={k} />
        </div>
      ))}
    </section>
  );
}

function DaftarBaris({ daftar, dasar, label }: { daftar: readonly RingkasPanduan[]; dasar: string; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-card">
      {daftar.map((p) => (
        <li key={p.slug}>
          <Link
            href={`${dasar}/${p.slug}`}
            className="group flex min-h-16 items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset active:bg-muted"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-base font-semibold text-pretty text-foreground">{p.judul}</span>
              <span className="text-sm text-pretty text-muted-foreground">{p.ringkasan}</span>
              <span className="nums text-xs text-muted-foreground">
                {p.jumlahLangkah} langkah · {p.siapa}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
